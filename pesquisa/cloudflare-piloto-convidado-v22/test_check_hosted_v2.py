#!/usr/bin/env python3
"""Offline synthetic acceptance for guest V22 hosted checker. Never requests internet.
Requires sealed release directory for the fixture bytes, no Cloudflare or browser.
Usage: PREPARA_HOSTED_SCRIPT=/path/check_hosted_guest.py PREPARA_RELEASE=/path/release python -B test_check_hosted_guest.py
"""
import importlib.util
import json
import os
import pathlib
import sys
import unittest
import urllib.parse
from unittest.mock import patch
sys.dont_write_bytecode=True
def load():
    p=pathlib.Path(os.environ["PREPARA_HOSTED_SCRIPT"])
    spec=importlib.util.spec_from_file_location("hostcheck",p)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
M=load()
ORIGIN="https://prepara-convidado-v22-cacc60f.synthetic-qa.workers.dev"
REL=pathlib.Path(os.environ["PREPARA_RELEASE"])
MANIFEST=(REL/"SHA256SUMS").read_bytes()
ROWS=M.parse_manifest(MANIFEST)
PATHS,ALIASES=M.canonical_routes(ROWS)
class Fake:
    def __init__(self,mutate=None):
        self.calls=[];self.mutate=mutate or (lambda p,r:r)
    def __call__(self,url,timeout,limit):
        u=urllib.parse.urlsplit(url)
        assert u.scheme=="https" and u.netloc==urllib.parse.urlsplit(ORIGIN).netloc and not u.query and not u.fragment
        assert 0<timeout<=M.PER_REQUEST and 0<limit<=M.MAX_RESPONSE
        p=u.path;self.calls.append(p)
        if p in ALIASES:
            r=(308,[("Location",ALIASES[p])],b"")
        elif p in M.NEGATIVE:r=(404,[],b"")
        else:
            _,name=PATHS[p];body=(REL/name).read_bytes()
            typ={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",
                 ".css":"text/css",".svg":"image/svg+xml",".woff2":"font/woff2",
                 ".txt":"text/plain; charset=utf-8"}[pathlib.PurePosixPath(name).suffix]
            h=[("Content-Type",typ),("Content-Security-Policy",M.CSP),("X-Robots-Tag","noindex, nofollow"),
               ("Referrer-Policy","no-referrer"),("X-Content-Type-Options","nosniff")]
            r=(200,h,body)
        return self.mutate(p,r)
