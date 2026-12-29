"""Preview a small checkout over a full one:  python3 scripts/serve_overlay.py FULL_DOCS [port]
Files in this checkout's docs/ win; anything it does not hold comes from FULL_DOCS. Text is sent compressed, as GitHub
Pages does, so timings are fair."""
import gzip
import mimetypes
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOTS = [Path(__file__).resolve().parents[1] / 'docs', Path(sys.argv[1]).resolve()]
mimetypes.add_type('text/javascript', '.js')


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        asked = unquote(urlsplit(self.path).path).lstrip('/')
        if asked.endswith('/') or not asked:
            asked += 'index.html'
        for root in ROOTS:
            file = (root / asked).resolve()
            if file.is_relative_to(root) and file.is_file():
                break
        else:
            return self.send_error(404)
        data = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        if file.suffix in ('.js', '.json', '.css', '.html') and 'gzip' in self.headers.get('Accept-Encoding', ''):
            data = gzip.compress(data, 5)
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


port = int(sys.argv[2]) if sys.argv[2:] else 4397
print(f'http://127.0.0.1:{port}/')
ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
