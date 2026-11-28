"""Serve the extracted game locally with Python 3."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--puerto', type=int, default=8000)
    args = parser.parse_args()
    handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parent / 'dist')
    url = f'http://127.0.0.1:{args.puerto}'
    with ThreadingHTTPServer(('127.0.0.1', args.puerto), handler) as server:
        print(f'Abre {url} en tu navegador. Ctrl+C para cerrar.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
