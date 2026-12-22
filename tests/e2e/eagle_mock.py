"""A stand-in for Eagle's local API on 127.0.0.1:41595 for end-to-end tests.

Answers the calls the extension makes (app info, folder list/create, add from
URL) and appends every POST to the log file given as the first argument.
Folders nest: a folder created with a parent appears in that parent's children.
Like Eagle, it has no CORS preflight (OPTIONS) handler: a browser that sends
one before a POST gets a 404 without CORS headers and blocks the request,
which is how Firefox failed with Content-Type: application/json.
"""
import itertools
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

log = open(sys.argv[1], 'a')
folders = []
ids = itertools.count(1)


def find(folder_id, items):
    for item in items:
        if item['id'] == folder_id:
            return item
        found = find(folder_id, item['children'])
        if found:
            return found
    return None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, data):
        body = json.dumps({'status': 'success', 'data': data}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        log.write(json.dumps({'path': self.path, 'method': 'OPTIONS', 'body': {}}) + '\n')
        log.flush()
        self.send_response(404)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/api/folder/list'):
            return self.send(folders)
        # EAGLE_MOCK_OLD=1: an older Eagle without the v2 API (404 there).
        if self.path.startswith('/api/v2/app/info') and os.environ.get('EAGLE_MOCK_OLD') == '1':
            log.write(json.dumps({'path': self.path, 'method': 'GET', 'status': 404, 'body': {}}) + '\n')
            log.flush()
            # Eagle's 404 carries the CORS header: the browser reads "HTTP 404".
            self.send_response(404)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        if self.path.startswith('/api/v2/app/info') or self.path.startswith('/api/application/info'):
            return self.send({'version': '4.0.0'})
        self.send({})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
        log.write(json.dumps({'path': self.path, 'method': 'POST', 'contentType': self.headers.get('Content-Type'), 'body': body}) + '\n')
        log.flush()
        if self.path.startswith('/api/folder/create'):
            folder = {'id': 'F%d' % next(ids), 'name': body.get('folderName'), 'children': []}
            parent = find(body.get('parent'), folders) if body.get('parent') else None
            (parent['children'] if parent else folders).append(folder)
            return self.send(folder)
        self.send({})


ThreadingHTTPServer(('127.0.0.1', 41595), Handler).serve_forever()
