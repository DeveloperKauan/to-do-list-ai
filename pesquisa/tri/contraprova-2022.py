"""Conferência retrospectiva offline: PDF e arquivos de itens fixados. Sem boletins."""
import argparse
import bz2
import hashlib
import json
import math
import re
import struct
import subprocess
from pathlib import Path

HASHES = {
    "regular": "1b4b0cd0978bfc6c862d9631c4f8a5c25091938d09acfd2bd8c8b510764cb118",
    "reaplicacao": "dc724007cd1c51079a941a0a78814f3e7689f330d9502e151133be6ede8ffcd1",
    "itens": "521dd47ec7b48c4166fbfbad8914c6c2109d56f730ddc814cfb9eafa0bc61665",
    "itens-inicial": "447012d148df7badfffb42afa0c049fd0cfc49bce327bdd535cd9d62dc56835e",
    "dic.cad": "23838168fed95289f697955d3c8ec0334a06ea5997919a48b95d0f54c708f919",
    "constantes": "9e6d2baf98fd1a1d9ddebb0c25e547bdb48888dc63418a9eadb6310ebb4b8971",
}
def validar(ok):
    if not ok:
        raise ValueError("Incompatível com a fonte e o esquema auditados")

def verificar(path, chave):
    validar(path.is_file() and 0 < path.stat().st_size <= (2_000_000 if chave in ("regular","reaplicacao") else 65_000))
    b = path.read_bytes()
    validar(hashlib.sha256(b).hexdigest() == HASHES[chave])
    return b

def tab(path, nome, chave=None):
    # Leitor mínimo destes hashes, não importador geral de RData.
    raw = bz2.decompress(verificar(path, chave or nome))
    validar(raw[:7] == b"RDX2\nX\n")
    off = 19
    def inteiro():
        nonlocal off
        v, = struct.unpack_from(">i", raw, off)
        off += 4
        return v
    def string():
        nonlocal off
        validar(inteiro() & 255 == 9)
        tamanho = inteiro()
        if tamanho < 0:
            return None
        v = raw[off:off+tamanho].decode("utf-8", errors="replace")
        off += tamanho
        return v
    def vetor():
        nonlocal off
        tipo, n = inteiro() & 255, inteiro()
        if tipo == 16:
            return [string() for _ in range(n)]
        validar(tipo in (13, 14))
        fmt = "i" if tipo == 13 else "d"
        v = struct.unpack_from(">"+str(n)+fmt, raw, off)
        off += n*struct.calcsize(fmt)
        return v
    validar(inteiro() & 255 == 2 and inteiro()==1 and string()==nome)
    validar(inteiro() & 255 == 19)
    vetores = [vetor() for _ in range(inteiro())]
    i = raw.find(b"\x00\x00\x00\x05names", off)
    validar(i >= off)
    off = i+9
    nomes = vetor()
    validar(len(nomes)==len(vetores) and len(set(nomes))==len(nomes))
    return dict(zip(nomes, vetores, strict=True))

def itens_caderno(t, caderno):
    cols = ("CO_POSICAO", "TX_GABARITO", "IN_ITEM_ABAN", "NU_PARAM_A", "NU_PARAM_B", "NU_PARAM_C", "CO_PROVA")
    itens = sorted(r[:-1] for r in zip(*(t[c] for c in cols), strict=True) if r[-1]==caderno)
    validar([r[0] for r in itens]==list(range(136,181)))
    return itens

def gabarito(path, tipo):
    verificar(path, tipo)
    txt = subprocess.check_output(["pdftotext", "-layout", str(path.resolve()), "-"], text=True, stderr=subprocess.DEVNULL)
    achados = [(int(n), t.upper()) for n, t in
        re.findall(r"\b(\d{3})\s+([A-E]\b|anulad[oa])", txt, re.I) if 136<=int(n)<=180]
    validar(len(achados)==45 and {n for n,_ in achados}==set(range(136,181)))
    return dict(achados)

