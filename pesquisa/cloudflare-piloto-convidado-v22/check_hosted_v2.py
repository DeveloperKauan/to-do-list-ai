#!/usr/bin/env python3
"""Read-only hosted acceptance for the sealed guest-only V22 release.
Run only AFTER authorized deploy, with its explicit HTTPS workers.dev origin.
No discovery, credentials, writes, deployment, cookies, third-party requests,
API mutations, browser or fallback. A pass is transport/static acceptance,
not the separate user-journey browser test.
All 40 canonical assets and both positive alias endpoints must pass byte,
header and MIME checks on their final 200. Seven negative paths must return
404; their body/header MIME is deliberately not part of this assertion.
Socket timeouts and monotonic deadline checks are cooperative, not a hard
wall-clock watchdog: a blocking OS/TLS/opener/read call can outlast its budget;
its late return does not pass and no new request is made after expiry.
"""
import argparse
import hashlib
import json
import pathlib
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

MANIFEST_SHA = "99fc475a8d550320ec609b20c30157e88e97f137103ac8e45edb2bf71c018de6"
EXPECTED_FILES = frozenset(["dist/_headers","dist/app/estudo/consulta-dados.mjs","dist/app/estudo/consulta-oficial.css","dist/app/estudo/consulta-oficial.mjs","dist/app/estudo/estudo-v2.js","dist/app/estudo/estudo.css","dist/app/estudo/index.html","dist/app/evolucao/index.html","dist/app/index.html","dist/app/jornada-estado-v2.js","dist/app/jornada-home-v2.js","dist/app/jornada.css","dist/app/planejar/index.html","dist/app/planejar/planejar-v2.js","dist/app/planejar/referencias-dados.mjs","dist/app/planejar/referencias-planner.css","dist/app/planejar/referencias-planner.mjs","dist/app/redacao/index.html","dist/app/redacao/redacao.css","dist/app/redacao/redacao.js","dist/app/simulado/index.html","dist/assets/OFL-inter.txt","dist/assets/OFL-plus-jakarta-sans.txt","dist/assets/icons.svg","dist/assets/inter.woff2","dist/assets/lucide-LICENSE.txt","dist/assets/miolo.svg","dist/assets/plus-jakarta-sans.woff2","dist/assets/studio.svg","dist/index.html","dist/motion.css","dist/prepara/assets/OFL-inter.txt","dist/prepara/assets/OFL-plus-jakarta-sans.txt","dist/prepara/assets/icons.svg","dist/prepara/assets/inter.woff2","dist/prepara/assets/lucide-LICENSE.txt","dist/prepara/assets/miolo.svg","dist/prepara/assets/plus-jakarta-sans.woff2","dist/prepara/assets/studio.svg","dist/prepara/style.css","dist/style.css","wrangler.jsonc"])
HOST = re.compile(r"prepara-convidado-v22-cacc60f\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev\Z")
NEGATIVE = ("/revisao/", "/_headers", "/api/", "/api/login", "/wrangler.jsonc",
            "/SHA256SUMS", "/url-inexistente-do-piloto/")
CSP = "default-src 'none'; script-src 'self' 'sha256-at3hu/OKv4zUvZlIPaiQjyLvpFqM71VKZhRHh3QiGDA=' 'sha256-dI92UFHFutwdbOiMTZfJ3OU0nR448b79rbQ+t+JbC50='; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
MAX_RESPONSE = 2_000_000
MAX_TOTAL_BYTES = 4_000_000
MAX_REQUESTS = 70
MAX_REDIRECTS = 2
MAX_SECONDS = 90.0
PER_REQUEST = 8.0
SHA = re.compile(r"[a-f0-9]{64}\Z")
class Refusa(RuntimeError):
    def __init__(self,code,route=None):
        super().__init__(code);self.code=code;self.route=route
def exigir(ok,code,route=None):
    if not ok:raise Refusa(code,route)
def sha(value):return hashlib.sha256(value).hexdigest()
def parse_origin(raw):
    exigir(type(raw) is str and len(raw)<=140,"origem_invalida")
    try:u=urllib.parse.urlsplit(raw)
    except ValueError:raise Refusa("origem_invalida")
    exigir(u.scheme=="https" and u.netloc and HOST.fullmatch(u.netloc) is not None and
           u.path in ("","/") and not u.query and not u.fragment and not u.username and not u.password,
           "origem_invalida")
    # Round trip exact textual origin, no hidden control chars or path suffix.
    origin="https://"+u.netloc
    exigir(raw in (origin,origin+"/"),"origem_invalida")
    return origin
