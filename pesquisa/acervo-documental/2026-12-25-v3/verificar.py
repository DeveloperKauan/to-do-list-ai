#!/usr/bin/env python3
"""Read-only validation of V3 metadata and exact V2 ancestry; no integration or scoring."""
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
import csv
import hashlib
import json
import re

HERE = Path(__file__).resolve().parent
V2_HERE = HERE.parent / '2026-12-25'
POS_HEADER = (
    'recorte prova edicao ano_aplicacao fase dia modalidade variante posicao idioma '
    'pagina_fisica estado_documental consulta_metadados exercicio_ativo pontuavel fonte_oficial'
).split()
REC_HEADER = (
    'recorte prova edicao ano_aplicacao data_aplicacao fase dia modalidade variante '
    'posicoes_nominais apoios_privados reservas anulacoes pendentes raster_historico texto_sem_raster '
    'modo_indeterminado por_aluno_EN_posicoes por_aluno_EN_apoios por_aluno_EN_reservas '
    'por_aluno_EN_pendentes por_aluno_ES_posicoes por_aluno_ES_apoios por_aluno_ES_reservas '
    'por_aluno_ES_pendentes ativos fonte_oficial_indice'
).split()
DRAFT = 'apoio privado existente'
HELD = 'retenção editorial'
ANNULLED = 'anulação confirmada'
PENDING = 'pendente'
STATUS = (DRAFT, HELD, ANNULLED, PENDING)
INEP = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos'
FUVEST = 'https://www.fuvest.br/acervo-vestibular-'
# Position count, draft count, reserves, annulled, pending, historical raster, text only, unknown mode.
EXPECTED = {
 'ENEM-2026-D1-C1Azul': (95,95,0,0,0,95,0,0),
 'ENEM-2026-D2-C7Azul': (90,86,3,1,0,83,2,1),
 'ENEM-2025-D2-C7Azul': (90,75,12,3,0,75,0,0),
 'FUVEST-2025-F1-V1': (90,79,11,0,0,79,0,0),
 'ENEM-2025-D1-C1Azul': (95,60,35,0,0,0,60,0),
 'FUVEST-2024-F1-V': (90,85,5,0,0,80,5,0),
 'ENEM-2022-D2-C7Azul': (90,70,19,1,0,70,0,0),
 'FUVEST-2023-F1-V': (90,86,4,0,0,86,0,0),
 'ENEM-2021-D2-C7Azul': (90,71,18,1,0,71,0,0),
 'FUVEST-2022-F1-V': (90,53,36,1,0,0,53,0),
 'ENEM-2020-D2-C7Azul': (90,62,26,2,0,62,0,0),
 'FUVEST-2021-F1-V': (90,72,18,0,0,45,27,0),
 'ENEM-2018-D2-C7Azul': (90,55,34,1,0,29,26,0),
 'FUVEST-2020-F1-V': (90,76,14,0,0,74,2,0),
 'ENEM-2017-D1-C1Azul': (95,75,20,0,0,54,21,0),
 'FUVEST-2019-F1-V': (90,78,12,0,0,72,6,0),
 'ENEM-2024-D1-C1Azul': (95,86,9,0,0,82,4,0),
 'FUVEST-2018-F1-Vimprensa': (90,61,29,0,0,28,33,0),
 'ENEM-2023-D1-C1Azul': (95,89,6,0,0,87,2,0),
 'ENEM-2021-D1-C1Azul': (95,79,16,0,0,79,0,0),
 'ENEM-2019-D1-C1Azul': (95,79,16,0,0,78,1,0),
}
COUNT_FIELDS = ('posicoes_nominais','apoios_privados','reservas','anulacoes','pendentes',
                'raster_historico','texto_sem_raster','modo_indeterminado')

def read_csv(name, header, root=HERE):
    with (root/name).open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream, delimiter=';')
        assert reader.fieldnames == header, f'Unexpected fields: {name}'
        rows = list(reader)
    assert all(None not in r and None not in r.values() for r in rows), name
    assert all(not re.match(r'^[=+@-]', v) and not any(ch in v for ch in ('\n','\r','\x00'))
               for r in rows for v in r.values()), f'Unsafe field in {name}'
    return rows

def integer(s, lo, hi):
    assert re.fullmatch(r'0|[1-9][0-9]*', s), f'Not an integer: {s!r}'
    n = int(s)
    assert lo <= n <= hi, f'Out of range: {n}'
    return n

