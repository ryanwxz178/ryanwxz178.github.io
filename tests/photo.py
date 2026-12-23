"""Open the bundled editor, import a known PNG, paint, export and exercise both close guards."""
import argparse
import base64
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from browser import BASE, preview


def edit(page, base, desktop, out):
    if desktop:
        page.goto(base + 'desktop.html')
        page.locator('.group [data-id="photocraft"] .open-card').click()
        panel = page.locator('iframe[data-page="photocraft"]')
        panel.wait_for()
        # The pinned version uses a GPU canvas. Keep document and canvas pixel coordinates stable.
        box = panel.bounding_box()
        size = page.viewport_size
        page.set_viewport_size({'width': int(size['width'] + 1290 - box['width']),
                                'height': int(size['height'] + 860 - box['height'])})
        editor = panel.element_handle().content_frame()
    else:
        page.goto(base + 'photocraft.html')
        editor = page.main_frame
    editor.locator('body[data-started="true"]').wait_for(state='attached', timeout=120000)
    assert editor.locator('#photocraft_stopped').is_hidden()
    editor.locator('#help').click()
    editor.locator('#show-notices').click()
    editor.locator('#notices pre').get_by_text('LICENSE-MIT', exact=False).wait_for()
    editor.locator('#notices button').click()
    editor.locator('#guide .accent').click()
    page.wait_for_timeout(900)
    origin = editor.locator('#photocraft_canvas').bounding_box()
    assert origin['width'] == 1290 and origin['height'] == 816, origin

    def point(x, y):
        return (origin['x'] + x, origin['y'] + y - 44)

    def click(x, y):
        page.mouse.click(*point(x, y), delay=170)

    with page.expect_file_chooser() as selection:
        click(129, 180)
    selection.value.set_files(BASE/'packaging'/'app.png')
    page.wait_for_timeout(1500)
    page.keyboard.press('b')
    page.wait_for_timeout(300)
    page.mouse.move(*point(415, 375))
    page.mouse.down()
    page.mouse.move(*point(627, 554), steps=12)
    page.mouse.up()
    page.wait_for_timeout(500)
    page.screenshot(path=out/('photo-desktop.png' if desktop else 'photo-web.png'))
    click(58, 58)
    page.wait_for_timeout(350)
    page.mouse.move(*point(172, 453))
    page.wait_for_timeout(700)
    with page.expect_download(timeout=12000) as action:
        click(319, 453)
    blob = action.value.path().read_bytes()
    assert blob.startswith(b'\x89PNG')
    values = editor.evaluate("""async source => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + source
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        return [img.width, img.height, ...ctx.getImageData(189,162,1,1).data]
    }""", base64.b64encode(blob).decode())
    assert values == [512, 512, 0, 0, 0, 255], values
    assert not editor.evaluate("window.dispatchEvent(new Event('beforeunload',{cancelable:true}))")
    print('PASS opening, notices, brush stroke and exported pixels', len(blob), flush=True)

    if desktop:
        page.locator('.tab .close').click()
        page.get_by_role('button', name='放弃修改并关闭').wait_for()
        page.wait_for_timeout(380)
        page.screenshot(path=out/'photo-guard.png')
        page.get_by_role('button', name='继续编辑').click()
        page.get_by_role('dialog').wait_for(state='hidden')
        page.locator('.home-tab').click()
        assert panel.is_hidden()
        # Simulate a native exit request with the editor in the background.
        page.evaluate("window.dispatchEvent(new CustomEvent('workshop',{detail:'request-exit'}))")
        page.get_by_role('button', name='放弃修改并退出').wait_for()
        assert panel.is_visible()
        page.get_by_role('button', name='继续编辑').click()
        page.get_by_role('dialog').wait_for(state='hidden')
        page.locator('.tab .close').click()
        page.get_by_role('button', name='放弃修改并关闭').click()
        panel.wait_for(state='detached')
        print('PASS cancel tab close, cancel window close from background, discard tab', flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--live', action='store_true', help='check the production editor instead of local builds')
    args = parser.parse_args()
    out = BASE/'out'/'screenshots'
    out.mkdir(exist_ok=True, parents=True)
    with preview() as local, sync_playwright() as p:
        base = 'https://ryanwxz178.github.io/' if args.live else local
        browser = p.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
        for desktop in ([False] if args.live else [False, True]):
            context = browser.new_context(viewport={'width': 1290, 'height': 860}, locale='zh-CN')
            page = context.new_page()
            page.set_default_timeout(12000)
            errors = []

            def allow(route):
                req = route.request
                if req.method == 'GET' and req.url.startswith((base, 'blob:', 'data:')):
                    route.continue_()
                else:
                    errors.append((req.method, urlparse(req.url).hostname))
                    route.abort()

            context.route('**/*', allow)
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.add_init_script("addEventListener('securitypolicyviolation',e=>{throw Error(e.violatedDirective)})")
            try:
                edit(page, base, desktop, out)
                assert not errors, errors
            except Exception:
                print('Errors', errors[:10])
                page.screenshot(path=out/'photo-failure.png')
                raise
            finally:
                context.close()
        browser.close()


if __name__ == '__main__':
    main()
