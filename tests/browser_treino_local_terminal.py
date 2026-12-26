#!/usr/bin/env python3
"""Browser transport/readback only; no app UI, identity, real bank or host.
Use the exact candidate checkout: python driver.py --repo /path/to/review
The test fixture emits ephemeral credentials to an internal pipe, not to the report.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import select
import socket
import subprocess
import uuid
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

PINS = {
    "tests/treino-local-fixture.mjs": "98c112f19eab95c027af0a162c8af000ddd4f536",
    "tests/treino-api-local.test.mjs": "099e8a40c8df5ec72100fdd7ab77e27a4a5404ba",
    "servidor/tentativas.mjs": "f464ce69825a6273f21df79618df7a308103e7c4",
    "servidor/api.mjs": "f1dc326dbf465ccb75a3c0c0bfeef515597bb271",
    "motor/integracao.mjs": "0b10a6c4bf4b9c270bc6ac3d90ca2872e01c36c7",
    "motor/plano-inicio-treino.mjs": "02c5cfbbcca91a7d266e0dec3564c26e6e32a350",
    "prepara/plano-semanal.js": "c202010c59e5236187b6025cd7f358aa455ef891",
    "servidor/tentativas-operacoes.mjs": "154a58ccf389d3a144387c5770ffc088add37ae3",
    "motor/simulado.mjs": "f3e17f444f6336e086e89bdd12f05358b1268796",
    "motor/aprendizado.mjs": "d7e9dfcd2986b0d3a960d44f70c3e44687f80f1f",
    "motor/caderno.mjs": "731aeabc165bae077cb42f2afd1f210c35740d8f",
    "motor/rubrica.mjs": "b47e063b4ac0fa729b4b996c1e03a3ae4f506b97",
    "tests/fonte-ficticia.mjs": "fd6b50808217ff7bc6bdc20c49a61271e8e3243b",
}

LAUNCH = """
import {once} from 'node:events';
import {iniciarTreinoFixtureLocal} from './tests/treino-local-fixture.mjs';
const lab=await iniciarTreinoFixtureLocal({porta:Number(process.argv[1]),falharPrimeiraRespostaDepoisDoCommit:true});
try {
  console.log(JSON.stringify({url:lab.url,credencial:lab.credencialDeTeste(0),outra:lab.credencialDeTeste(1)}));
  process.stdin.resume();
  await once(process.stdin,'end');
} finally { await lab.fechar(); }
"""
INIT = """
window.__qaStorageWrites=0;
for (const k of ['setItem','removeItem','clear']) {
  const f=Storage.prototype[k];
  Storage.prototype[k]=function(...args){
    window.__qaStorageWrites++; return f.apply(this,args);
  };
}
"""
FETCH = """
async ({token,acao,corpo})=>{
  const r = await fetch('/v1/local/treino/'+acao,{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
    body:JSON.stringify(corpo)
  });
  return {status:r.status,cache:r.headers.get('Cache-Control'),body:await r.json()};
}
"""

def blob(path):
    b = path.read_bytes()
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()

def origin(url):
    u = urlsplit(url)
    return f"{u.scheme}://{u.netloc}"

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--repo", type=Path, required=True)
    p.add_argument("--chrome", default=os.environ.get("PREPARA_QA_CHROMIUM"))
    args = p.parse_args()
    repo = args.repo.resolve()
    assert all(blob(repo / k) == v for k, v in PINS.items()), "Blobs não correspondem ao candidato pinado"

    # Reserve a porta via OS e use exatamente essa origem na fábrica.
    # Se não estiver disponível ao iniciar, falhe: não ampliar o acesso.
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    proc = subprocess.Popen(["node", "--input-type=module", "-e", LAUNCH, str(porta)],
        cwd=repo, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        if not select.select([proc.stdout], [], [], 15)[0]:
            raise RuntimeError("Fixture não iniciou")
        line = proc.stdout.readline()
        if not line:
            raise RuntimeError("Fixture recusou a porta ou encerrou")
        fixture = json.loads(line)
        base = f"http://127.0.0.1:{porta}"
        assert fixture["url"] == base
        token = fixture["credencial"]
        outro = fixture["outra"]
        reqs, externos, origens_post, erros = [], [], [], []
        with sync_playwright() as pw:
            opts = {"headless": True}
            if args.chrome:
                opts["executable_path"] = args.chrome
            browser = pw.chromium.launch(**opts)
            try:
                ctx = browser.new_context(viewport={"width": 390, "height": 844})
                ctx.add_init_script(INIT)
                ctx.route("**/*", lambda route: route.continue_() if origin(route.request.url) == base else route.abort())
                page = ctx.new_page()
                def observar(req):
                    if origin(req.url) != base:
                        externos.append(True)
                    else:
                        reqs.append(req.method)
                        if req.method == "POST":
                            origens_post.append(req.header_value("origin"))
                page.on("request", observar)
                page.on("pageerror", lambda _: erros.append(True))
                def pedir(acao, corpo, status=200, credencial=token):
                    r = page.evaluate(FETCH, {"token": credencial, "acao": acao, "corpo": corpo})
                    assert r["status"] == status and r["cache"] == "no-store", f"Falha no contrato: {acao}"
                    v = r["body"]
                    if status == 200:
                        assert v["fixture"] is True
                    return v
                def limpa():
                    assert page.evaluate("() => [localStorage.length,sessionStorage.length,window.__qaStorageWrites]") == [0,0,0]
                def op():
                    return str(uuid.uuid4())

                # Documento JSON do catálogo VAZIO já serve a origem. Nem
                # renderizador de exercício nem cliente de produto é criado.
                assert page.goto(base + "/v1/catalog").status == 200
                limpa()
                assert pedir("retomar", {}) == {"fixture":True,"situacao":"sem_ativa",
                    "treino":None,"atividade":None,"ultimoTerminal":None}
                x = pedir("iniciar", {"operacao": op(), "plano": "A"})
                tid = x["treino"]["treinoId"]  # ponteiro só no driver, nunca em URL
                q = pedir("abrir", {"treinoId": tid, "posicao": 0, "operacao": op()})
                assert q["treino"]["cursor"] == 0 and q["atividade"]["id"] == "fixture-treino-1"
                assert [o["id"] for o in q["atividade"]["opcoes"]] == ["A","B","C","D"]
                limpa()

                # Reload real do documento, sem persistir dados no cliente.
                assert page.reload().status == 200
                limpa()
                # A leitura não transmite nem requer ponteiro de treino.
                r = pedir("retomar", {})
                assert r["atividade"] == q["atividade"] and r["treino"] == q["treino"]
                tc = {"treinoId": tid, "posicao": 0, "recibo": q["atividade"]["recibo"]}
                assert pedir("terminal", tc, 404) == {"erro":"terminal_indisponivel"}
                resposta = {**tc, "operacao": op(), "tipo": "resposta", "alternativa": "B", "chute": False}
                # Falha 503 determinística após commit, não queda física do socket.
                assert pedir("terminar", resposta, 503) == {"erro":"temporariamente_indisponivel"}
                limpa()
                assert page.reload().status == 200
                limpa()
                consulta = pedir("retomar", {})
                assert consulta["atividade"] is None and consulta["treino"]["cursor"] == 1
                assert consulta["treino"]["resumo"]["respondidas"] == 1
                item = {k:q["atividade"][k] for k in ("id","versao","ocorrencia")}
                ultimo = {"posicao":0,"recibo":tc["recibo"],"tipo":"resposta","item":item}
                assert consulta["ultimoTerminal"] == ultimo
                assert pedir("terminal", tc) == {"fixture":True,"situacao":"terminal_confirmado",
                    "terminal":{"treinoId":tid,"lote":consulta["treino"]["lote"],**ultimo,
                        "correcao":{"estado":"oficial","acertou":True}}}
                assert pedir("terminal", tc, 404, outro) == {"erro":"terminal_indisponivel"}
                replay = pedir("terminar", resposta)
                assert replay["situacao"] == "repetida" and replay["treino"] == consulta["treino"]
                assert pedir("retomar", {}) == consulta
                limpa()
                assert len(origens_post) == 11 and all(o == base for o in origens_post)
                assert not externos and not erros
                ctx.close()
                print(json.dumps({"escopo":"browser_transport_503_after_commit_active_without_pointer_terminal_fixture_only",
                   "chromium":browser.version,"blobs":len(PINS),"posts":len(origens_post),
                   "gets":reqs.count("GET"),"reloads":2,"storage_writes":0,
                   "pedidos_externos":len(externos),"erros_js":len(erros),
                   "interface_produto_testada":False}))
            finally:
                browser.close()
    finally:
        if proc.poll() is None:
            proc.stdin.close()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(timeout=5)
        # Não reproduzir stderr/linha de token.
        proc.stdout.close()
        proc.stderr.close()

if __name__ == "__main__":
    main()
