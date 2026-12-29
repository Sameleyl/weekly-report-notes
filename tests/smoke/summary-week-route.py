"""Regression: query-only summary navigation must show/copy the selected week.

Run npm run build; install Python playwright and its Chromium, then:
    python tests/smoke/summary-week-route.py
Optionally provide a Chromium binary with --chromium PATH.
Uses only compiled renderer files and synthetic IPC data.
"""
import argparse
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2] / "out" / "renderer"
OLD1 = "2024-01-01"
OLD2 = "2024-01-08"

MOCK = r"""(() => {
  const old1 = '2024-01-01', old2 = '2024-01-08';
  const now = new Date();
  now.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const current = now.toLocaleDateString('sv-SE');
  const pending = new Map();
  window.qaCurrentWeek = current;
  window.qaCopies = [];
  const title = week => week === old1 ? '历史周一内容' : week === old2 ? '迟到历史周二内容' : '本周内容';
  function summary(week) {
    const days = Array.from({length:5}, (_, i) => ({
      date:new Date(Date.parse(week+'T00:00:00Z') + i * 86400000).toISOString().slice(0,10),
      source:'auto', content:title(week), updatedAt:1704067200000
    }));
    return { weekStart:week, weekEnd:days[4].date, days, reportCount:5, updatedAt:1704067200000 };
  }
  window.qaPendingWeek = week => pending.has(week);
  window.qaResolveWeek = week => {
    const resolve = pending.get(week);
    if (!resolve) throw new Error('Unexpected pending week: ' + week);
    pending.delete(week);
    resolve({ok:true,data:summary(week)});
  };
  window.desktop = {
    on() { return () => {}; },
    async invoke(channel,input) {
      if (channel === 'summary:list') {
        return {ok:true, data:[old1,old2].map(week => {
          const {days,...meta}=summary(week); return meta;
        })};
      }
      if (channel === 'summary:get') {
        if (input.weekStart === old1) return {ok:true,data:summary(old1)};
        return new Promise(resolve => pending.set(input.weekStart,resolve));
      }
      if (channel === 'summary:copy') {
        window.qaCopies.push(input);
        return {ok:true,data:{text:title(input.weekStart),copied:true}};
      }
      return {ok:true,data:null};
    }
  };
})();"""


def serve(route):
    rel = unquote(urlparse(route.request.url).path).lstrip("/") or "index.html"
    file = ROOT / rel
    if file.suffix.lower() in {".ttf", ".woff", ".woff2"}:
        route.abort()
    elif file.is_file():
        route.fulfill(path=str(file), content_type=mimetypes.guess_type(str(file))[0] or "application/octet-stream")
    else:
        route.fulfill(status=404, body="not found")


def run(chromium):
    if not (ROOT / "index.html").is_file():
        raise SystemExit("Run npm run build first")
    with sync_playwright() as wp:
        browser = wp.chromium.launch(executable_path=chromium, headless=True,
                                     args=["--no-sandbox","--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width":1200,"height":850})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(MOCK)
        page.route("https://weekly-qa.test/**", serve)
        page.goto("https://weekly-qa.test/index.html#/history", wait_until="domcontentloaded")
        current = page.evaluate("window.qaCurrentWeek")
        assert current not in (OLD1,OLD2), current
        body = page.locator(".daily-report-body")
        copy = page.get_by_role("button", name="复制本周周报", exact=True)
        sidebar = page.get_by_role("link", name="周汇总", exact=True)

        # History link loads its week. Reuse SummaryPage by removing the query from the sidebar.
        page.locator(".history-row").first.click()
        expect(body).to_have_text("历史周一内容")
        sidebar.click()
        page.wait_for_function("week => window.qaPendingWeek(week)", arg=current)
        expect(body).to_have_count(0)
        expect(copy).to_have_count(0)
        page.evaluate("week => window.qaResolveWeek(week)", current)
        expect(body).to_have_text("本周内容")
        copy.click()
        assert page.evaluate("window.qaCopies.at(-1).weekStart") == current

        # Valid history query changes on the same route; while pending, no stale body/copy.
        page.evaluate("week => location.hash='/summary?weekStart='+week", OLD2)
        page.wait_for_function("week => window.qaPendingWeek(week)", arg=OLD2)
        expect(body).to_have_count(0)
        expect(copy).to_have_count(0)

        # Invalid date query returns to current, then OLD2 arrives out of order.
        page.evaluate("location.hash='/summary?weekStart=2024-02-30'")
        page.wait_for_function("week => window.qaPendingWeek(week)", arg=current)
        page.evaluate("week => window.qaResolveWeek(week)", current)
        expect(body).to_have_text("本周内容")
        page.evaluate("""async week => {
            window.qaResolveWeek(week);
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
        }""", OLD2)
        expect(body).to_have_text("本周内容")
        copy.click()
        assert page.evaluate("window.qaCopies.at(-1).weekStart") == current

        # A real date that is not a Monday is also invalid; stay on this week's data.
        page.evaluate("location.hash='/summary?weekStart=2024-01-02'")
        page.wait_for_function("location.hash.endsWith('2024-01-02')")
        expect(body).to_have_text("本周内容")
        assert not page.evaluate("window.qaPendingWeek('2024-01-02')")
        assert not errors, errors
        print("PASS: history→sidebar current, pending hide, invalid date/non-Monday, late result, correct copy")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Chromium executable path; default: Playwright-managed")
    run(parser.parse_args().chromium)
