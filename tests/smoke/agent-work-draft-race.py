"""Synthetic renderer regression: a changed MCP context disables stale draft adoption."""
import argparse
import mimetypes
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2] / 'out' / 'renderer'
MOCK = r"""(() => {
  let pending = null;
  let callbacks = {};
  let calls = 0;
  window.beginChange = () => { callbacks['dailyReport:changed']?.({date:'2026-12-28',weekStart:'2026-12-28'}); };
  window.finishChange = () => {
    const resolve = pending; pending = null;
    resolve({ok:true,data:{date:'2026-12-28',logs:[],completedTodos:[],revision:'new',draft:{date:'2026-12-28',content:'旧草稿',revision:'old',updatedAt:1},draftStale:true}});
  };
  window.desktop = {
    on(event,fn) { callbacks[event]=fn; return ()=>delete callbacks[event]; },
    async invoke(channel,input) {
      if(channel==='dailyReport:get') return {ok:true,data:null};
      if(channel==='todo:list') return {ok:true,data:[]};
      if(channel==='summary:get') return {ok:true,data:{weekStart:input.weekStart,weekEnd:'2027-01-01',reportCount:0,updatedAt:0,days:[]}};
      if(channel==='agentWork:context') {
        if(calls++===0) return {ok:true,data:{date:input.date, logs:[],completedTodos:[],revision:'old',draft:{date:input.date,content:'旧草稿',revision:'old',updatedAt:1},draftStale:false}};
        return new Promise(resolve=>pending=resolve);
      }
      return {ok:true,data:null};
    }
  };
})();"""
def serve(route):
    source = ROOT / (unquote(urlparse(route.request.url).path).lstrip('/') or 'index.html')
    if source.suffix in {'.ttf','.woff','.woff2'}:
        route.abort()
    elif source.is_file():
        route.fulfill(path=str(source),content_type=mimetypes.guess_type(source)[0] or 'application/octet-stream')
    else:
        route.fulfill(status=404)

def run(chromium):
    with sync_playwright() as wp:
        browser=wp.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page()
        # Test date intentionally fixed in the past by overriding browser clock.
        page.clock.install(time=1798531200000)
        page.add_init_script(MOCK)
        page.route('https://weekly-qa.test/**',serve)
        page.goto('https://weekly-qa.test/index.html#/daily?date=2026-12-28')
        button=page.get_by_role('button',name='采纳到编辑区')
        expect(button).to_be_enabled()
        page.evaluate('window.beginChange()')
        expect(button).to_be_disabled()
        page.evaluate('window.finishChange()')
        expect(page.get_by_text('草稿生成后记录已变化，请让 Agent 重新整理。')).to_be_visible()
        expect(button).to_be_disabled()
        expect(page.locator('.daily-textarea')).to_have_value('')
        print('PASS: change immediately disables stale draft, refresh preserves manual editor')
        browser.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium')
    run(parser.parse_args().chromium)
