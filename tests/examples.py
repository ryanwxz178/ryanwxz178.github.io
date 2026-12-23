"""Run every bundled example with all nonlocal requests blocked and inspect its export."""
from pathlib import Path
from io import BytesIO
import json
import os
import zipfile
from playwright.sync_api import sync_playwright

from browser import PAGES, preview, BASE


def check_bytes(key, name, data):
    assert data, (key, 'empty export')
    ext = Path(name).suffix.lower()
    if ext == '.pdf':
        assert data.startswith(b'%PDF')
    elif ext == '.json':
        json.loads(data)
    elif ext == '.png':
        assert data.startswith(b'\x89PNG')
    elif ext in ('.jpg','.jpeg'):
        assert data.startswith(b'\xff\xd8')
    elif ext == '.gif':
        assert data.startswith(b'GIF8')
    elif ext == '.zip':
        with zipfile.ZipFile(BytesIO(data)) as archive:
            assert archive.namelist() and archive.testzip() is None
    elif ext in ('.mp4', '.webm'):
        assert data[4:8] == b'ftyp' or data.startswith(b'\x1aE\xdf\xa3')
    elif ext in ('.txt','.md','.srt','.vtt','.csv','.html','.tsv'):
        assert data.decode('utf-8').strip()
    elif ext == '.wav':
        assert data.startswith(b'RIFF')


def run():
    issues, receipts = [], []
    with preview() as base, sync_playwright() as playwright:
        engine = os.getenv('WORKSHOP_ENGINE','chromium')
        options = {'channel':'chrome'} if engine == 'chromium' and not os.getenv('CI') else {}
        browser = getattr(playwright, engine).launch(**options)
        c = browser.new_context(viewport={'width':1220, 'height':810}, accept_downloads=True)
        page = c.new_page()
        page.set_default_timeout(12000)
        def guard(route):
            if route.request.url.startswith((base, 'data:', 'blob:')):
                route.continue_()
            else:
                issues.append(('unexpected network', route.request.url.split('/')[2]))
                route.abort()
        c.route('**/*', guard)
        page.on('pageerror', lambda e: issues.append(('JS', str(e))))
        page.goto(base + 'desktop.html')
        page.locator('.shell').wait_for()
        for en in (0,1):
            if en:
                page.locator('.language').click()
                page.get_by_text('English', exact=True).click()
                page.wait_for_selector('html[lang=en]')
            count = 0
            for item in PAGES:
                key = item['id']
                if not item['label'][en] or item['kind'] != 'tool' or key == 'photocraft':
                    continue
                try:
                    page.locator('.group [data-id="' + key + '"] .open-card').click()
                    frame = page.frame_locator('iframe[data-page="' + key + '"]')
                    frame.locator('#demo').click()
                    frame.locator('.run').click(timeout=35000)
                    if key == 'try-on':
                        frame.locator('#fit-back').click()
                    frame.locator('#save:visible, #notice.error:visible').first.wait_for(timeout=40000)
                    assert frame.locator('#save').is_visible(), frame.locator('#notice').inner_text()
                    with page.expect_download() as action:
                        frame.locator('#save').click()
                    download = action.value
                    data = download.path().read_bytes()
                    check_bytes(key, download.suggested_filename, data)
                    receipts.append(dict(id=key,lang=en,file=download.suggested_filename,bytes=len(data)))
                    download.delete()
                    assert frame.locator('html').evaluate('el => el.scrollWidth <= el.clientWidth+1'), 'horizontal overflow'
                    count += 1
                except Exception as error:
                    print('ERROR', en, key, str(error)[:300], flush=True)
                    issues.append((en, key, str(error)[:300]))
                finally:
                    if page.locator('.tab .close').count():
                        page.locator('.tab .close').first.click()
            print('Downloaded and checked', count, 'English' if en else 'Chinese', 'examples', flush=True)
        browser.close()
    (BASE/'out').mkdir(exist_ok=True)
    (BASE/'out'/('examples-'+engine+'.json')).write_text(json.dumps(dict(issues=issues, checks=receipts), indent=2))
    assert not issues, issues[:5]
    assert len(receipts) == 148
    print('PASS all bilingual tool exports with external access blocked')


if __name__ == '__main__':
    run()
