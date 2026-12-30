"""ASGI release. Run behind an HTTPS platform; one worker only."""
import asyncio
import base64
import hmac
import json
import os
import threading
from pathlib import Path
from server import Engine, Groq, Problem, offline as test_fixture

ROOT = Path(__file__).resolve().parent
PAGES = {'/': ('index.html','text/html'), '/app.js': ('app.js','text/javascript'), '/style.css': ('style.css','text/css')}

def make_app(adapter, host, password, quota):
    host = host.strip().lower()
    enabled = bool(host and len(password) >= 16 and (adapter is test_fixture or adapter.ready) and quota > 0)
    expected = b'Basic ' + base64.b64encode(('reviewer:' + password).encode())
    budget = quota
    lock = threading.Lock()
    def counted(history):
        nonlocal budget
        with lock:
            if budget <= 0: raise Problem(429,'Interview quota exhausted. Contact the site owner.')
            budget -= 1
        return adapter(history)
    engine = Engine(counted)
    async def app(scope, receive, send):
        if scope['type'] != 'http': return
        method, path = scope['method'], scope['path']
        headers = dict(scope.get('headers', []))
        async def reply(status, payload, mime='application/json', extra=()):
            raw = payload if isinstance(payload,bytes) else json.dumps(payload).encode()
            await send({'type':'http.response.start','status':status,'headers':[
                (b'content-type',(mime+'; charset=utf-8').encode()),(b'cache-control',b'no-store'),
                (b'x-content-type-options',b'nosniff'),(b'referrer-policy',b'no-referrer'),
                (b'content-security-policy',b"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")] + list(extra)})
            await send({'type':'http.response.body','body':raw})
        if path == '/healthz' and method == 'GET': return await reply(200 if enabled else 503,{'ready':enabled})
        if not enabled: return await reply(503,{'error':'This interview site is not configured.'})
        if headers.get(b'host',b'').decode('latin1').lower() != host: return await reply(421,{'error':'Wrong host.'})
        if not hmac.compare_digest(headers.get(b'authorization',b''),expected):
            return await reply(401,{'error':'Reviewer access required.'},extra=[(b'www-authenticate',b'Basic realm="AI Interview", charset="UTF-8"')])
        if method=='GET':
            if path in PAGES:
                filename,mime=PAGES[path]
                return await reply(200,(ROOT/filename).read_bytes(),mime)
            if path=='/mode':
                test = adapter is test_fixture
                return await reply(200,dict(test=test,ready=True,provider=None if test else adapter.name,configError=None))
        if method=='POST' and path in ('/start','/answer'):
            if headers.get(b'origin') != ('https://'+host).encode(): return await reply(403,{'error':'Wrong origin.'})
            if headers.get(b'content-type',b'').split(b';')[0] != b'application/json': return await reply(415,{'error':'JSON required.'})
            data=bytearray()
            try:
                async with asyncio.timeout(8):
                    while True:
                        msg=await receive()
                        if msg['type']!='http.request': return
                        data.extend(msg.get('body',b''))
                        if len(data)>52000: return await reply(413,{'error':'Request too large.'})
                        if not msg.get('more_body'): break
                payload=json.loads(data)
                if not isinstance(payload,dict): raise ValueError()
                if path=='/start' and not payload: result=await asyncio.to_thread(engine.start)
                elif path=='/answer': result=await asyncio.to_thread(engine.submit,payload.get('id'),payload.get('turn'),payload.get('answer'))
                else: raise ValueError()
            except Problem as ex: return await reply(ex.status,{'error':str(ex)})
            except (ValueError,RecursionError): return await reply(400,{'error':'Invalid request.'})
            except TimeoutError: return await reply(408,{'error':'Request timed out.'})
            except Exception: return await reply(500,{'error':'Server error. Save your text before restarting.'})
            return await reply(200,result)
        return await reply(404,{'error':'Not found.'})
    return app

app = make_app(Groq(os.getenv('GROQ_API_KEY',''),os.getenv('GROQ_MODEL','openai/gpt-oss-20b')),
               os.getenv('RENDER_EXTERNAL_HOSTNAME',''),os.getenv('REVIEWER_PASSWORD',''),30)