def base_identity(r, source_field):
    ed = integer(r['edicao'], 2017, 2026)
    ay = integer(r['ano_aplicacao'], 2017, 2026)
    exam, variant = r['prova'], r['variante']
    assert exam in ('ENEM','FUVEST')
    if exam == 'ENEM':
        assert r['fase'] == '' and r['dia'] in ('1','2')
        assert variant == ('C1 Azul' if r['dia']=='1' else 'C7 Azul')
        assert ay == (2021 if ed==2020 else ed)
        assert r['modalidade']=='regular nacional impresso'
        assert r[source_field] in (INEP, f'{INEP}/{ed}')
        ref = f'ENEM-{ed}-D{r["dia"]}-{variant.replace(" ","")}'
    else:
        assert r['fase']=='1' and r['dia']==''
        assert variant==('V1' if ed==2025 else 'V imprensa' if ed==2018 else 'V')
        assert ay==(2021 if ed==2021 else ed-1)
        assert r['modalidade']=='regular'
        assert r[source_field]==f'{FUVEST}{ed}/'
        ref = f'FUVEST-{ed}-F1-{variant.replace(" ","")}'
    assert ref == r['recorte'] and ref in EXPECTED
    return exam, ed, variant

def sha256_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify_sums():
    names = {'README.md','posicoes.csv','recortes.csv','verificar.py'}
    declared = {}
    for line in (HERE/'SHA256SUMS').read_text(encoding='utf-8').splitlines():
        match = re.fullmatch(r'([0-9a-f]{64})  ([a-zA-Z0-9_.]+)', line)
        assert match and match[2] in names and match[2] not in declared
        declared[match[2]] = match[1]
    assert set(declared) == names
    assert all(sha256_file(HERE/name) == digest for name,digest in declared.items())

def verify_v2_ancestry(positions, cuts):
    # V2 stays intact. Only two existing 2024 statuses change; one separate
    # 2019 cut is appended. Exact old file hashes and semantic preimages matter.
    assert sha256_file(V2_HERE/'posicoes.csv') == 'cf09011651b696629a83ef8546f3cb0b3691bf29749ed6845cbbef28fd9c140e'
    assert sha256_file(V2_HERE/'recortes.csv') == 'fd660c7f1eb01ba675804c228b65c0058b11d250d3b0a1d9041e20f1a95d5729'
    original = read_csv('posicoes.csv', POS_HEADER, V2_HERE)
    original_cuts = read_csv('recortes.csv', REC_HEADER, V2_HERE)
    assert len(original) == 1830 and len(original_cuts) == 20
    changes = {'EN': HELD, 'ES': DRAFT}
    changed = set()
    expected = []
    for prior in original:
        row = dict(prior)
        if row['recorte']=='ENEM-2024-D1-C1Azul' and row['posicao']=='2':
            lang = row['idioma']
            assert lang in changes and row['estado_documental']==PENDING
            assert lang not in changed
            row['estado_documental'] = changes[lang]
            changed.add(lang)
        expected.append(row)
    assert changed == {'EN','ES'} and positions[:1830] == expected
    new = positions[1830:]
    assert len(new)==95 and all(r['recorte']=='ENEM-2019-D1-C1Azul' for r in new)
    assert not any(r['recorte']=='ENEM-2019-D1-C1Azul' for r in original)
    assert {(r['posicao'],r['idioma']) for r in new} == (
        {(str(n),lang) for n in range(1,6) for lang in ('EN','ES')} |
        {(str(n),'COMUM') for n in range(6,91)})
    new_cuts = []
    for prior in original_cuts:
        row = dict(prior)
        if row['recorte']=='ENEM-2024-D1-C1Azul':
            assert (row['apoios_privados'], row['reservas'], row['pendentes'], row['raster_historico']) == ('85','8','2','81')
            row.update(apoios_privados='86', reservas='9', pendentes='0', raster_historico='82',
                       por_aluno_EN_reservas='9', por_aluno_EN_pendentes='0',
                       por_aluno_ES_apoios='84', por_aluno_ES_pendentes='0')
        new_cuts.append(row)
    assert cuts[:20]==new_cuts and cuts[20]['recorte']=='ENEM-2019-D1-C1Azul'

