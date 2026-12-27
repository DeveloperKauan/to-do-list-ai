// Consulta documental de parâmetros de item publicados pelo INEP.
// Uso editorial privado em snapshot identificado, validado e imutável pelo chamador.
// Não é estimador TRI, rota HTTP, classificação de dificuldade ou correção.
const FONTE = Object.freeze({
  item: '521dd47ec7b48c4166fbfbad8914c6c2109d56f730ddc814cfb9eafa0bc61665',
  dic: '23838168fed95289f697955d3c8ec0334a06ea5997919a48b95d0f54c708f919',
  revisao: '4012dfca65a683a353d725a36b647bda8f9d62e6'
});
const FORMAS = new Map([
  [503,[2019,2,7,'CN']], [507,[2019,1,1,'CH']],
  [511,[2019,1,1,'LC']], [515,[2019,2,7,'MT']],
  [1055,[2022,1,1,'CH']], [1065,[2022,1,1,'LC']],
  [1075,[2022,2,7,'MT']], [1085,[2022,2,7,'CN']],
  [1191,[2023,1,1,'CH']], [1201,[2023,1,1,'LC']],
  [1211,[2023,2,7,'MT']], [1221,[2023,2,7,'CN']]
]);
const SIDE = "SELECT name,type FROM sqlite_master WHERE name IN ('tri_item_parametro_documental','tri_item_exclusao_documental') ORDER BY name";
const SQL = `SELECT q.id,q.prova_id,q.edicao,q.ano_aplicacao,q.dia,q.variante,q.grupo,q.posicao,q.idioma,
  t.co_item,t.co_prova,t.co_posicao_inep,t.tp_lingua_inep,t.nu_param_a_original,
  t.nu_param_b_original,t.nu_param_c_original,t.fonte_item_sha256,t.fonte_dic_sha256,t.fonte_commit
  FROM v_questoes q JOIN tri_item_parametro_documental t ON t.questao_id=q.id
  WHERE q.id=? AND q.exame='ENEM'
    AND q.tipo_representacao IN ('META_HOLD','VISUAL_HOLD','PEDAGOGIA_HOLD_SEM_ENUNCIADO','TEXTO_PRIVADO_HOLD_DECLARADO')
    AND q.publicado=0 AND q.treino=0 AND q.pontuavel=0 AND q.qa_liberacao=0
    AND NOT EXISTS(SELECT 1 FROM tri_item_exclusao_documental e
      WHERE e.questao_id=q.id OR e.co_item=t.co_item)`;
const indisponivel=()=>Object.assign(Error('Consulta documental indisponível'),{status:409});
function idValidado(id) {
  if(typeof id!=='string'||!id.length||id.length>240||/[\x00-\x1f\x7f]/.test(id))
    throw Object.assign(Error('Identificador inválido'),{status:400});
  return id;
}
function esquema(rows) {
  if(!Array.isArray(rows))throw indisponivel();
  if(rows.length===0)return false; // geração sem importação TRI
  if(rows.length!==2||rows[0]?.name!=='tri_item_exclusao_documental'||rows[1]?.name!=='tri_item_parametro_documental'||rows.some(r=>r.type!=='table'))
    throw indisponivel();
  return true;
}
const decimal=s=>typeof s==='string'&&s.length<=64&&/^-?\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(Number(s));
function projetar(id,rows) {
  if(!Array.isArray(rows)||rows.length>1)throw indisponivel();
  if(!rows.length)return null;
  const r=rows[0],forma=FORMAS.get(r.co_prova);
  if(!forma||!Number.isSafeInteger(r.co_item)||r.co_item<=0||
    !Number.isSafeInteger(r.co_posicao_inep)||
    r.fonte_item_sha256!==FONTE.item||r.fonte_dic_sha256!==FONTE.dic||r.fonte_commit!==FONTE.revisao)
    return null;
  const [ano,dia,caderno,area]=forma;
  const p=r.co_posicao_inep,l=r.tp_lingua_inep;
  let pos,idioma='comum';
  if(area==='LC'){
    if(ano===2023) {
      if(!((p>=1&&p<=5&&l===0)||(p>=6&&p<=10&&l===1)||(p>=11&&p<=50&&l===null)))return null;
      pos=p-(p>5?5:0);
    }else{
      if(!((p>=1&&p<=5&&(l===0||l===1))||(p>=6&&p<=45&&l===null)))return null;
      pos=p;
    }
    idioma=l===0?'en':l===1?'es':'comum';
  }else{
    const off={CH:45,CN:90,MT:135}[area];
    if(l!==null)return null;
    if(ano===2023){if(p<1||p>45)return null;pos=p+off;}
    else {if(p<off+1||p>off+45)return null;pos=p;}
  }
  const prova=`enem-${ano}-regular-nacional-d${dia}-c${caderno}-azul`;
  if(id!==`${prova}-q${String(pos).padStart(3,'0')}-${idioma}`||
    r.id!==id||r.prova_id!==prova||r.edicao!==ano||r.ano_aplicacao!==ano||r.dia!==dia||
    r.variante!==`C${caderno}-Azul`||r.grupo!=='regular nacional'||r.posicao!==pos||r.idioma!==idioma)return null;
  const a=r.nu_param_a_original,b=r.nu_param_b_original,c=r.nu_param_c_original;
  if(![a,b,c].every(decimal)||Number(a)<=0||Number(c)<0||Number(c)>=1)return null;
  return {
    id,escopo:'OCORRENCIA_OFICIAL_NOMINAL',edicao:ano,area,dia,variante:r.variante,posicao:pos,idioma,
    parametros_publicados:{a,b,c},
    fonte:{instituicao:'INEP',conjunto:'microEnem / itens.rda',revisao:FONTE.revisao},
    uso:'Somente metadados retrospectivos do item oficial; não são parâmetros validados de qualquer adaptação, nota ou diagnóstico.'
  };
}
// Não abre arquivo, não aceita caminho/binding do usuário e não altera o banco.
// O processo editorial já deve fornecer a conexão privada em leitura.
export function lerTriDocumentalLocal(db,id) {
  id=idValidado(id);
  if(!esquema(db.prepare(SIDE).all()))return null;
  return projetar(id,db.prepare(SQL).all(id));
}
// O chamador fornece a mesma geração privada selada. Nunca binding de progresso.
// Ausência dos dois sidecars: sem dado. Esquema parcial/erro: indisponível.
export async function lerTriDocumentalD1(db,id) {
  id=idValidado(id);
  async function all(stmt, ...args) {
    const prepared=db.prepare(stmt);
    const r=await (args.length?prepared.bind(...args):prepared).all();
    if(r?.success!==true||!Array.isArray(r.results))throw indisponivel();
    return r.results;
  }
  if(!esquema(await all(SIDE)))return null;
  return projetar(id,await all(SQL,id));
}
