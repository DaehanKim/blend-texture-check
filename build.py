"""Build the portable page with Python 3.9+ and no network access."""
from pathlib import Path
import base64, json, hashlib, html
root=Path(__file__).resolve().parent
def read(n):return (root/'src'/n).read_text(encoding='utf-8')
def encode(b):return base64.b64encode(b).decode('ascii')
def as_js(value):return json.dumps(value,ensure_ascii=True,separators=(',',':')).replace('<','\\u003c')
worker=';\n'.join(read(name)for name in ['fzstd.js','scan.js','worker.js'])
app=read('app.js').replace('@@WORKER@@',as_js(worker)).replace('@@EXAMPLE@@',as_js(json.loads(read('sample.json'))))
if '</script' in app.lower():raise ValueError('Unsafe inline script delimiter')
mark=read('mark.svg').strip()
page=read('page.html')
fields={'APP':app,'HASH':encode(hashlib.sha256(app.encode()).digest()),'CSS':read('page.css'),
        'ICON':encode(mark.encode()),'MARK':mark.replace('<svg ','<svg aria-hidden="true" '),
        'LICENSE':html.escape(read('fzstd-LICENSE.txt'))}
for key,val in fields.items():
 token='@@'+key+'@@'
 if page.count(token)!=1:raise ValueError('Missing or repeated '+token)
 page=page.replace(token,val)
if '@@' in page:raise ValueError('Unknown token')
(root/'index.html').write_bytes(page.encode())
print('index.html',len(page.encode()),'bytes')