def validate():
    verify_sums()
    positions = read_csv('posicoes.csv', POS_HEADER)
    cuts = read_csv('recortes.csv', REC_HEADER)
    assert len(positions)==1925 and len(cuts)==21
    verify_v2_ancestry(positions, cuts)
    by_cut = defaultdict(list)
    seen=set()
    for row in positions:
        exam, ed, variant=base_identity(row,'fonte_oficial')
        n=integer(row['posicao'],1,180)
        lang=row['idioma']
        if exam=='ENEM' and row['dia']=='1':
            assert (1<=n<=5 and lang in ('EN','ES')) or (6<=n<=90 and lang=='COMUM')
        elif exam=='ENEM':
            assert 91<=n<=180 and lang=='COMUM'
        else:
            assert 1<=n<=90 and lang=='COMUM'
        if row['pagina_fisica']:
            match=re.fullmatch(r'([1-9][0-9]*)(?:–([1-9][0-9]*))?',row['pagina_fisica'])
            assert match
            lo=int(match[1]); hi=int(match[2] or match[1])
            assert 1<=lo<=hi<=180
        assert row['estado_documental'] in STATUS
        assert row['consulta_metadados']=='candidata à publicação'
        assert row['exercicio_ativo']=='não' and row['pontuavel']=='não'
        key=(row['recorte'],n,lang)
        assert key not in seen
        seen.add(key)
        by_cut[row['recorte']].append(row)
    assert len(seen)==1925 and set(by_cut)==set(EXPECTED)
    assert tuple(Counter(r['estado_documental'] for r in positions)[s] for s in STATUS)==(1572,343,10,0)
    assert not any(r['estado_documental']==PENDING for r in positions)
    assert sum(r['recorte']=='ENEM-2019-D1-C1Azul' for r in positions)==95
    counts=Counter()
    for cut in cuts:
        exam,ed,variant=base_identity(cut,'fonte_oficial_indice')
        if cut['data_aplicacao']:
            assert re.fullmatch(r'\d{4}-\d{2}-\d{2}',cut['data_aplicacao'])
            assert date.fromisoformat(cut['data_aplicacao']).year==int(cut['ano_aplicacao'])
        key=cut['recorte']
        assert counts[key]==0
        counts[key]+=1
        numbers=tuple(integer(cut[k],0,180) for k in COUNT_FIELDS)
        assert numbers==EXPECTED[key]
        rows=by_cut[key]
        st=Counter(row['estado_documental'] for row in rows)
        assert numbers[:5]==(len(rows),*(st[k] for k in STATUS))
        assert numbers[5]+numbers[6]+numbers[7]==numbers[1]
        assert integer(cut['ativos'],0,0)==0
        for row in rows:
            assert all(cut[f]==row[f] for f in ('prova','edicao','ano_aplicacao','fase','dia','modalidade','variante'))
            assert cut['fonte_oficial_indice']==row['fonte_oficial']
        if exam=='ENEM' and cut['dia']=='1':
            common=[r for r in rows if r['idioma']=='COMUM']
            assert len(common)==85
            for lang in ('EN','ES'):
                partial=[r for r in rows if r['idioma']==lang]
                assert len(partial)==5
                student=common+partial
                prefix=f'por_aluno_{lang}_'
                assert len(student)==90 and integer(cut[prefix+'posicoes'],90,90)==90
                sw=Counter(r['estado_documental'] for r in student)
                assert integer(cut[prefix+'apoios'],0,90)==sw[DRAFT]
                assert integer(cut[prefix+'reservas'],0,90)==sw[HELD]
                pv=cut[prefix+'pendentes']
                assert integer(pv or '0',0,90)==sw[PENDING]
        else:
            assert all(cut[f]=='' for f in REC_HEADER if f.startswith('por_aluno_'))
    assert set(counts)==set(EXPECTED)
    assert tuple(sum(int(r[f]) for r in cuts) for f in COUNT_FIELDS)==(1925,1572,343,10,0,1329,242,1)
    assert sum(int(r['apoios_privados']) for r in cuts if r['prova']=='ENEM')==982
    assert sum(int(r['apoios_privados']) for r in cuts if r['prova']=='FUVEST')==590
    print(json.dumps({'resultado':'OK','recortes':21,'posicoes_nominais':1925,'apoios_privados':1572,
                      'reservas':343,'anulacoes':10,'pendentes':0,'exercicios_ativos':0,
                      'ancestral_v2_verificado':True,
                      'nenhuma_chave_material_ou_dado_pessoal':True},ensure_ascii=False))

if __name__ == '__main__':
    validate()