def parse_manifest(raw):
    exigir(type(raw) is bytes and 0<len(raw)<=64000 and sha(raw)==MANIFEST_SHA,"manifesto_sha")
    rows={}
    try:lines=raw.decode("utf-8").splitlines()
    except UnicodeError:raise Refusa("manifesto_encoding")
    exigir(len(lines)==42,"manifesto_contagem")
    for line in lines:
        parts=line.split("  ")
        exigir(len(parts)==2 and SHA.fullmatch(parts[0]) is not None and
               parts[1] in EXPECTED_FILES and parts[1] not in rows,"manifesto_schema")
        rows[parts[1]]=parts[0]
    exigir(set(rows)==EXPECTED_FILES,"manifesto_files")
    return rows
def canonical_routes(rows):
    paths={}
    aliases={}
    for name,h in rows.items():
        if not name.startswith("dist/") or name=="dist/_headers":continue
        rel="/"+name[5:]
        route=rel[:-len("index.html")] if rel.endswith("/index.html") else rel
        exigir(route.startswith("/") and route not in paths,"manifesto_rotas")
        paths[route]=(h,name)
        if rel!=route:
            aliases[rel]=route
            if route!="/":aliases[route.rstrip("/")]=route
    exigir(len(paths)==40,"manifesto_40")
    return paths,aliases
def csp_map(raw):
    out={}
    for d in raw.split(";"):
        words=d.split()
        if not words:continue
        exigir(words[0] not in out,"header_csp_duplicada")
        out[words[0]]=tuple(words[1:])
    return out
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None
def network_transport():
    # No ambient proxy or credentials/cookie jar. Default TLS validation.
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
    def fetch(url,timeout,body_limit):
        req=urllib.request.Request(url,method="GET",headers={"Accept-Encoding":"identity",
             "Cache-Control":"no-cache","Pragma":"no-cache","User-Agent":"Prepara-Guest-V22-ReadOnly-Acceptance/2"})
        expires=time.monotonic()+timeout
        try:
            res=opener.open(req,timeout=timeout)
        except urllib.error.HTTPError as exc:res=exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason,TimeoutError):raise Refusa("resposta_timeout") from None
            raise
        try:
            exigir(time.monotonic()<expires,"resposta_timeout")
            limit=res.headers.get("Content-Length")
            if limit is not None:
                exigir(re.fullmatch(r"[0-9]+",limit) is not None and int(limit)<=body_limit,"resposta_limite")
            # read1 bounds each underlying read; check elapsed time even on a
            # response that dribbles bytes instead of closing.
            reader=getattr(res,"read1",None)
            exigir(callable(reader),"resposta_stream")
            chunks=[];n=0
            while True:
                exigir(time.monotonic()<expires,"resposta_timeout")
                b=reader(min(65536,body_limit+1-n))
                if not b:break
                chunks.append(b);n+=len(b)
                exigir(n<=body_limit,"resposta_limite")
            exigir(time.monotonic()<=expires,"resposta_timeout")
            return (res.status,list(res.headers.items()),b"".join(chunks))
        finally:res.close()
    return fetch
def header_one(headers,name,required=True):
    vals=[v for k,v in headers if k.lower()==name]
    exigir(len(vals)==1 or (not required and len(vals)==0),"header_cardinalidade_"+name)
    return vals[0] if vals else None
def validate_headers(headers,name):
    exigir(csp_map(header_one(headers,"content-security-policy"))==csp_map(CSP),"header_csp")
    robots={v.strip().lower() for v in header_one(headers,"x-robots-tag").split(",")}
    exigir(robots=={"noindex","nofollow"},"header_robots")
    exigir(header_one(headers,"referrer-policy").strip().lower()=="no-referrer","header_referrer")
    exigir(header_one(headers,"x-content-type-options").strip().lower()=="nosniff","header_nosniff")
    enc=header_one(headers,"content-encoding",required=False)
    exigir(enc is None or enc.strip().lower()=="identity","header_encoding")
    # Browser module scripts with nosniff need an actual Javascript MIME type.
    typ=header_one(headers,"content-type").split(";",1)[0].strip().lower()
    if name.endswith((".js",".mjs")):
        exigir(typ in ("text/javascript","application/javascript","application/ecmascript","text/ecmascript"),"mime_js")
    elif name.endswith(".html"):exigir(typ=="text/html","mime_html")
    elif name.endswith(".css"):exigir(typ=="text/css","mime_css")
    elif name.endswith(".svg"):exigir(typ=="image/svg+xml","mime_svg")
    elif name.endswith(".woff2"):exigir(typ=="font/woff2","mime_woff2")
    elif name.endswith(".txt"):exigir(typ=="text/plain","mime_txt")
    else:raise Refusa("mime_extensao_nao_prevista")
