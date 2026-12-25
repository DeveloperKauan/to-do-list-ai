#!/usr/bin/env python3
"""Read-only validation of V7 metadata and exact V6/V5/V4/V3/V2 ancestry; no integration or scoring."""
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
import csv
import hashlib
import json
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
V6_HERE = HERE.parent / '2026-12-25-v6'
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
 'ENEM-2017-D2-C7Azul': (90,62,28,0,0,62,0,0),
 'ENEM-2024-D2-C7Azul': (90,38,51,1,0,0,38,0),
 'ENEM-2023-D2-C7Azul': (90,29,60,1,0,0,29,0),
 'ENEM-2025-D6-C7Azul': (90,30,60,0,0,0,30,0),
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
        assert r['fase'] == ''
        # Narrow extra-application allowlist extension: D6 is administration
        # code of the second day of the national 2025 reapplication, not D2.
        if r['dia']=='6':
            assert ed==2025 and ay==2025 and variant=='C7 Azul'
            assert r['modalidade']=='reaplicação nacional impressa'
            assert r[source_field]==f'{INEP}/2025'
        else:
            assert r['dia'] in ('1','2')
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

def verify_v6_ancestry(positions, cuts):
    # Preserve all five ancestral files byte-for-byte and execute the existing
    # read-only V6 verifier, which checks V5, V4, V3 and V2 ancestry and hashes.
    ancestral_hashes = {
        'README.md': 'f66a874f4418224dfb04a2aeb5e9ce42cc0d86bc43cf9ef9da728a73cc25a301',
        'SHA256SUMS': '2e010d11dcf234ac245f64c920a054138ce3cfb0db5b89542b1161d9b8200e32',
        'posicoes.csv': '058edcf382bf0912580006d45ce4b40b59d4c3a33492e5b09347552906095055',
        'recortes.csv': 'b476acdda97491b11b10720220717a2886661877e07e390896b53f148d9476ac',
        'verificar.py': '34cd3d26aef4ab7a9293bc1810278cb56687f7cec9d13b4128302cdd818f48aa',
    }
    assert all(sha256_file(V6_HERE/name)==digest for name,digest in ancestral_hashes.items())
    subprocess.run([sys.executable, str(V6_HERE/'verificar.py')],
                   cwd=V6_HERE, check=True, capture_output=True)
    original = read_csv('posicoes.csv', POS_HEADER, V6_HERE)
    original_cuts = read_csv('recortes.csv', REC_HEADER, V6_HERE)
    assert len(original)==2195 and len(original_cuts)==24
    assert positions[:2195]==original and cuts[:24]==original_cuts
    for name in ('posicoes.csv','recortes.csv'):
        assert (HERE/name).read_bytes().startswith((V6_HERE/name).read_bytes())
    new = positions[2195:]
    ref = 'ENEM-2025-D6-C7Azul'
    assert not any(r['recorte']==ref for r in original)
    assert len(new)==90 and len(cuts[24:])==1 and cuts[24]['recorte']==ref
    assert [int(r['posicao']) for r in new]==list(range(91,181))
    assert all(r['recorte']==ref and r['idioma']=='COMUM' and r['dia']=='6'
               and r['modalidade']=='reaplicação nacional impressa' for r in new)
    reserve_positions = {91, 92, 93, 94, 95, 96, 97, 98, 100, 102, 104, 105, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 138, 143, 147, 149, 150, 154, 155, 156, 157, 158, 160, 162, 164, 168, 170, 172, 174, 175, 178}
    unknown_pages = {91, 92, 93, 94, 95, 96, 97, 116, 117, 118, 122, 123, 124, 125, 126, 127, 128, 131, 132, 133, 134, 135, 154, 155, 156, 157}
    expected_pages = ('', '', '', '', '', '', '', '4', '4', '4', '5', '5', '5', '5', '6', '6', '6', '6', '7', '7', '7', '7', '8', '8', '8', '', '', '', '10', '10', '10', '', '', '', '', '', '', '', '13', '13', '', '', '', '', '', '16', '16', '16', '16', '17', '17', '17', '18', '18', '18', '19', '20', '20', '20', '20', '21', '21', '21', '', '', '', '', '23', '23', '23', '23', '24', '24', '25', '26', '26', '27', '27', '28', '28', '28', '28', '29', '29', '29', '30', '30', '30', '31', '31')
    assert {int(r['posicao']) for r in new if r['estado_documental']==HELD}==reserve_positions
    assert {int(r['posicao']) for r in new if r['pagina_fisica']==''}==unknown_pages
    assert unknown_pages <= reserve_positions and 150 in reserve_positions
    assert not any(r['estado_documental']==ANNULLED for r in new)
    assert all(r['estado_documental']==(HELD if int(r['posicao']) in reserve_positions else DRAFT)
               and r['pagina_fisica']==expected_pages[i]
               for i,r in enumerate(new))
    assert cuts[24]['data_aplicacao']==''

def validate():
    verify_sums()
    positions = read_csv('posicoes.csv', POS_HEADER)
    cuts = read_csv('recortes.csv', REC_HEADER)
    assert len(positions)==2285 and len(cuts)==25
    verify_v6_ancestry(positions, cuts)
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
    assert len(seen)==2285 and set(by_cut)==set(EXPECTED)
    assert tuple(Counter(r['estado_documental'] for r in positions)[s] for s in STATUS)==(1731,542,12,0)
    assert not any(r['estado_documental']==PENDING for r in positions)
    assert sum(r['recorte']=='ENEM-2019-D1-C1Azul' for r in positions)==95
    assert sum(r['recorte']=='ENEM-2017-D2-C7Azul' for r in positions)==90
    assert sum(r['recorte']=='ENEM-2024-D2-C7Azul' for r in positions)==90
    assert sum(r['recorte']=='ENEM-2023-D2-C7Azul' for r in positions)==90
    assert sum(r['recorte']=='ENEM-2025-D6-C7Azul' for r in positions)==90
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
    assert tuple(sum(int(r[f]) for r in cuts) for f in COUNT_FIELDS)==(2285,1731,542,12,0,1391,339,1)
    assert sum(int(r['apoios_privados']) for r in cuts if r['prova']=='ENEM')==1141
    assert sum(int(r['apoios_privados']) for r in cuts if r['prova']=='FUVEST')==590
    print(json.dumps({'resultado':'OK','recortes':25,'posicoes_nominais':2285,'apoios_privados':1731,
                      'reservas':542,'anulacoes':12,'pendentes':0,'exercicios_ativos':0,
                      'ancestral_v6_v5_v4_v3_v2_verificados':True,
                      'recorte_d6_reaplicacao_separado':True,
                      'historico_extra370_nao_somado':True,
                      'delta_historico_de_apoios':0,
                      'overlap_44_historicos':'desconhecido',
                      'nenhuma_chave_material_ou_dado_pessoal':True},ensure_ascii=False))

if __name__ == '__main__':
    validate()