class GuardTests(unittest.TestCase):
    def test_good_all_sealed_assets_and_aliases_without_network(self):
        fake=Fake()
        with patch.object(M,"network_transport",side_effect=AssertionError("no egress")):
            result=M.verify(ORIGIN,MANIFEST,fake)
        self.assertEqual((result["assets_sha_exatos"],result["aliases_exatas"],result["ausentes_404"]),(40,2,7))
        self.assertEqual(result["requests"],51);self.assertEqual(result["redirects_same_origin"],2)
        self.assertFalse(result["browser_jornada_testada"]);self.assertFalse(result["deploy_executado"])
        self.assertEqual(len(set(fake.calls)&set(PATHS)),40)
        self.assertTrue(result["csp_robots_mime"]);self.assertEqual(result["headers_mime_200_validados"],42)
        self.assertEqual(result["mime_escopo"],"40_assets_canonicos_e_2_aliases_resposta_final_200")
        self.assertFalse(result["headers_mime_404_validados"])
        self.assertEqual(result["timeout_escopo"],"monotonico_cooperativo_sem_watchdog")
    def test_origin_and_manifest_before_any_transport(self):
        bad=[ORIGIN.replace("https","http"),ORIGIN+"/app/",ORIGIN+"?q=1",ORIGIN+"#secret",
             ORIGIN+".example.com",ORIGIN.replace("synthetic-qa","evil/x"),ORIGIN.replace("https://","https://user@"),
             ORIGIN+":443","https://different.synthetic-qa.workers.dev","https://localhost"," "+ORIGIN]
        with patch.object(M,"network_transport",side_effect=AssertionError("no egress")):
            for o in bad:
                with self.subTest(origin=o):
                    with self.assertRaisesRegex(M.Refusa,"origem_invalida"):M.verify(o,MANIFEST)
            with self.assertRaisesRegex(M.Refusa,"manifesto_sha"):M.verify(ORIGIN,MANIFEST+b" ")
    def test_byte_drift(self):
        def f(p,r):return (r[0],r[1],r[2]+b"x") if p=="/" else r
        with self.assertRaisesRegex(M.Refusa,"asset_sha_divergente"):M.verify(ORIGIN,MANIFEST,Fake(f))
    def test_headers_and_mime(self):
        for name,value,code in (("Content-Security-Policy","default-src *","header_csp"),
            ("X-Robots-Tag","index","header_robots"),("Referrer-Policy","origin","header_referrer"),
            ("X-Content-Type-Options","none","header_nosniff"),("Content-Type","text/plain","mime_js")):
            def f(p,r,name=name,value=value):
                if p!="/app/estudo/estudo-v2.js":return r
                return (r[0],[(k,value if k==name else v) for k,v in r[1]],r[2])
            with self.subTest(header=name):
                with self.assertRaisesRegex(M.Refusa,code):M.verify(ORIGIN,MANIFEST,Fake(f))
        def duplicate(p,r):return (r[0],r[1]+[("X-Robots-Tag","index")],r[2]) if p=="/" else r
        with self.assertRaisesRegex(M.Refusa,"header_cardinalidade_x-robots-tag"):M.verify(ORIGIN,MANIFEST,Fake(duplicate))
        def encoding(p,r):return (r[0],r[1]+[("Content-Encoding","gzip")],r[2]) if p=="/" else r
        with self.assertRaisesRegex(M.Refusa,"header_encoding"):M.verify(ORIGIN,MANIFEST,Fake(encoding))
    def test_mime_full_positive_coverage_font_and_license(self):
        # All four font copies and six license paths exercise the exact hash
        # with a wrong MIME only. No Cloudflare-specific alias is presumed.
        selected=[(r,n) for r,(_,n) in PATHS.items() if n.endswith((".woff2",".txt"))]
        self.assertEqual(sum(n.endswith(".woff2") for _,n in selected),4)
        self.assertEqual(sum(n.endswith(".txt") for _,n in selected),6)
        for route,name in selected:
            expected="mime_woff2" if name.endswith(".woff2") else "mime_txt"
            for wrong in ("text/html","application/octet-stream",
                          "application/font-woff2" if name.endswith(".woff2") else "text/css"):
                def f(p,r,route=route,wrong=wrong):
                    if p!=route:return r
                    return r[0],[(k,wrong if k.lower()=="content-type" else v) for k,v in r[1]],r[2]
                with self.subTest(route=route,mime=wrong):
                    with self.assertRaisesRegex(M.Refusa,expected) as cm:M.verify(ORIGIN,MANIFEST,Fake(f))
                    self.assertEqual(cm.exception.route,route)
        with self.assertRaisesRegex(M.Refusa,"mime_extensao_nao_prevista"):
            M.validate_headers(Fake()(ORIGIN+"/",4,20)[1],"unknown.bin")
    def test_redirect_fails_closed(self):
        for target in ("https://example.com/","https://other.synthetic-qa.workers.dev/","/app/planejar/",
                       "/revisao/","/app/estudo/?q=1","/app/estudo/#x","//synthetic-qa.workers.dev/app/estudo/"):
            def f(p,r,target=target):return (302,[("Location",target)],b"") if p=="/app/estudo" else r
            fake=Fake(f)
            with self.subTest(target=target):
                with self.assertRaisesRegex(M.Refusa,"redirect_nao_autorizado"):M.verify(ORIGIN,MANIFEST,fake)
        def loop(p,r):return (302,[("Location","/")],b"") if p=="/" else r
        with self.assertRaisesRegex(M.Refusa,"redirect_loop"):M.verify(ORIGIN,MANIFEST,Fake(loop))
    def test_negative_routes_never_spa_or_redirect(self):
        for code in (200,302,403,503):
            def f(p,r,code=code):return (code,[("Location","/")],b"") if p=="/revisao/" else r
            with self.subTest(code=code):
                with self.assertRaisesRegex(M.Refusa,"rota_ausente_status_"+str(code)):M.verify(ORIGIN,MANIFEST,Fake(f))
    def test_timeout_and_total_bounds(self):
        def bad(url,timeout,limit):raise TimeoutError("synthetic")
        with self.assertRaisesRegex(M.Refusa,"resposta_timeout"):M.verify(ORIGIN,MANIFEST,bad)
        def heavy(url,timeout,limit):return (200,[],b"x"*(limit+1))
        with self.assertRaisesRegex(M.Refusa,"resposta_schema"):M.verify(ORIGIN,MANIFEST,heavy)
        with patch.object(M,"MAX_REQUESTS",1):
            with self.assertRaisesRegex(M.Refusa,"limite_requisicoes"):M.verify(ORIGIN,MANIFEST,Fake())
    def test_cooperative_deadline_late_response_and_no_follow_up(self):
        class Clock:
            now=0.0
            def __call__(self):return self.now
        for slow,match,overall in ((9.0,"resposta_timeout",90.0),(6.0,"limite_tempo",5.0)):
            clock=Clock();fake=Fake()
            def f(url,timeout,limit):
                r=fake(url,timeout,limit);clock.now+=slow;return r
            with self.subTest(slow=slow),patch.object(M.time,"monotonic",clock),patch.object(M,"MAX_SECONDS",overall):
                with self.assertRaisesRegex(M.Refusa,match):M.verify(ORIGIN,MANIFEST,f)
            self.assertEqual(fake.calls,["/"])
        # Deadline expires before next request, even if no transport reports timeout.
        clock=Clock();fake=Fake()
        with patch.object(M.time,"monotonic",clock),patch.object(M,"MAX_SECONDS",5.0):
            runner=M.Runner(ORIGIN,ROWS,fake);clock.now=5.0
            with self.assertRaisesRegex(M.Refusa,"limite_tempo"):runner.asset("/")
        self.assertEqual(fake.calls,[])
    def test_cooperative_deadline_open_and_read_late(self):
        import email.message
        class Clock:
            now=0.0
            def __call__(self):return self.now
        for phase in ("open","read"):
            clock=Clock()
            class Response:
                status=200
                def __init__(self):
                    self.headers=email.message.Message();self.closed=False;self.reads=0
                def read1(self,n):
                    self.reads+=1;clock.now+=5.0;return b"x"
                def close(self):self.closed=True
            class Opener:
                def __init__(self):self.res=Response()
                def open(self,req,timeout):
                    self.timeout=timeout
                    if phase=="open":clock.now+=5.0
                    return self.res
            op=Opener()
            with self.subTest(phase=phase),patch.object(M.time,"monotonic",clock),patch.object(M.urllib.request,"build_opener",return_value=op):
                with self.assertRaisesRegex(M.Refusa,"resposta_timeout"):
                    M.network_transport()(ORIGIN+"/",4.0,20)
            self.assertTrue(op.res.closed);self.assertEqual(op.timeout,4.0)
            self.assertEqual(op.res.reads,0 if phase=="open" else 1)
    def test_wrapped_socket_timeout_is_not_a_success(self):
        class Opener:
            def open(self,req,timeout):raise M.urllib.error.URLError(TimeoutError("synthetic"))
        with patch.object(M.urllib.request,"build_opener",return_value=Opener()):
            with self.assertRaisesRegex(M.Refusa,"resposta_timeout"):
                M.network_transport()(ORIGIN+"/",4.0,20)
    def test_network_transport_injected_opener_headers_and_no_redirect(self):
        # Do not make a socket. This checks the request construction, read1
        # response bound, and close through a fully synthetic opener.
        import io,email.message
        class Response:
            status=200
            def __init__(self):
                self.headers=email.message.Message();self.headers["Content-Length"]="3";self.b=io.BytesIO(b"abc");self.closed=False
            def read1(self,n):return self.b.read(n)
            def close(self):self.closed=True
        class Opener:
            def __init__(self):self.res=Response()
            def open(self,req,timeout):
                self.req=req;self.timeout=timeout;return self.res
        op=Opener()
        with patch.object(M.urllib.request,"build_opener",return_value=op) as factory:
            transport=M.network_transport();status,head,body=transport(ORIGIN+"/",4.0,20)
        self.assertEqual((status,body),(200,b"abc"));self.assertTrue(op.res.closed)
        self.assertEqual(op.req.get_method(),"GET")
        reqheaders={k.lower():v for k,v in op.req.header_items()}
        self.assertEqual(reqheaders["accept-encoding"],"identity")
        self.assertNotIn("cookie",reqheaders);self.assertNotIn("authorization",reqheaders)
        handlers=factory.call_args.args
        self.assertTrue(any(isinstance(x,M.NoRedirect) for x in handlers))
        redirect=M.NoRedirect().redirect_request(None,None,302,"",{},"https://example.com")
        self.assertIsNone(redirect)
if __name__=="__main__":unittest.main()
