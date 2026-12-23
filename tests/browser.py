"""Run with python3 tests/browser.py [--all] against the packaged, offline frontend."""
import argparse
import contextlib
from functools import partial
import http.server
import json
import os
from pathlib import Path
from threading import Thread
import urllib.parse

from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
PAGES = json.loads((BASE/'frontend/catalog.json').read_text(encoding='utf-8'))['entries']


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextlib.contextmanager
def preview():
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=BASE/'build/web')) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield 'http://127.0.0.1:%d/' % server.server_port
        finally:
            server.shutdown()
            thread.join()


def check(shell, out):
    shell.locator('.nav-item').first.wait_for()
    shell.screenshot(path=out/'library.png')
    assert shell.locator('.group [data-id]').count() == 76
    assert shell.locator('.categories button').count() == 15
    quick = shell.locator('[data-set="quick"]')
    assert quick.locator('[data-id]').count() == 6
    quick.locator('[data-id="json-format"] .star').click()
    shell.get_by_role('button', name='我的收藏', exact=True).click()
    assert shell.locator('[data-set="results"] article').count() == 1
    shell.reload()
    shell.get_by_role('button', name='我的收藏', exact=True).click()
    shell.locator('[data-id="json-format"] .open-card').click()
    json_panel = shell.frame_locator('[data-page="json-format"]')
    json_panel.locator('#demo').click()
    json_panel.locator('.run').click()
    json_panel.locator('#save').wait_for()
    shell.screenshot(path=out/'json.png')
    with shell.expect_download() as action:
        json_panel.locator('#save').click()
    download = action.value
    assert json.loads(Path(download.path()).read_text(encoding='utf-8'))
    print('JSON output:', download.suggested_filename)
    shell.keyboard.press('Meta+k' if shell.evaluate("navigator.platform.includes('Mac')") else 'Control+k')
    assert shell.locator('.find input').evaluate('el=>el===document.activeElement')
    shell.keyboard.type('PDF')
    shell.locator('[data-id=pdf-merge] .open-card').click()
    pdf = shell.frame_locator('[data-page=pdf-merge]')
    pdf.locator('#demo').click()
    pdf.locator('.run').click()
    with shell.expect_download() as saved:
        pdf.locator('#save').click()
    assert saved.value.path().read_bytes().startswith(b'%PDF')
    shell.get_by_role('tab', name='JSON 格式化', exact=True).click()
    assert json_panel.locator('#save').is_visible()
    assert shell.locator('[role=tab]').count() == 3
    shell.get_by_role('button', name='最近使用', exact=True).click()
    assert shell.locator('[data-set="results"] article').first.get_attribute('data-id') == 'json-format'
    shell.get_by_role('button', name='小游戏', exact=True).click()
    arcade = shell.frame_locator('[data-page=games]')
    arcade.locator('.game-card').first.wait_for()
    assert arcade.locator('.game-card').count() == 56
    arcade.locator('.game-card[data-id="gomoku"]').click()
    player = shell.frame_locator('[data-page=gomoku]')
    player.locator('#start').click()
    shell.screenshot(path=out/'game.png')
    shell.get_by_role('button', name='工具箱', exact=True).click()
    assert player.locator('#pause').text_content() == '继续'
    shell.locator('.find input').fill('no-such-tool-7799')
    assert shell.locator('.empty').is_visible()
    shell.get_by_role('button', name='清除搜索', exact=True).click()
    shell.get_by_role('button', name='收起侧栏').click()
    shell.locator('.modes label').last.click()
    assert shell.locator('.tool-set.list').count() == 16
    shell.get_by_role('button', name='语言', exact=True).click()
    shell.get_by_text('English', exact=True).click()
    shell.wait_for_selector('html[lang=en]')
    assert shell.locator('.group [data-id]').count() == 74
    shell.reload()
    shell.wait_for_selector('html[lang=en]')
    assert shell.locator('.shell.compact').count() == 1
    assert shell.locator('.tool-set.list').count() == 15
    shell.get_by_role('button', name='Expand sidebar').click()
    shell.set_viewport_size({'width': 888, 'height': 620})
    shell.emulate_media(color_scheme='dark')
    shell.screenshot(path=out/'english-dark.png')
    shell.get_by_role('button', name='Settings', exact=True).click()
    shell.locator('#remember').click()
    shell.keyboard.press('Escape')
    shell.get_by_role('button', name='Recent', exact=True).click()
    shell.locator('.empty').wait_for()
    shell.get_by_role('button', name='Tools', exact=True).click()
    shell.locator('.find input').fill('Compress')
    shell.keyboard.press('Enter')
    shell.locator('iframe[data-page]').first.wait_for()
    print('PASS library, preferences, search, tabs, game, bilingual switch, JSON and PDF downloads')


def sweep(page, base):
    for en in (0, 1):
        checked = 0
        for item in PAGES:
            if not item['label'][en]:
                continue
            file = ('en-' if en else '') + item['id'] + '.html'
            page.goto(base + file)
            page.locator('#main').wait_for()
            if item['id'] == 'photocraft':
                page.wait_for_selector('body[data-started="true"]', state='attached',timeout=60000)
                assert page.locator('#photocraft_canvas').is_visible()
                assert page.locator('#photocraft_stopped').is_hidden()
            elif item['kind'] == 'tool':
                assert page.locator('#workbench').is_visible(), file
            if item['id'] in ('yulegeyu-original', 'daxigua-original'):
                assert page.locator('iframe[src^="./originals/"]').count() == 1, file
            elif item['kind'] == 'game':
                assert page.locator('#start').is_visible(), file
            assert not page.locator('body > header').is_visible()
            checked += 1
        print('PASS', checked, 'English' if en else 'Chinese', 'bundled pages')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--all',action='store_true')
    parser.add_argument('--engine',default='chromium',choices=['chromium','webkit'])
    parser.add_argument('--out',type=Path,default=BASE/'out/screenshots')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with preview() as base, sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch(**({'channel': 'chrome'} if args.engine == 'chromium' and not os.getenv('CI') else {}))
        context = browser.new_context(viewport=dict(width=1220,height=810), locale='zh-CN', color_scheme='light', accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(7000)
        errors = []
        def guard(route):
            url = route.request.url
            if not url.startswith((base, 'blob:', 'data:', 'about:')):
                errors.append(('external request', urllib.parse.urlparse(url).hostname))
                route.abort()
            else:
                route.continue_()
        context.route('**/*', guard)
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('console', lambda entry: errors.append(entry.text[:240]) if entry.type == 'error' and 'Content Security Policy' in entry.text else None)
        try:
            page.goto(base + 'desktop.html')
            check(page, args.out)
            if args.all:
                sweep(page,base)
            assert not errors, errors[:6]
        except Exception:
            print('Errors',errors[:8])
            page.screenshot(path=args.out/'failure.png')
            raise
        finally:
            browser.close()


if __name__ == '__main__':
    main()