class Runner:
    def __init__(self,origin,rows,transport):
        self.origin=parse_origin(origin)
        self.paths,self.aliases=canonical_routes(rows)
        self.fetch=transport
        self.begin=time.monotonic()
        self.requests=0;self.nbytes=0;self.redirects=0
    def _canonical(self,path):
        return self.aliases.get(path,path)
    def _fetch(self,path):
        started=time.monotonic()
        left=MAX_SECONDS-(started-self.begin)
        exigir(left>0,"limite_tempo",path)
        exigir(self.requests<MAX_REQUESTS,"limite_requisicoes",path)
        remaining=MAX_TOTAL_BYTES-self.nbytes
        exigir(remaining>0,"limite_total_bytes",path)
        self.requests+=1;budget=min(PER_REQUEST,left)
        try:
            code,headers,body=self.fetch(self.origin+path,budget,min(MAX_RESPONSE,remaining))
        except Refusa as exc:raise Refusa(exc.code,path) from None
        except TimeoutError:raise Refusa("resposta_timeout",path) from None
        except Exception:raise Refusa("rede_ou_tls",path) from None
        # A slow blocking return is not success, even if its bytes are correct.
        now=time.monotonic()
        exigir(now-self.begin<=MAX_SECONDS,"limite_tempo",path)
        exigir(now-started<=budget,"resposta_timeout",path)
        exigir(type(code) is int and type(body) is bytes and len(body)<=min(MAX_RESPONSE,remaining),"resposta_schema",path)
        self.nbytes+=len(body)
        return code,headers,body
    def _next(self,path,headers,expected):
        try:
            target=urllib.parse.urlsplit(urllib.parse.urljoin(self.origin+path,header_one(headers,"location")))
        except (ValueError,Refusa):raise Refusa("redirect_invalido",path) from None
        exigir(target.scheme=="https" and target.netloc==urllib.parse.urlsplit(self.origin).netloc and
               not target.query and not target.fragment and target.path in self.paths|self.aliases and
               self._canonical(target.path)==expected,"redirect_nao_autorizado",path)
        return target.path
    def asset(self,path):
        canonical=self._canonical(path)
        exigir(canonical in self.paths,"rota_fora_whitelist")
        digest,name=self.paths[canonical]
        seen=set();current=path;n=0
        while True:
            exigir(current not in seen,"redirect_loop",path);seen.add(current)
            code,h,b=self._fetch(current)
            if code in (301,302,303,307,308):
                exigir(n<MAX_REDIRECTS,"redirect_limite",path)
                current=self._next(current,h,canonical);n+=1;self.redirects+=1;continue
            exigir(code==200,"asset_status_"+str(code),path)
            exigir(sha(b)==digest,"asset_sha_divergente",path)
            try:validate_headers(h,name)
            except Refusa as exc:raise Refusa(exc.code,path) from None
            return
    def missing(self,path):
        exigir(path in NEGATIVE,"rota_fora_whitelist")
        code,_,_=self._fetch(path)
        # No redirect or HTML SPA fallback is accepted for private/unknown paths.
        exigir(code==404,"rota_ausente_status_"+str(code),path)
    def run(self):
        for route in sorted(self.paths):self.asset(route)
        # Direct, slashless user entrypoints. Same-origin canonical alias only.
        aliases=("/app/estudo","/app/planejar")
        for route in aliases:self.asset(route)
        for route in NEGATIVE:self.missing(route)
        return {"ok":True,"assets_sha_exatos":40,"aliases_exatas":len(aliases),"ausentes_404":len(NEGATIVE),
                "csp_robots_mime":True,"headers_mime_200_validados":40+len(aliases),
                "mime_escopo":"40_assets_canonicos_e_2_aliases_resposta_final_200",
                "headers_mime_404_validados":False,
                "timeout_escopo":"monotonico_cooperativo_sem_watchdog",
                "requests":self.requests,"redirects_same_origin":self.redirects,
                "bytes":self.nbytes,"browser_jornada_testada":False,"deploy_executado":False}
def verify(origin,manifest_bytes,transport=None):
    # Validate BOTH before constructing any transport.
    o=parse_origin(origin);rows=parse_manifest(manifest_bytes)
    return Runner(o,rows,transport if transport is not None else network_transport()).run()
class SafeParser(argparse.ArgumentParser):
    def error(self,msg):raise Refusa("argumentos_invalidos")
def main():
    ap=SafeParser(description=__doc__)
    ap.add_argument("--origin",required=True,help="URL HTTPS autorizada do Worker convidado V22")
    ap.add_argument("--manifest",type=pathlib.Path,required=True,help="SHA256SUMS da release selada V22")
    ns=ap.parse_args();parse_origin(ns.origin)
    p=ns.manifest
    exigir(p.is_file() and not p.is_symlink() and 0<p.stat().st_size<=64000,"manifesto_arquivo")
    with p.open("rb") as f:b=f.read(64001)
    print(json.dumps(verify(ns.origin,b),ensure_ascii=False,separators=(",",":")))
if __name__=="__main__":
    try:main()
    except Refusa as exc:
        print(json.dumps({"ok":False,"error":exc.code,"route":exc.route,"browser_jornada_testada":False},ensure_ascii=False),file=sys.stderr)
        sys.exit(1)
    except (Exception,KeyboardInterrupt):
        print('{"ok":false,"error":"aceite_recusado","browser_jornada_testada":false}',file=sys.stderr)
        sys.exit(1)
