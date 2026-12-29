"""Renderer regression for stale planned todos across report dates.

Run npm run build; install Python playwright and its Chromium, then:
    python tests/smoke/daily-report-todo-date-race.py
An existing Chromium executable may be supplied with --chromium PATH.
The test uses compiled renderer assets and synthetic IPC responses only.
"""
import argparse
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2] / "out" / "renderer"
MONDAY = "2024-01-01"
TUESDAY = "2024-01-02"
WEDNESDAY = "2024-01-03"
THURSDAY = "2024-01-04"
A_TODO = "旧日期 A 待办"
B_TODO = "重试后 B 待办"
C_TODO = "迟到的 C 待办"
D_TODO = "当前 D 待办"

MOCK_IPC = r"""(() => {
  const dates = ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04'];
  const [a, b, c, d] = dates;
  const pending = new Map();
  const todo = (date, content) => ({
    id: date, content, todoDate: date, status: 'open',
    createdAt: 1704067200000, updatedAt: 1704067200000, completedAt: null
  });
  window.hasPendingTodoRequest = date => pending.has(date);
  window.finishTodoRequest = (date, content) => {
    const resolve = pending.get(date);
    if (!resolve) throw new Error('No pending todo request: ' + date);
    pending.delete(date);
    resolve(content === null
      ? {ok:false, error:{code:'ERR_IO_001', message:'模拟待办查询失败'}}
      : {ok:true, data:[todo(date, content)]});
  };
  window.desktop = {
    on() { return () => {}; },
    async invoke(channel, input) {
      if (channel === 'todo:list') {
        const date = input.date;
        if (date === a) return {ok:true, data:[todo(a, '旧日期 A 待办')]};
        if (date === d) return {ok:true, data:[todo(d, '当前 D 待办')]};
        if (date === b || date === c) return new Promise(resolve => pending.set(date, resolve));
        return {ok:true, data:[]};
      }
      if (channel === 'dailyReport:get') return {ok:true, data:null};
      if (channel === 'summary:get') {
        const days = Array.from({length:5}, (_, i) => ({
          date:new Date(Date.parse(input.weekStart + 'T00:00:00Z') + i * 86400000).toISOString().slice(0,10),
          source:null, content:null, updatedAt:null
        }));
        return {ok:true, data:{weekStart:input.weekStart, weekEnd:days[4].date, days, reportCount:0, updatedAt:0}};
      }
      return {ok:true, data:null};
    }
  };
})();"""


def serve_renderer(route):
    path = unquote(urlparse(route.request.url).path).lstrip("/")
    source = ROOT / (path or "index.html")
    # Functional checks do not need to transfer fonts through CDP.
    if source.suffix.lower() in {".ttf", ".woff", ".woff2"}:
        route.abort()
    elif source.is_file():
        route.fulfill(path=str(source), content_type=mimetypes.guess_type(str(source))[0] or "application/octet-stream")
    else:
        route.fulfill(status=404, body="not found")


def run(chromium):
    if not (ROOT / "index.html").is_file():
        raise SystemExit("Run npm run build first")
    with sync_playwright() as wp:
        browser = wp.chromium.launch(executable_path=chromium, headless=True,
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width": 1200, "height": 850})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(MOCK_IPC)
        page.route("https://weekly-qa.test/**", serve_renderer)
        page.goto(f"https://weekly-qa.test/index.html#/daily?date={MONDAY}", wait_until="domcontentloaded")

        draft = page.get_by_role("button", name="从当天计划生成草稿", exact=True)
        editor = page.locator(".daily-textarea")
        rows = page.locator(".daily-todo-list")
        day = page.locator(".daily-week-day")
        expect(rows).to_contain_text(A_TODO)
        expect(draft).to_be_enabled()

        # A successfully loaded. Switch to B, whose todo request is still pending.
        day.nth(1).click()
        page.wait_for_function("date => window.hasPendingTodoRequest(date)", arg=TUESDAY)
        expect(editor).to_be_enabled()  # B's report itself arrived.
        expect(draft).to_be_disabled()
        expect(page.get_by_text(A_TODO, exact=True)).to_have_count(0)

        # B's todo query fails. Once loading finishes, A must not reappear or be draftable.
        page.evaluate("date => window.finishTodoRequest(date, null)", TUESDAY)
        expect(page.get_by_text("待办加载失败，", exact=False)).to_be_visible()
        expect(draft).to_be_disabled()
        expect(page.get_by_text(A_TODO, exact=True)).to_have_count(0)
        expect(editor).to_have_value("")

        # Retrying B creates a valid B-only plan and draft.
        page.get_by_role("button", name="重试", exact=True).click()
        page.wait_for_function("date => window.hasPendingTodoRequest(date)", arg=TUESDAY)
        expect(draft).to_be_disabled()
        page.evaluate("([date, content]) => window.finishTodoRequest(date, content)", [TUESDAY, B_TODO])
        expect(rows).to_contain_text(B_TODO)
        expect(draft).to_be_enabled()
        draft.click()
        expect(editor).to_have_value(f"未完成：\n1. {B_TODO}")

        # C's delayed success arrives after D has loaded. It may not replace D's todos.
        day.nth(2).click()
        page.wait_for_function("date => window.hasPendingTodoRequest(date)", arg=WEDNESDAY)
        expect(draft).to_be_disabled()
        expect(page.get_by_text(B_TODO, exact=True)).to_have_count(0)
        day.nth(3).click()
        expect(rows).to_contain_text(D_TODO)
        expect(draft).to_be_enabled()
        page.evaluate("""async ([date, content]) => {
            window.finishTodoRequest(date, content);
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
        }""", [WEDNESDAY, C_TODO])
        expect(rows).to_contain_text(D_TODO)
        expect(page.get_by_text(C_TODO, exact=True)).to_have_count(0)
        expect(draft).to_be_enabled()
        draft.click()
        expect(editor).to_have_value(f"未完成：\n1. {D_TODO}")
        assert not errors, errors
        print("PASS: failed B fetch cannot reuse A; B retry uses B; late C response cannot overwrite D")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Chromium executable path; default: Playwright-managed Chromium")
    run(parser.parse_args().chromium)
