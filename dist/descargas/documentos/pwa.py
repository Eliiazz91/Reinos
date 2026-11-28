"""Browser checks for Pages subpath, mobile layout, offline boot and save transfer."""
from pathlib import Path
import json
import os
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def main():
    with TemporaryDirectory() as tmp, sync_playwright() as playwright:
        (Path(tmp) / 'Reinos').symlink_to(root / 'dist', target_is_directory=True)
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=tmp))
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/Reinos/'
        chromium = os.environ.get('CHROMIUM') or shutil.which('chromium')
        browser = playwright.chromium.launch(executable_path=chromium, args=['--no-sandbox','--disable-gpu'])
        context = browser.new_context(viewport={'width': 915, 'height': 412}, is_mobile=True, has_touch=True)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        page.locator('#partida summary').click()
        payload = {'version': 1, 'values': {'Capitulo': 2, 'Oro': 286, 'Pociones': 2, 'Alijo 1': 1, 'Maestría 1': 2}}
        page.locator('#importar').set_input_files({'name': 'partida.json', 'mimeType': 'application/json',
                                                'buffer': json.dumps(payload).encode()})
        page.wait_for_function('JSON.parse(localStorage.getItem("cronicas-tres-reinos-v1"))?.values.Oro === 286')
        page.locator('#partida summary').wait_for()
        if page.locator('#partida').get_attribute('open') is None:
            page.locator('#partida summary').click()
        with page.expect_download() as download:
            page.locator('#exportar').click()
        assert json.loads(download.value.path().read_text()) == payload
        manifest = page.request.get(url + 'manifest.webmanifest').json()
        assert manifest['start_url'] == './' and manifest['orientation'] == 'landscape'
        assert len(manifest['icons']) == 2
        box = page.locator('canvas').bounding_box()
        assert 0 <= box['x'] and box['x'] + box['width'] <= 916
        page.locator('#partida summary').click()
        before = page.screenshot()
        context.set_offline(True)
        page.reload()
        page.locator('#partida summary').wait_for()
        assert page.locator('#estado').is_hidden()
        assert len(page.screenshot()) > 20000 and len(before) > 20000
        assert not errors, errors
        print('PWA en /Reinos/, nuevo contexto táctil, importación y exportación, recarga sin conexión.')
        server.shutdown()


if __name__ == '__main__':
    main()