def comparar_chave(gab, itens):
    return sum(k==gab[i] or (aband==1 and gab[i].startswith("ANULAD"))
        for i,k,aband,*_ in itens)

def grade(n, maximo):
    return [maximo*(2*i/(n-1)-1) for i in range(n)]

def eap(ps, vetor, pontos, em_log=False):
    def q(t,a,b,c):
        return c+(1-c)/(1+math.exp(-a*(t-b)))
    if em_log:
        logs = [-theta**2/2+sum(math.log(v if u else 1-v)
                for u, v in zip(vetor,(q(theta,*p) for p in ps),strict=True)) for theta in pontos]
        maior = max(logs)
        pesos = [math.exp(l-maior) for l in logs]
    else:
        pesos = [math.exp(-theta**2/2)*math.prod(v if u else 1-v
                for u, v in zip(vetor,(q(theta,*p) for p in ps),strict=True)) for theta in pontos]
    return math.fsum(theta*p for theta,p in zip(pontos,pesos,strict=True))/math.fsum(pesos)

def main():
    a=argparse.ArgumentParser(description=__doc__)
    for nome in ("regular", "reaplicacao", "itens", "itens-inicial", "dic-cad", "constantes"):
        a.add_argument("--"+nome,type=Path,required=True)
    args=a.parse_args()
    t=tab(args.itens,"itens")
    ini=tab(args.itens_inicial, "itens", "itens-inicial")
    d=tab(args.dic_cad,"dic.cad")
    c=tab(args.constantes,"constantes")
    reg=gabarito(args.regular,"regular")
    reap=gabarito(args.reaplicacao,"reaplicacao")
    ir=itens_caderno(t,1075)
    outro=itens_caderno(t,1155)
    b=[r[0] for r in ir if r[2]==1]
    b_ini=[r[0] for r in itens_caderno(ini,1075) if r[2]==1]
    pares=[[comparar_chave(g,i) for i in (ir,outro)] for g in (reg,reap)]
    validar(all(pares[i][i]==45 for i in (0,1)))
    reg_publico=[i for i,k in reg.items() if k.startswith("ANULAD")]
    validar(reg_publico==[157] and b_ini==b==[141,157] and reg[141] in "ABCDE")
    valido=[tuple(map(float,r[3:6])) for r in ir if r[2]==0]
    n=len(valido)
    coef=dict((area,(d,k)) for area,d,k in zip(c["area"],c["d"],c["k"],strict=True))
    d0,k0=coef["MT"]
    correcao=[]
    for nome,vetor in (("sintetico_primeiras_21", [1]*21+[0]*(n-21)),
                       ("sintetico_ultimas_21", [0]*(n-21)+[1]*21)):
        x=eap(valido,vetor,grade(40,4))
        y=eap(valido,vetor,grade(40,4),em_log=True)
        z=eap(valido,vetor,grade(20001,10),em_log=True)
        validar(abs(x-y)<1e-12)
        correcao.append({
            "caso":nome, "acertos":sum(vetor), "theta_40":x,
            "valor_eap_retrospectivo":round(d0+k0*x,1),
            "valor_com_escala_generica_do_laboratorio":round(500+100*x,1),
            "delta_pontos_grade_fina":round(k0*(z-x),9),
        })
    print(json.dumps({
        "tipo":"reproducao_numerica_retrospectiva_com_vetores_sinteticos_sem_boletins",
        "sha256":HASHES,"pares_concordancias_regular_reaplicacao":pares,
        "anuladas_gabarito_publico":reg_publico, "excluidas_pacote_inicial_2023":b_ini,
        "excluidas_pacote_atual_2024":b, "total_validados_calculo_posterior":n,
        "codigos_dicionario_mt_2022": sorted(c for a,y,c in zip(d["area"],d["ano"],d["codigo"],strict=True)
                                            if a=="MT" and y==2022 and c in (1075,1155)),
        "controles":correcao,
    },indent=2))

if __name__=="__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, struct.error):
        raise SystemExit("Conferência não concluída. Verifique os seis hashes e pdftotext.") from None
