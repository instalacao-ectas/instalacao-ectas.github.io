(function(){
"use strict";
const $=id=>document.getElementById(id);
const CENTRAL=window.CENTRAL_FERRAMENTAS||{};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate=iso=>{if(!iso)return"—";const d=new Date(iso);if(isNaN(d))return"—";return d.toLocaleDateString("pt-BR")+" "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});};
const fmtDia=iso=>{if(!iso)return"—";const d=new Date(iso);return isNaN(d)?"—":d.toLocaleDateString("pt-BR");};
const diasDesde=iso=>Math.floor((Date.now()-new Date(iso).getTime())/864e5);
const agoTxt=iso=>{const d=diasDesde(iso);return d<=0?"hoje":d===1?"há 1 dia":`há ${d} dias`;};
let toastT;function toast(m,ms){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,ms||3200);}
const CONDS={ok:"Conforme",dan:"Danificada",man:"Em manutenção",falta:"Faltando"};
const ST_CONF={pendente:["Aguardando aprovação","c-info"],aprovada:["Aprovada","c-ok"],devolvida:["Devolvida","c-bad"]};
const ST_OC={aberta:["Aberta","c-bad"],andamento:["Em andamento","c-warn"],resolvida:["Resolvida","c-ok"]};
const SIT={ativa:["Em uso","c-ok"],manutencao:["Em manutenção","c-warn"],baixada:["Baixada","c-mute"]};
const GRUPOS={permanente:"Kit (permanente)",almox:"Almoxarifado",individual:"Individual"};

/* se o site foi atualizado e esta página ainda é a versão anterior guardada no navegador, recarrega sozinha uma vez */
(async()=>{try{const h=await fetch("supervisor.html",{cache:"no-store"}).then(r=>r.text());const m=h.match(/supervisor\.js\?v=(\d+)/);
  if(m&&m[1]!=="14"){const k="fer-recarregou-sup-"+m[1];if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,"1");location.reload();}}}catch(e){}})();
let senha="",D=null;
const S={tab:"painel",apF:"pendente",ocF:"abertas",uq:"",uKit:"",uOpen:null,arquivos:{},fotosConf:{}};

/* ---------- central ---------- */
async function post(corpo){
  if(!CENTRAL.url)throw new Error("O painel ainda não está ligado à central (config.js).");
  const r=await fetch(CENTRAL.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(corpo)});
  return r.json();
}
async function chamar(acao,extra){
  const res=await post({painel:true,senha,acao,...(extra||{})});
  if(!res.ok&&(res.erro==="senha incorreta"||res.erro==="senha vencida")){sair(res.erro==="senha vencida"?"vencida":"");throw new Error(res.erro);}
  return res;
}
async function acao(acao,extra,okMsg){
  try{const r=await chamar(acao,extra);if(!r.ok){toast(r.erro||"Não foi possível salvar.");return null;}if(okMsg)toast(okMsg);await carregar();return r;}
  catch(e){toast(e.message||"Sem conexão com a central.");return null;}
}

/* ---------- entrar ---------- */
function limparSenha(){try{sessionStorage.removeItem("fer-sup-senha");sessionStorage.removeItem("sup-senha");}catch(e){}}
function telaLogin(qual){["f-login","f-primeira","f-vencida","f-recup"].forEach(id=>$(id).hidden=id!==qual);}
function msg(id,t,err){const m=$(id);m.textContent=t;m.className="msg"+(err?" err":"");}
async function entrar(){
  msg("msg-login","Entrando…");
  try{
    const r=await post({painel:true,senha,acao:"listar"});
    if(!r.ok){
      senha="";limparSenha();
      if(r.erro==="senha vencida"){msg("msg-login","A senha do painel venceu. Troque no Painel do Diário de Obra e entre de novo.",true);return;}
      msg("msg-login",r.erro==="senha incorreta"?"Senha incorreta. Use a mesma senha do Painel do Diário de Obra.":(r.erro||"Não consegui entrar."),true);return;
    }
    try{sessionStorage.setItem("fer-sup-senha",senha);sessionStorage.setItem("sup-senha",senha);}catch(e){}
    D=r;$("v-login").hidden=true;$("nav").hidden=false;$("main").hidden=false;$("b-sair").hidden=false;$("b-atualizar").hidden=false;msg("msg-login","");render();
  }catch(e){msg("msg-login",e.message||"Sem conexão com a central.",true);}
}
$("f-login").addEventListener("submit",e=>{e.preventDefault();senha=$("senha").value;if(!senha)return msg("msg-login","Digite a senha.",true);entrar();});
$("f-primeira").addEventListener("submit",async e=>{e.preventDefault();const a=$("p-nova").value,b=$("p-nova2").value;
  if(a.length<6)return msg("msg-primeira","A senha precisa ter pelo menos 6 caracteres.",true);if(a!==b)return msg("msg-primeira","As senhas não são iguais.",true);
  try{const r=await post({acao:"definirSenha",nova:a});if(!r.ok)return msg("msg-primeira",r.erro,true);senha=a;telaLogin("f-login");entrar();}catch(err){msg("msg-primeira",err.message,true);}});
$("f-vencida").addEventListener("submit",async e=>{e.preventDefault();const a=$("v-nova").value,b=$("v-nova2").value;
  if(a.length<6)return msg("msg-vencida","A senha precisa ter pelo menos 6 caracteres.",true);if(a!==b)return msg("msg-vencida","As senhas não são iguais.",true);
  try{const r=await post({painel:true,senha,acao:"senhaTrocar",nova:a});if(!r.ok)return msg("msg-vencida",r.erro==="senha incorreta"?"Entre de novo com a senha antiga.":r.erro,true);senha=a;telaLogin("f-login");entrar();}catch(err){msg("msg-vencida",err.message,true);}});
$("b-esqueci").onclick=()=>{location.href="../supervisor.html";};
const esqueciAntigo=async()=>{msg("msg-login","Enviando o código…");
  try{const r=await post({acao:"recuperarPedir"});if(!r.ok)return msg("msg-login",r.erro,true);telaLogin("f-recup");$("r-info").textContent=(r.jaEnviado?"Já enviamos um código há pouco para ":"Enviamos um código de 6 dígitos para ")+r.para+". Ele vale 15 minutos.";msg("msg-login","");}
  catch(e){msg("msg-login",e.message||"Sem conexão.",true);}};
$("f-recup").addEventListener("submit",async e=>{e.preventDefault();
  try{const r=await post({acao:"recuperarConfirmar",codigo:$("r-codigo").value,nova:$("r-nova").value});if(!r.ok)return msg("msg-recup",r.erro,true);
    senha=$("r-nova").value;telaLogin("f-login");entrar();}catch(err){msg("msg-recup",err.message,true);}});
$("b-voltar").onclick=()=>telaLogin("f-login");
function sair(qual){senha="";D=null;limparSenha();
  $("v-login").hidden=false;$("nav").hidden=true;$("main").hidden=true;$("b-sair").hidden=true;$("b-atualizar").hidden=true;$("senha").value="";telaLogin("f-login");if(qual==="vencida")msg("msg-login","A senha do painel venceu. Troque no Painel do Diário de Obra e entre de novo.",true);}
$("b-sair").onclick=()=>sair("");
async function carregar(){try{const r=await chamar("listar");if(r.ok){D=r;render();}}catch(e){toast(e.message||"Sem conexão.");}}
$("b-atualizar").onclick=async()=>{$("b-atualizar").textContent="Atualizando…";await carregar();$("b-atualizar").textContent="✓ Atualizado";setTimeout(()=>$("b-atualizar").textContent="Atualizar",2500);};
setInterval(()=>{if(D&&document.visibilityState==="visible"&&!document.activeElement.matches("input,textarea,select"))carregar();},5*60*1000);

/* ---------- auxiliares de dados ---------- */
const perm=()=>D.ferramentas.filter(t=>t.grupo==="permanente"&&t.ativa).sort((a,b)=>(a.item||999)-(b.item||999));
const toolById=id=>D.ferramentas.find(t=>t.id===id);
const kitById=id=>D.kits.find(k=>k.id===id);
const kitName=id=>(kitById(id)||{}).nome||"Kit removido";
const pecaBy=c=>D.pecas.find(p=>p.codigo===c);
const kitsAtivos=()=>D.kits.filter(k=>k.ativo);
const confsOrd=()=>D.conferencias.slice().sort((a,b)=>b.criado_em.localeCompare(a.criado_em));
const lastConf=kitId=>confsOrd().find(c=>c.kit===kitId);
// quantidade esperada: a que o app mandou na conferência; senão a do kit (lista nova) ou a fixa (lista antiga)
const qk=(t,kitId)=>t.qtdKits?(+t.qtdKits[kitId]||0):t.qtd;
const esperado=(t,it,kitId)=>it&&it.e!=null?+it.e:qk(t,kitId);
function confPend(c){const out=[];for(const t of perm()){const it=c.itens&&c.itens[t.id];if(!it)continue;const e=esperado(t,it,c.kit);if(it.q<e||it.s!=="ok")out.push({t,it,e});}return out;}
function unitCodes(c,toolId){if(!c.pecas)return"";const bad=Object.entries(c.pecas).filter(([k,v])=>v!=="ok"&&(pecaBy(k)||{}).ferramenta===toolId);if(!bad.length)return"";
  const L={falta:"faltando",dan:"danificada",man:"em manutenção"};return " — "+bad.map(([k,v])=>`<code class="k">${esc(k)}</code> ${L[v]||v}`).join(", ");}
function kitState(k){
  const c=lastConf(k.id),openOc=D.ocorrencias.filter(o=>o.kit===k.id&&o.status!=="resolvida").length;
  if(!c)return {c,openOc,label:"Sem conferência",cls:"c-mute",pend:[]};
  const pend=confPend(c);
  if(diasDesde(c.criado_em)>D.prazo)return {c,openOc,pend,label:"Conferência atrasada",cls:"c-bad"};
  if(pend.length)return {c,openOc,pend,label:`${pend.length} pendência${pend.length>1?"s":""}`,cls:"c-warn"};
  return {c,openOc,pend,label:"Kit completo",cls:"c-ok"};
}
const unitsOf=kitId=>D.pecas.filter(u=>u.kit===kitId&&u.situacao!=="baixada");

/* ---------- abas ---------- */
const TABS=[["painel","Painel"],["aprov","Aprovações"],["mov","Movimentação"],["ocs","Ocorrências"],["matriz","Matriz por kit"],["pecas","Códigos e etiquetas"],["cadastro","Cadastro"],["config","Configurações"]];
$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(!b)return;S.tab=b.dataset.tab;render();window.scrollTo(0,0);});
function render(){
  if(!D)return;
  const pendAp=D.conferencias.filter(c=>c.status==="pendente").length,openOc=D.ocorrencias.filter(o=>o.status!=="resolvida").length;
  $("tabs").innerHTML=TABS.map(([id,l])=>{const n=id==="aprov"?pendAp:id==="ocs"?openOc:0;return `<button role="tab" data-tab="${id}" aria-selected="${S.tab===id}">${l}${n?`<span class="count">${n}</span>`:""}</button>`;}).join("");
  const si=D.senhaInfo,aviso=si&&si.diasRestantes<=si.avisoDias?`<div class="banner">A senha do painel vence em ${si.diasRestantes} dia(s). Troque no Painel do Diário de Obra.</div>`:"";
  $("main").innerHTML=aviso+({painel:vPainel,aprov:vAprov,mov:vMov,ocs:vOcs,matriz:vMatriz,pecas:vPecas,cadastro:vCadastro,config:vConfig})[S.tab]();
  (after[S.tab]||(()=>{}))();
}
const after={};

/* ---------- painel ---------- */
function vPainel(){
  const st=kitsAtivos().map(k=>({k,...kitState(k)}));
  const pendAp=D.conferencias.filter(c=>c.status==="pendente").length,openOc=D.ocorrencias.filter(o=>o.status!=="resolvida").length;
  const faltas=st.reduce((s,x)=>s+(x.pend||[]).length,0),late=st.filter(x=>x.label==="Conferência atrasada"||x.label==="Sem conferência").length;
  const ult=[...D.conferencias.map(c=>({k:"c",x:c})),...D.ocorrencias.map(o=>({k:"o",x:o}))].sort((a,b)=>b.x.criado_em.localeCompare(a.x.criado_em)).slice(0,6);
  return `<div class="stack"><div><h2>Situação dos kits</h2><p class="lead">Com quem está cada kit, última conferência, pendências e ocorrências em aberto. Prazo entre conferências: ${D.prazo} dias.</p></div>
  <div id="quadroKits">${vQuadro()}</div>
  <div class="kpis"><div class="kpi"><span class="label">Kits</span><b>${st.length}</b></div>
  <div class="kpi ${pendAp?"alert":""}"><span class="label">Aguardando aprovação</span><b>${pendAp}</b></div>
  <div class="kpi ${openOc?"alert":""}"><span class="label">Ocorrências abertas</span><b>${openOc}</b></div>
  <div class="kpi ${faltas?"alert":""}"><span class="label">Itens com pendência</span><b>${faltas}</b></div>
  <div class="kpi ${late?"alert":""}"><span class="label">Kits fora do prazo</span><b>${late}</b></div></div>
  <div class="grid">${st.map(x=>`<div class="card stack" style="gap:10px"><div class="row"><b style="font-size:20px">${esc(x.k.nome)}</b><span class="spacer"></span><span class="chip ${x.cls}">${x.label}</span></div>
   <div class="mini"><b>Responsável:</b> ${esc(x.k.responsavel||"não definido")}${x.k.local?"<br><b>Local:</b> "+esc(x.k.local):""}</div>
   <div class="mini">${x.c?`Última conferência ${agoTxt(x.c.criado_em)} por ${esc(x.c.tecnico)} (${esc(x.c.tipo.toLowerCase())})`:"Nenhuma conferência registrada."}</div>
   ${(x.pend||[]).length?`<ul class="diffs">${x.pend.slice(0,6).map(({t,it,e})=>`<li>${esc(t.desc)}: ${it.q}/${e} · ${CONDS[it.s]||it.s}</li>`).join("")}${x.pend.length>6?`<li>e mais ${x.pend.length-6}</li>`:""}</ul>`:""}
   ${x.openOc?`<div><span class="chip c-bad">${x.openOc} ocorrência(s) aberta(s)</span></div>`:""}</div>`).join("")}</div>
  <div><h3 style="margin-bottom:10px">Últimos registros</h3>${ult.length?`<div class="list">${ult.map(({k,x})=>k==="c"?recConf(x,false):recOc(x,false)).join("")}</div>`:`<div class="empty">Ainda não há conferências nem ocorrências. Elas aparecem aqui assim que os técnicos começarem a usar o app.</div>`}</div></div>`;
}

/* ---------- aprovações ---------- */
function listaLonga(li){if(li.length<=8)return `<ul class="diffs">${li.join("")}</ul>`;return `<ul class="diffs">${li.slice(0,6).join("")}</ul><details><summary>Ver mais ${li.length-6}</summary><ul class="diffs">${li.slice(6).join("")}</ul></details>`;}
function recConf(c,sup){
  const [st,cls]=ST_CONF[c.status]||ST_CONF.pendente,pend=confPend(c);
  return `<div class="rec" data-conf="${esc(c.uid)}"><div class="row"><h3>${esc(c.tipo)} · ${esc(c.kit_nome)}</h3><span class="spacer"></span><span class="chip ${cls}">${st}</span></div>
  <div class="meta">${esc(c.tecnico)}${c.local?" · "+esc(c.local):""} · ${fmtDate(c.criado_em)} · ${c.lidas} de ${c.esperadas} etiquetas lidas</div>
  ${pend.length?`<div><span class="chip c-warn">${pend.length} pendência${pend.length>1?"s":""}</span>${listaLonga(pend.map(({t,it,e})=>`<li>${esc(t.desc)}: ${it.q}/${e} · ${CONDS[it.s]||it.s}${unitCodes(c,t.id)}</li>`))}</div>`:`<div><span class="chip c-ok">Kit completo</span></div>`}
  ${c.alheias&&c.alheias.length?`<div class="mini"><span class="chip c-warn">Peças de outro kit</span> ${c.alheias.map(x=>{const u=pecaBy(x);return `${esc(x)} (${esc((toolById(u&&u.ferramenta)||{}).desc||"")}, ${esc(kitName(u&&u.kit))})`;}).join("; ")}</div>`:""}
  ${c.obs?`<div class="mini"><b>Obs.:</b> ${esc(c.obs)}</div>`:""}
  ${sup&&c.fotos&&c.fotos.length?(S.fotosConf[c.uid]?`<div class="stack" style="gap:6px"><b class="mini">📷 Fotos da conferência ao lado da foto de cadastro</b><div class="fotos-conf">${c.fotos.map(f=>{const t=toolById(f.ferramenta),cad=fotoCadastroDe(f.ferramenta,f.codigo);
      return `<div class="fotopar"><div class="mini"><b>${esc(f.codigo||"")}</b> ${esc(t?t.desc:"")} ${f.motivo==="danificada"?`<span class="chip c-bad">Danificada</span>`:f.motivo==="digitado"?`<span class="chip c-warn">Código digitado</span>`:`<span class="chip c-info">Exige foto</span>`}</div>
      <div class="lado"><figure><div class="ph">${arqImg(f.arquivo,"Foto da conferência")}</div>Na conferência</figure><figure><div class="ph">${cad?arqImg(cad,"Foto de cadastro"):`<span>Sem foto de cadastro</span>`}</div>Cadastro</figure></div></div>`;}).join("")}</div></div>`
    :`<div><button type="button" class="btn small" data-vfotos="${esc(c.uid)}">📷 Ver ${c.fotos.length} foto${c.fotos.length>1?"s":""} da conferência</button></div>`):""}
  ${c.comentario?`<div class="mini"><b>Supervisor:</b> ${esc(c.comentario)} (${fmtDate(c.revisado_em)})</div>`:""}
  ${sup?`<div>${c.assinatura?(S.arquivos[c.assinatura]?`<img class="sigimg" alt="Assinatura de ${esc(c.tecnico)}" src="${S.arquivos[c.assinatura]}">`:`<button type="button" class="linkbtn" data-arq="${esc(c.assinatura)}">Ver assinatura</button>`):`<span class="mini">Sem assinatura</span>`}</div>
   <div class="row"><input placeholder="Comentário (opcional)" data-com style="flex:1;min-width:180px">${c.status!=="aprovada"?`<button type="button" class="btn ok small" data-ap="aprovada">Aprovar</button>`:""}${c.status!=="devolvida"?`<button type="button" class="btn bad small" data-ap="devolvida">Devolver ao técnico</button>`:""}</div>`:""}
  </div>`;
}
function vAprov(){
  const f=S.apF,list=confsOrd().filter(c=>f==="todas"||c.status===f).slice(0,100);
  return `<div class="stack"><div><h2>Aprovação de conferências</h2><p class="lead">Confira as pendências e aprove, ou devolva com um comentário. O técnico vê a resposta no app.</p></div>
  <div class="seg" id="apSeg">${[["pendente","Aguardando"],["aprovada","Aprovadas"],["devolvida","Devolvidas"],["todas","Todas"]].map(([k,l])=>`<button type="button" data-f="${k}" aria-pressed="${f===k}">${l}</button>`).join("")}</div>
  ${list.length?`<div class="list" id="apList">${list.map(c=>recConf(c,true)).join("")}</div>`:`<div class="empty">${f==="pendente"?"Nenhuma conferência aguardando aprovação.":"Nada nesta lista."}</div>`}</div>`;
}
/* ---------- movimentação: retiradas, devoluções e conferências periódicas ---------- */
const TIPOS_MOV={"Retirada do kit":["Retirada","t-ent"],"Devolução do kit":["Devolvido","t-dev"],"Conferência periódica":["Conferência periódica","t-per"]};
const dataDia=iso=>{const d=new Date(iso),h=new Date();h.setHours(0,0,0,0);const n=Math.round((h-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/864e5);
  return n===0?"Hoje":n===1?"Ontem":d.toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"});};
const horaDe=iso=>new Date(iso).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
function movFiltradas(semTipo){const m=S.mv;
  return confsOrd().filter(c=>TIPOS_MOV[c.tipo]&&(!m.per||diasDesde(c.criado_em)<m.per)&&(!m.kit||c.kit===m.kit)&&(!m.tec||c.tecnico===m.tec)&&(semTipo||!m.tipo||c.tipo===m.tipo));}
// retirada anterior do mesmo kit, para comparar com a devolução
const retiradaAntes=c=>confsOrd().find(x=>x.kit===c.kit&&x.tipo==="Retirada do kit"&&x.criado_em<c.criado_em);
function itensConf(c){return Object.entries(c.itens||{}).map(([id,it])=>{const t=toolById(id)||{id,desc:"(ferramenta removida)",item:999};return {t,it,e:esperado(t,it,c.kit)};})
  .sort((a,b)=>(a.t.item||999)-(b.t.item||999)||a.t.desc.localeCompare(b.t.desc,"pt"));}
function vMov(){
  if(!S.mv)S.mv={per:30,kit:"",tec:"",tipo:"",ab:{}};const m=S.mv;
  const base=movFiltradas(true),lista=movFiltradas(false).slice(0,200),n=t=>base.filter(c=>c.tipo===t).length;
  const tecs=[...new Set(D.conferencias.map(c=>c.tecnico))].sort((a,b)=>a.localeCompare(b,"pt"));
  const kitsF=[...new Map(D.conferencias.map(c=>[c.kit,kitById(c.kit)?kitName(c.kit):c.kit_nome])).entries()];
  const devFalta=base.filter(c=>c.tipo==="Devolução do kit"&&confPend(c).length).length;
  const agora=kitsAtivos().map(k=>{const cs=confsOrd().filter(c=>c.kit===k.id);return {k,u:cs.find(c=>c.tipo==="Retirada do kit"||c.tipo==="Devolução do kit"),per:cs.find(c=>c.tipo==="Conferência periódica")};});
  const comTec=agora.filter(a=>a.u&&a.u.tipo==="Retirada do kit").length;
  let html="",ult="";
  for(const c of lista){const d=dataDia(c.criado_em);if(d!==ult){html+=`<div class="mv-dia">${esc(d)}</div>`;ult=d;}
    const [tl,tc]=TIPOS_MOV[c.tipo],[sl,sc]=ST_CONF[c.status]||ST_CONF.pendente,pend=confPend(c).length,ab=m.ab[c.uid];
    html+=`<div class="rec" data-mv="${esc(c.uid)}"><div class="mv-lin"><span class="mv-hora">${horaDe(c.criado_em)}</span>
      <div class="row" style="gap:8px"><span class="chip ${tc}">${tl}</span><b>${esc(kitById(c.kit)?kitName(c.kit):c.kit_nome)}</b><span>· ${esc(c.tecnico)}</span></div>
      <button type="button" class="btn small" data-mvab>${ab?"Fechar":"Ver o que foi"}</button>
      <div class="mv-l2">${c.local?esc(c.local)+" · ":""}${c.lidas} de ${c.esperadas} etiquetas lidas · ${pend?`<b style="color:var(--bad)">${pend} pendência${pend>1?"s":""}</b>`:"completo"} · ${(c.fotos||[]).length} foto(s) · ${c.assinatura?"assinado":"sem assinatura"} · <span class="chip ${sc}" style="font-size:11px">${sl}</span></div></div>
      ${ab?movDetalhe(c):""}</div>`;}
  return `<div class="stack"><div class="row" style="align-items:flex-end"><div style="flex:1;min-width:240px"><h2>Movimentação dos kits</h2><p class="lead" style="margin:0">Tudo o que foi <b>retirado</b>, <b>devolvido</b> e <b>conferido</b> no período, e com quem está cada kit agora.</p></div><button type="button" class="btn" id="mvFicha">👤 Ficha do técnico</button><button type="button" class="btn" id="mvXls">Baixar Excel da movimentação</button></div>
  <div class="card stack" style="gap:10px"><div class="mv-filtros">
    <label class="field">Período<select id="mvPer">${[[7,"Últimos 7 dias"],[30,"Últimos 30 dias"],[90,"Últimos 90 dias"],[0,"Tudo"]].map(([v,l])=>`<option value="${v}" ${m.per===v?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="field">Kit<select id="mvKit"><option value="">Todos os kits</option>${kitsF.map(([id,nm])=>`<option value="${esc(id)}" ${m.kit===id?"selected":""}>${esc(nm)}</option>`).join("")}</select></label>
    <label class="field">Técnico<select id="mvTec"><option value="">Todos os técnicos</option>${tecs.map(t=>`<option ${m.tec===t?"selected":""}>${esc(t)}</option>`).join("")}</select></label></div>
   <div class="mv-tipos" id="mvTipos">${[["","Todos",base.length],...Object.entries(TIPOS_MOV).map(([t,[l]])=>[t,l,n(t)])].map(([t,l,q])=>`<button type="button" data-tp="${esc(t)}" aria-pressed="${m.tipo===t}">${esc(l)} <span class="q">${q}</span></button>`).join("")}</div></div>
  <div class="kpis"><div class="kpi"><span class="mini">RETIRADAS</span><b>${n("Retirada do kit")}</b></div><div class="kpi"><span class="mini">DEVOLVIDOS</span><b>${n("Devolução do kit")}</b></div><div class="kpi"><span class="mini">CONFERÊNCIAS PERIÓDICAS</span><b>${n("Conferência periódica")}</b></div><div class="kpi"><span class="mini">KITS COM TÉCNICO AGORA</span><b>${comTec} de ${agora.length}</b></div><div class="kpi ${devFalta?"alert":""}"><span class="mini">DEVOLUÇÕES COM FALTA</span><b>${devFalta}</b></div></div>
  <h3 style="margin:4px 0 0">Onde está cada kit agora</h3>
  <div class="grid">${agora.map(({k,u,per})=>{const com=u&&u.tipo==="Retirada do kit",p=u?confPend(u).length:0;
    return `<div class="card stack" style="gap:6px"><div class="row"><b>${esc(k.nome)}</b><span class="spacer"></span>${u?(com?`<span class="chip t-ent">Com técnico</span>`:`<span class="chip t-dev">Devolvido</span>`):`<span class="chip c-mute">Sem registro</span>`}</div>
     <div style="font-size:15px;font-weight:700">${u?(com?`Com ${esc(u.tecnico)}`:"No almoxarifado"):"Sem retirada ou devolução registrada"}</div>
     ${u?`<div class="mini">${com?`Retirado em ${fmtDia(u.criado_em)} (${agoTxt(u.criado_em)})${u.local?" · "+esc(u.local):""}`:`Devolvido em ${fmtDia(u.criado_em)} por ${esc(u.tecnico)} · ${p?`<b style="color:var(--bad)">voltou com ${p} pendência${p>1?"s":""}</b>`:"voltou completo"}`}</div>`:""}
     <div class="mini">Última conferência periódica: ${per?fmtDia(per.criado_em):"nenhuma"}</div></div>`;}).join("")||`<div class="empty">Nenhum kit ativo.</div>`}</div>
  <h3 style="margin:8px 0 0">Movimentações</h3>
  <div id="mvLista" class="stack" style="gap:8px">${html||`<div class="empty">Nenhuma movimentação com esses filtros.</div>`}</div></div>`;
}
function movDetalhe(c){
  const its=itensConf(c),ret=c.tipo==="Devolução do kit"?retiradaAntes(c):null;
  const verbo={"Retirada do kit":"Retirado","Devolução do kit":"Devolvido","Conferência periódica":"Conferido"}[c.tipo];
  const estado=it=>it.s==="ok"?"Conforme":`<span class="chip ${it.s==="dan"?"c-warn":it.s==="man"?"c-mute":"c-bad"}">${CONDS[it.s]||it.s}</span>`;
  const pecasDe=id=>Object.entries(c.pecas||{}).filter(([k])=>(pecaBy(k)||{}).ferramenta===id);
  const cods=id=>{const ps=pecasDe(id);if(!ps.length)return "";const L={ok:"",falta:" faltando",dan:" danificada",man:" em manutenção"};
    return `<div class="mini">${ps.map(([k,v])=>`<code class="k"${v!=="ok"?' style="color:var(--bad)"':""}>${esc(k)}</code>${L[v]||""}`).join(" ")}</div>`;};
  let tab;
  if(ret){const ri=ret.itens||{};
    tab=`<b>Comparação com a retirada de ${fmtDate(ret.criado_em)} (${esc(ret.tecnico)})</b>
    <div class="tablebox"><table><thead><tr><th>Ferramenta</th><th class="num">Saiu</th><th class="num">Voltou</th><th class="num">Diferença</th><th>Estado na volta</th></tr></thead><tbody>
    ${its.map(({t,it})=>{const s=ri[t.id]?ri[t.id].q:null,dif=s==null?null:it.q-s;
      return `<tr><td>${esc(t.desc)}${cods(t.id)}</td><td class="num">${s==null?"—":s}</td><td class="num">${it.q}</td><td class="num" style="font-weight:800;color:${dif<0?"var(--bad)":"var(--ok)"}">${dif==null?"—":dif<0?dif:dif>0?"+"+dif:"ok"}</td><td>${estado(it)}</td></tr>`;}).join("")}</tbody></table></div>`;}
  else tab=`<b>${c.tipo==="Devolução do kit"?"Devolvido (não há retirada anterior registrada para comparar)":verbo+": item por item"}</b>
    <div class="tablebox"><table><thead><tr><th>Ferramenta</th><th class="num">Esperado</th><th class="num">${verbo}</th><th>Estado</th></tr></thead><tbody>
    ${its.map(({t,it,e})=>`<tr><td>${esc(t.desc)}${cods(t.id)}</td><td class="num">${e}</td><td class="num">${it.q}</td><td>${estado(it)}</td></tr>`).join("")}</tbody></table></div>`;
  return `<div class="mv-det">
   <div class="row" style="gap:6px"><span class="chip c-mute">Técnico: ${esc(c.tecnico)}</span>${c.local?`<span class="chip c-mute">Obra: ${esc(c.local)}</span>`:""}<span class="chip c-mute">${fmtDate(c.criado_em)}</span>${c.alheias&&c.alheias.length?`<span class="chip c-warn">${c.alheias.length} peça(s) de outro kit</span>`:""}</div>
   ${tab}
   ${c.obs?`<div class="mini"><b>Obs. do técnico:</b> ${esc(c.obs)}</div>`:""}${c.comentario?`<div class="mini"><b>Supervisor:</b> ${esc(c.comentario)}</div>`:""}
   <div class="row"><span class="mini">Fotos, assinatura e aprovação ficam na aprovação.</span><span class="spacer"></span><button type="button" class="btn small" data-mvaprov>Abrir na aprovação</button></div></div>`;
}
after.mov=()=>{const m=S.mv;
  $("mvPer").onchange=e=>{m.per=+e.target.value;render();};$("mvKit").onchange=e=>{m.kit=e.target.value;render();};$("mvTec").onchange=e=>{m.tec=e.target.value;render();};
  $("mvTipos").onclick=e=>{const b=e.target.closest("[data-tp]");if(!b)return;m.tipo=b.dataset.tp;render();};
  $("mvLista").onclick=e=>{const card=e.target.closest("[data-mv]");if(!card)return;const uid=card.dataset.mv;
    if(e.target.closest("[data-mvab]")){m.ab[uid]=!m.ab[uid];render();return;}
    if(e.target.closest("[data-mvaprov]")){S.apF="todas";S.tab="aprov";S.fotosConf[uid]=true;render();const el=document.querySelector(`#apList [data-conf="${CSS.escape(uid)}"]`);if(el){el.scrollIntoView({behavior:"smooth",block:"start"});el.style.boxShadow="0 0 0 3px var(--teal)";}}};
  $("mvFicha").onclick=()=>{const l=m.tec?((D.conferencias.find(c=>c.tecnico===m.tec)||{}).login||(D.tecnicos.find(t=>t.nome===m.tec)||{}).login):"";formFicha(l);};
  $("mvXls").onclick=async()=>{try{await carregarLib("../lib/xlsx.full.min.js","XLSX");const lista=movFiltradas(false);if(!lista.length)return toast("Nada para baixar com esses filtros.");
    const resumo=lista.map(c=>({"Data":fmtDate(c.criado_em),"Tipo":TIPOS_MOV[c.tipo][0],"Kit":kitById(c.kit)?kitName(c.kit):c.kit_nome,"Técnico":c.tecnico,"Obra / local":c.local,"Etiquetas lidas":c.lidas,"Etiquetas esperadas":c.esperadas,
      "Pendências":confPend(c).map(({t,it,e})=>`${t.desc} ${it.q}/${e} ${CONDS[it.s]||it.s}`).join("; "),"Fotos":(c.fotos||[]).length,"Situação":(ST_CONF[c.status]||[c.status])[0],"Observações":c.obs}));
    const itens=[];for(const c of lista)for(const {t,it,e} of itensConf(c))itens.push({"Data":fmtDate(c.criado_em),"Tipo":TIPOS_MOV[c.tipo][0],"Kit":kitById(c.kit)?kitName(c.kit):c.kit_nome,"Técnico":c.tecnico,"Ferramenta":t.desc,"Esperado":e,"Quantidade":it.q,"Estado":CONDS[it.s]||it.s,
      "Peças":Object.entries(c.pecas||{}).filter(([k])=>(pecaBy(k)||{}).ferramenta===t.id).map(([k,v])=>k+(v==="ok"?"":" ("+(CONDS[v==="falta"?"falta":v]||v)+")")).join(", ")});
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(resumo),"Movimentações");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(itens),"Item por item");
    baixar(new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})]),`movimentacao-kits-${hoje()}.xlsx`);}catch(e){toast(e.message);}};
};

/* ---------- fotos (cadastro e conferência) ---------- */
function encolher(file,lado,qual){return new Promise((ok,no)=>{const img=new Image();img.onload=()=>{const s=Math.min(1,(lado||1280)/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);ok(c.toDataURL("image/jpeg",qual||.8));};img.onerror=no;img.src=URL.createObjectURL(file);});}
const carregando={};
async function baixarArq(id){if(!id||S.arquivos[id]||carregando[id])return;carregando[id]=1;
  try{const r=await chamar("arquivo",{id});if(r.ok)S.arquivos[id]=`data:${r.tipo};base64,${r.b64}`;else S.arquivos[id]="x";}catch(e){S.arquivos[id]="x";}finally{delete carregando[id];}}
// mostra a imagem se já foi baixada; senão um espaço que baixa ao abrir
function arqImg(id,alt){if(!id)return `<span>Sem foto</span>`;const a=S.arquivos[id];if(a==="x")return `<span>Foto não encontrada</span>`;
  return a?`<img src="${a}" alt="${esc(alt||"")}" data-zoom="${esc(id)}">`:`<span data-carregar="${esc(id)}">Carregando…</span>`;}
async function carregarPendentes(){const ids=[...document.querySelectorAll("[data-carregar]")].map(e=>e.dataset.carregar);if(!ids.length)return;
  for(const id of [...new Set(ids)])await baixarArq(id);render();}
const fotoCadastroDe=(toolId,codigo)=>{const u=codigo&&pecaBy(codigo),t=toolById(toolId);return (u&&u.foto)||(t&&t.foto)||"";};
document.addEventListener("click",e=>{const z=e.target.closest("[data-zoom]");if(!z||z.closest("#modal"))return;
  abrirModal(`<div class="row"><b>Foto</b><span class="spacer"></span><button type="button" class="btn small" data-fechar>Fechar</button></div><img src="${S.arquivos[z.dataset.zoom]}" alt="" style="width:100%;border-radius:10px">`);});
// janela para trocar a foto de cadastro de uma ferramenta (tipo "ferramenta") ou peça (tipo "peca")
// área de cadastro do nº de patrimônio de todas as peças de uma ferramenta
function formPatrimonio(toolId){
  const t=toolById(toolId),ps=D.pecas.filter(p=>p.ferramenta===toolId&&p.situacao!=="baixada").sort((a,b)=>(kitName(a.kit)+a.codigo).localeCompare(kitName(b.kit)+b.codigo));
  abrirModal(`<h3>Nº de patrimônio · ${esc(t?t.desc:"")}</h3>
   <p class="mini" style="margin:0">Digite o número de patrimônio de cada peça (a etiqueta de patrimônio da empresa). Deixe em branco se a peça não tiver. O mesmo número não pode estar em duas peças.</p>
   <div class="tablebox" style="max-height:55vh;overflow:auto"><table><thead><tr><th>Código</th><th>Kit</th><th>Situação</th><th>Nº de patrimônio</th></tr></thead><tbody>
   ${ps.map(p=>{const [sl,sc]=SIT[p.situacao]||SIT.ativa;return `<tr><td><code class="k">${p.codigo}</code></td><td>${esc(kitName(p.kit))}</td><td><span class="chip ${sc}">${sl}</span></td><td><input data-patc="${p.codigo}" value="${esc(p.patrimonio||"")}" placeholder="—" autocomplete="off" style="min-width:140px"></td></tr>`;}).join("")}
   </tbody></table></div>
   <div class="msg" id="patMsg" role="status"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span><button type="button" class="btn primary" id="patSalvar">Salvar patrimônios</button></div>`);
  const ins=[...document.querySelectorAll("#modal [data-patc]")];if(ins[0])ins[0].focus();
  ins.forEach((i,n)=>i.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();(ins[n+1]||$("patSalvar")).focus();}}));
  $("patSalvar").onclick=async()=>{
    const lista=ins.map(i=>({codigo:i.dataset.patc,patrimonio:i.value.trim()}));
    const np=x=>x.toUpperCase().replace(/[\s.\-\/]/g,"");const vistos={};
    for(const x of lista){const n=np(x.patrimonio);if(!n)continue;if(vistos[n]){$("patMsg").textContent=`O patrimônio ${x.patrimonio} está repetido (${vistos[n]} e ${x.codigo}).`;$("patMsg").className="msg err";return;}vistos[n]=x.codigo;}
    const b=$("patSalvar");b.disabled=true;b.textContent="Salvando…";
    const r=await chamar("patrimoniosSalvar",{lista}).catch(err=>({ok:false,erro:err.message}));
    if(!r.ok){$("patMsg").textContent=r.erro||"Não consegui salvar.";$("patMsg").className="msg err";b.disabled=false;b.textContent="Salvar patrimônios";return;}
    fecharModal();toast(r.alteradas?`${r.alteradas} patrimônio${r.alteradas>1?"s":""} salvo${r.alteradas>1?"s":""}.`:"Nada mudou.");await carregar();};
}
/* ---------- situação por foto ---------- */
// fotos de uma peça (conferências e registros de situação), da mais nova para a mais antiga
function fotosDaPeca(code){
  const out=[];
  for(const c of D.conferencias)for(const f of (c.fotos||[]))if(f.codigo===code&&f.arquivo)out.push({arquivo:f.arquivo,em:c.criado_em,origem:`${f.motivo==="danificada"?"Danificada · ":f.motivo==="digitado"?"Código digitado · ":""}${esc(c.tipo)} do ${esc(c.kit_nome)} por ${esc(c.tecnico)}`});
  for(const x of (D.situacoes||[]))if(x.codigo===code&&x.foto)out.push({arquivo:x.foto,em:x.em,origem:`Supervisor · ${(SIT[x.situacao]||SIT.ativa)[0]}${x.obs?" · "+esc(x.obs):""}`});
  return out.sort((a,b)=>b.em.localeCompare(a.em));
}
// ferramenta sem etiqueta: fotos tiradas na conferência sem código de peça
function fotosDaFerramentaSemPeca(toolId){
  const out=[];for(const c of D.conferencias)for(const f of (c.fotos||[]))if(f.ferramenta===toolId&&!f.codigo&&f.arquivo)out.push({arquivo:f.arquivo,em:c.criado_em,origem:`${esc(c.tipo)} do ${esc(c.kit_nome)} por ${esc(c.tecnico)}`});
  return out.sort((a,b)=>b.em.localeCompare(a.em));
}
const dataCurta=s=>{try{return new Date(s).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit",year:"2-digit"});}catch(e){return "";}};
// janela "situação por foto" de uma ferramenta: cada peça com a situação, a foto de cadastro e a última foto
function formSituacaoTool(toolId){
  const t=toolById(toolId);if(!t)return;
  const ps=D.pecas.filter(p=>p.ferramenta===toolId).sort((a,b)=>(kitName(a.kit)+a.codigo).localeCompare(kitName(b.kit)+b.codigo));
  const ids=[];const img=id=>{if(id)ids.push(id);return arqImg(id,"");};
  const linhas=ps.map(p=>{const [sl,sc]=SIT[p.situacao]||SIT.ativa,u=fotosDaPeca(p.codigo)[0],cad=p.foto||t.foto||"";
    return `<div class="fotopar" style="width:100%"><div class="row"><code class="k">${p.codigo}</code><span class="mini">${esc(kitName(p.kit))}${p.patrimonio?" · Pat. "+esc(p.patrimonio):""}</span><span class="spacer"></span><span class="chip ${sc}">${sl}</span></div>
     <div class="lado"><figure><div class="ph">${cad?img(cad):`<span>Sem foto de cadastro</span>`}</div>Cadastro</figure><figure><div class="ph">${u?img(u.arquivo):`<span>Nenhuma foto ainda</span>`}</div>${u?`Última foto · ${dataCurta(u.em)}<br>${u.origem}`:"Última foto"}</figure></div>
     <div class="row"><span class="spacer"></span><button type="button" class="btn small" data-regsit="${p.codigo}">Registrar situação com foto</button></div></div>`;}).join("");
  const semPeca=!ps.length?fotosDaFerramentaSemPeca(toolId)[0]:null;
  abrirModal(`<h3>Situação por foto · ${esc(t.desc)}</h3>
   <p class="mini" style="margin:0">Foto de cadastro ao lado da última foto de cada peça (tirada na conferência ou registrada pelo supervisor).</p>
   <div class="stack" style="max-height:62vh;overflow:auto;gap:8px">${linhas||(semPeca?`<div class="fotopar" style="width:100%"><div class="lado"><figure><div class="ph">${t.foto?img(t.foto):`<span>Sem foto de cadastro</span>`}</div>Cadastro</figure><figure><div class="ph">${img(semPeca.arquivo)}</div>Última foto · ${dataCurta(semPeca.em)}<br>${semPeca.origem}</figure></div></div>`:`<p class="mini">Esta ferramenta não tem peças com código nem fotos de conferência.</p>`)}</div>
   <div class="row"><span class="spacer"></span><button type="button" class="btn" data-fechar>Fechar</button></div>`);
  document.querySelectorAll("#modal [data-regsit]").forEach(b=>b.onclick=()=>{fecharModal();S.uOpen=b.dataset.regsit;S.tab="pecas";render();window.scrollTo({top:0,behavior:"smooth"});});
  const falta=[...new Set(ids)].filter(id=>!S.arquivos[id]);
  if(falta.length)(async()=>{for(const id of falta)await baixarArq(id);if(!$("modal").hidden&&document.querySelector("#modal [data-regsit],#modal .fotopar"))formSituacaoTool(toolId);})();
}
/* ---------- câmera do celular no painel: leitor de QR / código de barras ---------- */
function carregarJsQR(){return window.jsQR?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement("script");s.src="lib/jsQR.js";s.onload=ok;s.onerror=no;document.head.appendChild(s);});}
const FORMATOS_BARRA=["qr_code","code_128","code_39","code_93","ean_13","ean_8","itf","codabar","upc_a","upc_e","data_matrix"];
const temLeitorBarras=()=>"BarcodeDetector" in window;
// abre a câmera traseira e devolve o primeiro código lido (QR da etiqueta ou código de barras do patrimônio); null se fechar
function lerCodigo(titulo,tipo){
  return new Promise(async fim=>{
    const ov=document.createElement("div");ov.className="scanner";
    ov.innerHTML=`<video playsinline muted></video><div class="mira"${tipo==="barras"?' style="aspect-ratio:2/1;width:min(80vw,380px)"':""}></div>
      <div class="topo"><b style="flex:1">${esc(titulo)}</b></div>
      <div class="base"><div class="ultimo" role="status">${tipo==="barras"?"Aponte para o código de barras ou QR da plaqueta de patrimônio.":"Aponte para a etiqueta QR da peça."}</div>
      <div class="row"><button type="button" class="btn" data-dig>Digitar</button><span class="spacer"></span><button type="button" class="btn primary" data-fim>Fechar</button></div></div>`;
    document.body.appendChild(ov);
    const v=ov.querySelector("video"),st=ov.querySelector(".ultimo");let stream=null,vivo=true;
    const sair=val=>{vivo=false;try{stream&&stream.getTracks().forEach(t=>t.stop());}catch(e){}ov.remove();fim(val);};
    ov.querySelector("[data-fim]").onclick=()=>sair(null);
    ov.querySelector("[data-dig]").onclick=()=>{const x=prompt(tipo==="barras"?"Nº de patrimônio:":"Código da peça (ex.: FER-0012):");sair(x&&x.trim()?x.trim():null);};
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){st.textContent="Este aparelho não liberou a câmera aqui. Toque em Digitar.";return;}
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});v.srcObject=stream;await v.play();}
    catch(e){st.textContent="Não consegui abrir a câmera. Libere a câmera para este site no navegador ou toque em Digitar.";return;}
    let det=null;if(temLeitorBarras()){try{det=new BarcodeDetector({formats:tipo==="barras"?FORMATOS_BARRA:["qr_code"]});}catch(e){try{det=new BarcodeDetector();}catch(e2){det=null;}}}
    if(!det){try{await carregarJsQR();}catch(e){}if(tipo==="barras")st.textContent="Este navegador lê só QR Code. Para código de barras, use o Chrome no Android ou toque em Digitar.";}
    const c=document.createElement("canvas"),g=c.getContext("2d",{willReadFrequently:true});
    const passo=async()=>{if(!vivo)return;
      try{if(v.readyState>=2){let txt="";
        if(det){const r=await det.detect(v);if(r&&r[0])txt=r[0].rawValue;}
        else if(window.jsQR){const w=Math.min(v.videoWidth,720),h=Math.round(v.videoHeight*w/v.videoWidth);c.width=w;c.height=h;g.drawImage(v,0,0,w,h);const q=window.jsQR(g.getImageData(0,0,w,h).data,w,h,{inversionAttempts:"dontInvert"});if(q)txt=q.data;}
        if(txt){ov.querySelector(".mira").classList.add("hit");if(navigator.vibrate)navigator.vibrate(60);setTimeout(()=>sair(txt.trim()),150);return;}}}catch(e){}
      setTimeout(passo,180);};
    passo();
  });
}

/* ---------- cadastro pelo celular: ler a peça, patrimônio e foto, uma peça depois da outra ---------- */
function cadastroCelular(codigo){
  const u=codigo&&pecaBy(codigo),t=u&&toolById(u.ferramenta);
  if(!u){abrirModal(`<h3>📱 Cadastro pelo celular</h3>
    <p class="mini" style="margin:0">Leia a etiqueta QR da peça com a câmera. Em seguida cadastre o nº de patrimônio e a foto de cadastro, e passe para a próxima.</p>
    ${codigo?`<div class="banner">${esc(codigo)} não está cadastrada.</div>`:""}
    <button type="button" class="btn primary big" id="ccLer">📷 Ler etiqueta da peça</button>
    <div class="scanbar"><input id="ccCod" placeholder="ou digite o código (ex.: FER-0012)" autocapitalize="characters" autocomplete="off"><button type="button" class="btn" id="ccIr">Abrir</button></div>
    <div class="row"><span class="mini">${D.pecas.filter(p=>p.patrimonio).length} de ${D.pecas.filter(p=>p.situacao!=="baixada").length} peças com patrimônio</span><span class="spacer"></span><button type="button" class="btn" data-fechar>Fechar</button></div>`);
    $("ccLer").onclick=async()=>{const x=await lerCodigo("Leia a etiqueta da peça","qr");if(x)cadastroCelular(normCode(x));};
    $("ccIr").onclick=()=>{const x=$("ccCod").value.trim();if(x)cadastroCelular(normCode(x));};
    return;}
  const cad=u.foto||(t&&t.foto)||"";const [sl,sc]=SIT[u.situacao]||SIT.ativa;
  abrirModal(`<h3>📱 ${u.codigo} · ${esc(t?t.desc:"")}</h3>
   <div class="row"><span class="mini">${esc(kitName(u.kit))}</span><span class="spacer"></span><span class="chip ${sc}">${sl}</span></div>
   <div class="fotopar" style="width:100%"><div class="ph" style="aspect-ratio:4/3">${cad?arqImg(cad,"Foto de cadastro"):`<span>Sem foto de cadastro</span>`}</div><span class="mini">${u.foto?"Foto desta peça":cad?"Foto da ferramenta (modelo)":"Ainda sem foto"}</span></div>
   <input type="file" accept="image/*" capture="environment" id="ccFoto" hidden>
   <button type="button" class="btn big" id="ccTirar">📷 ${u.foto?"Trocar a foto desta peça":"Tirar foto desta peça"}</button>
   <label class="field">Nº de patrimônio<div class="scanbar" style="margin:0"><input id="ccPat" value="${esc(u.patrimonio||"")}" placeholder="Digite ou leia a plaqueta" autocomplete="off" inputmode="text"><button type="button" class="btn" id="ccLerPat" title="Ler código de barras ou QR da plaqueta">📷 Ler</button></div></label>
   <div class="msg" id="ccMsg" role="status"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Fechar</button><span class="spacer"></span><button type="button" class="btn primary" id="ccProx">Salvar e ler a próxima</button></div>`);
  if(cad&&!S.arquivos[cad])baixarArq(cad).then(()=>{if(!$("modal").hidden&&$("ccProx"))cadastroCelular(u.codigo);});
  const msg=(t,err)=>{$("ccMsg").textContent=t;$("ccMsg").className="msg"+(err?" err":"");};
  $("ccTirar").onclick=()=>$("ccFoto").click();
  $("ccFoto").onchange=async e=>{const f=e.target.files[0];if(!f)return;msg("Enviando a foto…");$("ccTirar").disabled=true;
    try{const img=await encolher(f,1280,.8);const r=await chamar("fotoCadastro",{tipo:"peca",id:u.codigo,foto:img.split(",")[1]});if(!r.ok)throw new Error(r.erro);
      if(r.foto)S.arquivos[r.foto]=img;u.foto=r.foto;msg("Foto salva.");const pat=$("ccPat").value;cadastroCelular(u.codigo);$("ccPat").value=pat;msg("Foto salva.");}
    catch(err){msg("Não consegui salvar a foto: "+err.message,true);$("ccTirar").disabled=false;}};
  $("ccLerPat").onclick=async()=>{const x=await lerCodigo("Leia a plaqueta de patrimônio","barras");if(x){$("ccPat").value=x;msg("Patrimônio lido: "+x+". Confira e salve.");}};
  $("ccProx").onclick=async()=>{const pat=$("ccPat").value.trim();
    if(pat!==(u.patrimonio||"")){$("ccProx").disabled=true;msg("Salvando…");
      const r=await chamar("pecaSalvar",{peca:{codigo:u.codigo,patrimonio:pat}}).catch(err=>({ok:false,erro:err.message}));
      if(!r.ok){msg(r.erro||"Não consegui salvar.",true);$("ccProx").disabled=false;return;}u.patrimonio=pat;toast("Patrimônio de "+u.codigo+" salvo.");}
    const x=await lerCodigo("Leia a etiqueta da próxima peça","qr");
    if(x)cadastroCelular(normCode(x));else{fecharModal();carregar();}};
}

/* ---------- patrimônio de todas as peças numa tela só ---------- */
function formPatrimonioTodas(){
  const kits=D.kits.slice().sort((a,b)=>a.nome.localeCompare(b.nome,"pt"));
  const desenhar=()=>{
    const kf=$("ptKit")?$("ptKit").value:"",so=$("ptSo")?$("ptSo").checked:false;
    const ps=D.pecas.filter(p=>p.situacao!=="baixada"&&(!kf||p.kit===kf)&&(!so||!p.patrimonio)).sort((a,b)=>a.codigo.localeCompare(b.codigo));
    $("ptRows").innerHTML=ps.map(p=>{const t=toolById(p.ferramenta);return `<tr><td><code class="k">${p.codigo}</code></td><td style="min-width:180px">${esc(t?t.desc:"")}</td><td>${esc(kitName(p.kit))}</td><td><div class="scanbar" style="margin:0;min-width:200px"><input data-patc="${p.codigo}" value="${esc(p.patrimonio||"")}" placeholder="—" autocomplete="off"><button type="button" class="btn small" data-lerpat="${p.codigo}" title="Ler a plaqueta com a câmera">📷</button></div></td></tr>`;}).join("")||`<tr><td colspan="4" class="mini">Nenhuma peça neste filtro.</td></tr>`;
    const ins=[...document.querySelectorAll("#ptRows [data-patc]")];
    ins.forEach((i,n)=>i.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();(ins[n+1]||$("ptSalvar")).focus();}}));
    document.querySelectorAll("#ptRows [data-lerpat]").forEach(b=>b.onclick=async()=>{const x=await lerCodigo("Plaqueta de "+b.dataset.lerpat,"barras");if(x){const i=document.querySelector(`#ptRows [data-patc="${b.dataset.lerpat}"]`);i.value=x;i.dispatchEvent(new Event("input"));}});
  };
  const ativas=D.pecas.filter(p=>p.situacao!=="baixada"),com=ativas.filter(p=>p.patrimonio).length;
  abrirModal(`<h3>Patrimônio de todas as peças</h3>
   <p class="mini" style="margin:0">${com} de ${ativas.length} peças já têm nº de patrimônio. Digite (ou leia com 📷 no celular) e clique em Salvar. O mesmo número não pode estar em duas peças.</p>
   <div class="row"><label class="field" style="max-width:200px">Kit<select id="ptKit"><option value="">Todos os kits</option>${kits.map(k=>`<option value="${k.id}">${esc(k.nome)}</option>`).join("")}</select></label>
    <label class="mini" style="display:flex;gap:6px;align-items:center;align-self:flex-end"><input type="checkbox" id="ptSo"> Só as que ainda não têm</label></div>
   <div class="tablebox" style="max-height:52vh;overflow:auto"><table><thead><tr><th>Código</th><th>Ferramenta</th><th>Kit</th><th>Nº de patrimônio</th></tr></thead><tbody id="ptRows"></tbody></table></div>
   <div class="msg" id="patMsg" role="status"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Fechar</button><span class="spacer"></span><button type="button" class="btn primary" id="ptSalvar">Salvar patrimônios</button></div>`);
  // guarda o que foi digitado mesmo trocando o filtro
  const digitado={};
  $("modal-box").addEventListener("input",e=>{const i=e.target.closest("[data-patc]");if(i)digitado[i.dataset.patc]=i.value.trim();});
  const redesenhar=()=>{desenhar();Object.entries(digitado).forEach(([c,v])=>{const i=document.querySelector(`#ptRows [data-patc="${c}"]`);if(i)i.value=v;});};
  $("ptKit").onchange=redesenhar;$("ptSo").onchange=redesenhar;desenhar();
  $("ptSalvar").onclick=async()=>{
    const lista=Object.entries(digitado).map(([codigo,patrimonio])=>({codigo,patrimonio})).filter(x=>(pecaBy(x.codigo)||{}).patrimonio!==x.patrimonio);
    if(!lista.length){$("patMsg").textContent="Nada mudou.";$("patMsg").className="msg";return;}
    const np=x=>String(x||"").toUpperCase().replace(/[\s.\-\/]/g,"");const dono={};let rep="";
    for(const p of D.pecas){const v=p.codigo in digitado?digitado[p.codigo]:(p.patrimonio||"");const n=np(v);if(!n)continue;if(dono[n]){rep=`O patrimônio ${v} está em ${dono[n]} e ${p.codigo}.`;break;}dono[n]=p.codigo;}
    if(rep){$("patMsg").textContent=rep;$("patMsg").className="msg err";return;}
    const b=$("ptSalvar");b.disabled=true;b.textContent="Salvando…";
    const r=await chamar("patrimoniosSalvar",{lista}).catch(err=>({ok:false,erro:err.message}));
    if(!r.ok){$("patMsg").textContent=r.erro||"Não consegui salvar.";$("patMsg").className="msg err";b.disabled=false;b.textContent="Salvar patrimônios";return;}
    fecharModal();toast(`${r.alteradas} patrimônio${r.alteradas===1?"":"s"} salvo${r.alteradas===1?"":"s"}.`);await carregar();};
}
function formFoto(tipo,id,titulo,atual){
  abrirModal(`<h3>Foto de cadastro · ${esc(titulo)}</h3>
   <div class="fotopar" style="width:100%"><div class="ph" style="aspect-ratio:4/3">${atual?arqImg(atual,titulo):`<span>Ainda sem foto de cadastro.</span>`}</div></div>
   <p class="mini" style="margin:0">${tipo==="peca"?"Foto desta peça específica (marcas, número de série, estado quando entrou no kit). Se não tiver, vale a foto da ferramenta.":"Foto do modelo: vale para todas as peças desta ferramenta que não tiverem foto própria."} O técnico vê esta foto como referência na conferência.</p>
   <input type="file" accept="image/*" id="ffArq" hidden><input type="file" accept="image/*" capture="environment" id="ffCam" hidden>
   <div class="msg" id="ffMsg"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Fechar</button>${atual?`<button type="button" class="btn bad" id="ffRm">Remover foto</button>`:""}<span class="spacer"></span><button type="button" class="btn" id="ffEsc">🖼 Escolher arquivo</button><button type="button" class="btn primary" id="ffCamBtn">📷 Tirar foto</button></div>`);
  if(atual&&!S.arquivos[atual])baixarArq(atual).then(()=>{if(!$("modal").hidden&&$("ffArq"))formFoto(tipo,id,titulo,atual);});
  const enviarFoto=async corpo=>{$("ffMsg").textContent="Enviando…";$("ffMsg").className="msg";$("ffEsc").disabled=true;
    const r=await chamar("fotoCadastro",{tipo,id,...corpo}).catch(err=>({ok:false,erro:err.message}));
    if(!r.ok){$("ffMsg").textContent=r.erro||"Não consegui salvar.";$("ffMsg").className="msg err";$("ffEsc").disabled=false;return;}
    if(corpo.foto&&r.foto)S.arquivos[r.foto]="data:image/jpeg;base64,"+corpo.foto;
    fecharModal();toast(corpo.remover?"Foto removida.":"Foto de cadastro salva.");await carregar();};
  $("ffEsc").onclick=()=>$("ffArq").click();$("ffCamBtn").onclick=()=>$("ffCam").click();
  $("ffCam").onchange=e=>$("ffArq").onchange(e);
  $("ffArq").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const img=await encolher(f,1280,.8);await enviarFoto({foto:img.split(",")[1]});}catch(err){$("ffMsg").textContent="Não consegui usar esta imagem.";$("ffMsg").className="msg err";}};
  const rm=$("ffRm");if(rm)rm.onclick=()=>{if(rm.dataset.c!=="1"){rm.dataset.c="1";rm.textContent="Confirmar remoção";return;}enviarFoto({remover:true});};
}
async function verArquivo(id,btn){btn.textContent="Carregando…";try{const r=await chamar("arquivo",{id});if(!r.ok){btn.textContent="Arquivo não encontrado";return;}S.arquivos[id]=`data:${r.tipo};base64,${r.b64}`;render();}catch(e){btn.textContent="Sem conexão";}}
after.aprov=()=>{
  $("apSeg").onclick=e=>{const b=e.target.closest("[data-f]");if(!b)return;S.apF=b.dataset.f;render();};
  const l=$("apList");if(!l)return;
  carregarPendentes();
  l.addEventListener("click",async e=>{
    const vf=e.target.closest("[data-vfotos]");if(vf){S.fotosConf[vf.dataset.vfotos]=true;render();return;}
    const a=e.target.closest("[data-arq]");if(a)return verArquivo(a.dataset.arq,a);
    const b=e.target.closest("[data-ap]");if(!b)return;const card=b.closest("[data-conf]");b.disabled=true;
    await acao("revisarConf",{uid:card.dataset.conf,status:b.dataset.ap,comentario:card.querySelector("[data-com]").value.trim()},b.dataset.ap==="aprovada"?"Conferência aprovada.":"Conferência devolvida ao técnico.");});
};

/* ---------- ocorrências ---------- */
function recOc(o,sup){
  const [st,cls]=ST_OC[o.status]||ST_OC.aberta;
  return `<div class="rec" data-oc="${esc(o.uid)}"><div class="row"><h3>${esc(o.tipo)}</h3><span class="spacer"></span><span class="chip ${cls}">${st}</span></div>
  <div>${o.codigo?`<code class="k">${esc(o.codigo)}</code> · `:""}<b>${esc(o.ferramenta_desc)}</b> · qtd ${o.qtd} · ${esc(o.kit_nome||"")}</div>
  <div class="meta">${esc(o.tecnico)} · ${fmtDate(o.criado_em)}</div>${o.descricao?`<div class="mini">${esc(o.descricao)}</div>`:""}
  ${o.foto?(S.arquivos[o.foto]?`<img class="photo" alt="Foto da ocorrência" src="${S.arquivos[o.foto]}">`:`<button type="button" class="linkbtn" data-arq="${esc(o.foto)}" style="align-self:flex-start">Ver foto</button>`):""}
  ${!sup&&o.comentario?`<div class="mini"><b>Supervisor:</b> ${esc(o.comentario)}</div>`:""}
  ${o.destino||o.prazo||valorOc(o)?`<div class="row" style="gap:6px">${o.destino?`<span class="chip c-info">${DESTINOS[o.destino]}</span>`:""}${o.prazo?`<span class="chip ${o.status!=="resolvida"&&o.prazo<hojeIso()?"c-bad":"c-mute"}">${o.status!=="resolvida"&&o.prazo<hojeIso()?"Prazo vencido · ":"Prazo "}${o.prazo.split("-").reverse().join("/")}</span>`:""}${valorOc(o)?`<span class="chip c-mute">${brl(valorOc(o))}</span>`:""}</div>`:""}
  ${sup?`<div class="row"><select data-dest style="width:auto" title="Destino da ocorrência">${Object.entries(DESTINOS).map(([k,l])=>`<option value="${k}" ${o.destino===k?"selected":""}>${k?l:"Destino…"}</option>`).join("")}</select><input type="date" data-prazo value="${esc(o.prazo||"")}" title="Prazo da providência" style="width:auto"><input placeholder="Providência" data-com style="flex:1;min-width:180px" value="${esc(o.comentario)}"><select data-st style="width:auto">${Object.entries(ST_OC).map(([k,[l]])=>`<option value="${k}" ${o.status===k?"selected":""}>${l}</option>`).join("")}</select><button type="button" class="btn primary small" data-ocsave>Salvar</button></div>`:""}</div>`;
}
function vOcs(){
  const f=S.ocF,list=D.ocorrencias.filter(o=>f==="todas"||(f==="abertas"?o.status!=="resolvida":o.status==="resolvida")).sort((a,b)=>b.criado_em.localeCompare(a.criado_em)).slice(0,150);
  const ab=D.ocorrencias.filter(o=>o.status!=="resolvida"),venc=ab.filter(o=>o.prazo&&o.prazo<hojeIso()),cust=ab.reduce((s,o)=>s+valorOc(o),0);
  return `<div class="stack"><div class="row" style="align-items:flex-end"><div style="flex:1;min-width:240px"><h2>Ocorrências e pedidos</h2><p class="lead" style="margin:0">Quebras, perdas, faltas, manutenções e pedidos. Defina o destino (comprar, cobrar, repor ou dar baixa) e o prazo, e atualize o andamento para o técnico acompanhar.</p></div><button type="button" class="btn primary" id="ocCompras">🛒 Lista de compras</button></div>
  <div class="kpis"><div class="kpi ${ab.length?"alert":""}"><span class="label">Em aberto</span><b>${ab.length}</b></div><div class="kpi"><span class="label">Para comprar</span><b>${ab.filter(o=>o.destino==="compra").length}</b></div>
   <div class="kpi"><span class="label">Cobrar do técnico</span><b>${ab.filter(o=>o.destino==="cobrar").length}</b></div><div class="kpi ${ab.filter(o=>!o.destino).length?"alert":""}"><span class="label">Sem destino</span><b>${ab.filter(o=>!o.destino).length}</b></div>
   <div class="kpi ${venc.length?"alert":""}"><span class="label">Prazo vencido</span><b>${venc.length}</b></div><div class="kpi"><span class="label">Valor em aberto</span><b style="font-size:18px">${cust?brl(cust):"—"}</b></div></div>
  <div class="seg" id="ocSeg">${[["abertas","Em aberto"],["resolvidas","Resolvidas"],["todas","Todas"]].map(([k,l])=>`<button type="button" data-f="${k}" aria-pressed="${f===k}">${l}</button>`).join("")}</div>
  ${list.length?`<div class="list" id="ocList">${list.map(o=>recOc(o,true)).join("")}</div>`:`<div class="empty">Nenhuma ocorrência ${f==="abertas"?"em aberto":"nesta lista"}.</div>`}</div>`;
}
after.ocs=()=>{
  $("ocSeg").onclick=e=>{const b=e.target.closest("[data-f]");if(!b)return;S.ocF=b.dataset.f;render();};
  $("ocCompras").onclick=()=>formCompras(false);
  const l=$("ocList");if(!l)return;
  l.addEventListener("click",async e=>{
    const a=e.target.closest("[data-arq]");if(a)return verArquivo(a.dataset.arq,a);
    const b=e.target.closest("[data-ocsave]");if(!b)return;const card=b.closest("[data-oc]");b.disabled=true;
    await acao("atualizarOc",{uid:card.dataset.oc,status:card.querySelector("[data-st]").value,comentario:card.querySelector("[data-com]").value.trim(),destino:card.querySelector("[data-dest]").value,prazo:card.querySelector("[data-prazo]").value},"Ocorrência atualizada.");});
};

/* ---------- matriz ---------- */
function matriz(){const kits=kitsAtivos(),last=Object.fromEntries(kits.map(k=>[k.id,lastConf(k.id)]));
  return {kits,last,rows:perm().map(t=>({t,cells:kits.map(k=>{const c=last[k.id];const it=c&&c.itens?c.itens[t.id]:null;return it?{...it,e:esperado(t,it,k.id)}:null;})})).filter(r=>!r.t.qtdKits||r.cells.some(Boolean)||kits.some(k=>qk(r.t,k.id)>0))};}
function vMatriz(){
  const {kits,last,rows}=matriz();
  return `<div class="stack"><div class="row"><div><h2>Matriz por kit</h2><p class="lead" style="margin:0">Quantidade encontrada na última conferência de cada kit, no formato da planilha.</p></div><span class="spacer"></span><button type="button" class="btn" id="xlsMatriz">Baixar Excel da matriz</button><button type="button" class="btn" id="xlsHist">Baixar histórico completo</button></div>
  <div class="tablebox"><table><thead><tr><th class="num">Item</th><th>Descrição</th><th class="num">Qtd</th>${kits.map(k=>`<th class="num">${esc(k.nome)}</th>`).join("")}</tr>
  <tr><th></th><th style="text-transform:none;letter-spacing:0;font-weight:500">Última conferência</th><th></th>${kits.map(k=>`<th class="num" style="text-transform:none;letter-spacing:0;font-weight:500">${last[k.id]?fmtDia(last[k.id].criado_em):"—"}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(({t,cells})=>`<tr><td class="num">${t.item||""}</td><td>${esc(t.desc)}</td><td class="num">${t.qtdKits?"por kit":t.qtd}</td>${cells.map(it=>!it?`<td class="num cell-na">—</td>`:`<td class="num ${it.q<it.e?"cell-bad":it.s!=="ok"?"cell-warn":"cell-ok"}" title="${CONDS[it.s]||""}">${it.q}${t.qtdKits?"/"+it.e:""}${it.s!=="ok"?" · "+(CONDS[it.s]||it.s).split(" ")[0].toLowerCase():""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
  <div class="row mini"><span class="chip c-ok">Completo</span><span class="chip c-warn">Quantidade certa, estado com problema</span><span class="chip c-bad">Faltando</span></div></div>`;
}
function carregarLib(src,glob){return window[glob]?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("Não consegui carregar "+src));document.head.appendChild(s);});}
function baixar(blob,nome){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
const hoje=()=>new Date().toISOString().slice(0,10);
after.matriz=()=>{
  $("xlsMatriz").onclick=async()=>{try{await carregarLib("../lib/xlsx.full.min.js","XLSX");const {kits,last,rows}=matriz();
    const aoa=[["Item","Descrição","Qtd fixa",...kits.map(k=>k.nome)],["","Última conferência","",...kits.map(k=>last[k.id]?fmtDate(last[k.id].criado_em):"")],
      ...rows.map(({t,cells})=>[t.item||"",t.desc,t.qtdKits?"por kit":t.qtd,...cells.map(it=>it?`${it.q}${t.qtdKits?"/"+it.e:""} (${CONDS[it.s]||it.s})`:"")])];
    const wb=XLSX.utils.book_new();const ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=[{wch:6},{wch:52},{wch:9},...kits.map(()=>({wch:16}))];XLSX.utils.book_append_sheet(wb,ws,"Matriz");
    baixar(new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})]),`matriz-ferramentas-${hoje()}.xlsx`);}catch(e){toast(e.message);}};
  $("xlsHist").onclick=async()=>{try{await carregarLib("../lib/xlsx.full.min.js","XLSX");const wb=XLSX.utils.book_new();
    const cf=confsOrd().map(c=>({"Feita em":fmtDate(c.criado_em),"Kit":c.kit_nome,"Tipo":c.tipo,"Técnico":c.tecnico,"Obra / local":c.local,"Etiquetas lidas":c.lidas,"Etiquetas esperadas":c.esperadas,"Pendências":c.pendencias,
      "Itens com pendência":confPend(c).map(({t,it,e})=>`${t.desc} ${it.q}/${e} ${CONDS[it.s]||it.s}`).join("; "),"Peças não lidas":Object.entries(c.pecas||{}).filter(([k,v])=>v==="falta").map(([k])=>k).join(", "),
      "Peças de outro kit":(c.alheias||[]).join(", "),"Observações":c.obs,"Situação":(ST_CONF[c.status]||[c.status])[0],"Comentário":c.comentario}));
    const oc=D.ocorrencias.slice().sort((a,b)=>b.criado_em.localeCompare(a.criado_em)).map(o=>({"Feita em":fmtDate(o.criado_em),"Tipo":o.tipo,"Ferramenta":o.ferramenta_desc,"Código":o.codigo,"Quantidade":o.qtd,"Kit":o.kit_nome,"Técnico":o.tecnico,"Descrição":o.descricao,"Situação":(ST_OC[o.status]||[o.status])[0],"Providência":o.comentario}));
    const pc=D.pecas.map(p=>({"Código":p.codigo,"Ferramenta":(toolById(p.ferramenta)||{}).desc||"","Kit":kitName(p.kit),"Situação":(SIT[p.situacao]||[p.situacao])[0],"Observação":p.obs}));
    XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(cf.length?cf:[{"Feita em":""}]),"Conferências");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(oc.length?oc:[{"Feita em":""}]),"Ocorrências");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(pc),"Peças");
    baixar(new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})]),`historico-ferramentas-${hoje()}.xlsx`);}catch(e){toast(e.message);}};
};

/* ---------- códigos e etiquetas ---------- */
function ultimasLeituras(){const m={};for(const c of confsOrd()){for(const [k,v] of Object.entries(c.pecas||{}))if(!m[k]&&(v==="ok"||v==="dan"))m[k]=c.criado_em;}return m;}
function historicoPeca(code){
  const out=[],L={ok:["Lida · conforme","c-ok"],dan:["Lida · danificada","c-bad"],falta:["Não lida (faltando)","c-bad"],man:["Em manutenção","c-warn"]};
  for(const c of D.conferencias){const v=c.pecas&&c.pecas[code];if(v)out.push({em:c.criado_em,h:`<span class="chip ${L[v][1]}">${L[v][0]}</span> ${esc(c.tipo)} do ${esc(c.kit_nome)} por ${esc(c.tecnico)}`});
    else if((c.alheias||[]).includes(code))out.push({em:c.criado_em,h:`<span class="chip c-warn">Encontrada em outro kit</span> conferência do ${esc(c.kit_nome)} por ${esc(c.tecnico)}`});}
  for(const o of D.ocorrencias)if(o.codigo===code)out.push({em:o.criado_em,h:`<span class="chip ${(ST_OC[o.status]||ST_OC.aberta)[1]}">${esc(o.tipo)}</span> ${esc(o.descricao)} (${esc(o.tecnico)})`});
  for(const x of (D.situacoes||[]))if(x.codigo===code)out.push({em:x.em,h:`<span class="chip ${(SIT[x.situacao]||SIT.ativa)[1]}">${(SIT[x.situacao]||SIT.ativa)[0]}</span> situação registrada com foto pelo supervisor${x.obs?" · "+esc(x.obs):""}`});
  return out.sort((a,b)=>b.em.localeCompare(a.em)).slice(0,25);
}
function vPecas(){
  const LR=ultimasLeituras(),kf=S.uKit,list=D.pecas.filter(u=>!kf||u.kit===kf).sort((a,b)=>a.codigo.localeCompare(b.codigo));
  const p=S.uOpen&&pecaBy(S.uOpen);const kitOpts=sel=>D.kits.map(k=>`<option value="${k.id}" ${sel===k.id?"selected":""}>${esc(k.nome)}</option>`).join("");
  let max=0;D.pecas.forEach(x=>{const m=/^FER-(\d+)$/.exec(x.codigo);if(m)max=Math.max(max,+m[1]);});
  return `<div class="stack"><div><h2>Códigos e etiquetas</h2><p class="lead">Cada peça física tem um código sequencial (FER-0001, FER-0002…) que não muda quando ela troca de kit. ${D.pecas.length} peças cadastradas.</p></div>
  <div class="grid2">
   <div class="card stack"><h3>📱 Cadastro pelo celular</h3><p class="mini" style="margin:0">Abra este painel no celular, leia a etiqueta QR de cada peça com a câmera e cadastre o nº de patrimônio (digitado ou lido da plaqueta) e a foto da peça, uma depois da outra.</p><div class="row"><button type="button" class="btn primary" id="ccAbrir">📷 Começar pelo celular</button></div></div>
   <div class="card stack"><h3>Patrimônio de todas as peças</h3><p class="mini" style="margin:0"><b>${D.pecas.filter(p=>p.patrimonio).length} de ${D.pecas.filter(p=>p.situacao!=="baixada").length}</b> peças com nº de patrimônio. Cadastre todos numa tela só, filtrando por kit ou só as que faltam.</p><div class="row"><button type="button" class="btn" id="ptAbrir">🏷 Cadastrar patrimônio de todas</button></div></div>
  </div>
  <div class="card stack"><h3>Consultar uma peça</h3><div class="scanbar"><input id="uCode" placeholder="Código (ex.: FER-0012) ou nº de patrimônio" autocomplete="off" autocapitalize="characters"><button type="button" class="btn" id="uLer" title="Ler a etiqueta com a câmera">📷</button><button type="button" class="btn primary" id="uGo">Consultar</button></div>
   ${p?fichaHtml(p,LR):S.uOpen?`<div class="banner">${esc(S.uOpen)} não foi encontrado (nem como código, nem como nº de patrimônio).</div>`:""}</div>
  <div class="card stack"><h3>Imprimir etiquetas</h3>
   <p class="mini" style="margin:0">Folha A4 com 33 etiquetas de 63,5 × 25,4 mm (3 colunas × 11 linhas), como Pimaco A4356 / A4256. Imprima em tamanho real (100%). Peças com nº de patrimônio cadastrado saem com o número na etiqueta.</p>
   <div class="fields">
    <label class="field">Quais etiquetas<select id="lbWhich"><option value="all">Todas (${D.pecas.filter(u=>u.situacao!=="baixada").length})</option>${D.kits.map(k=>`<option value="kit:${k.id}">${esc(k.nome)} (${unitsOf(k.id).length})</option>`).join("")}<option value="range">Intervalo de códigos</option></select></label>
    <label class="field" id="lbRange" hidden>De / até<span class="row" style="flex-wrap:nowrap"><input id="lbFrom" placeholder="FER-0001"><input id="lbTo" placeholder="FER-0062"></span></label>
    <label class="field">Começar na etiqueta nº<input id="lbStart" type="number" min="1" max="33" value="1" inputmode="numeric"></label>
   </div>
   <div class="row"><span class="mini" id="lbInfo"></span><span class="spacer"></span><button type="button" class="btn primary" id="lbGo">Baixar PDF das etiquetas</button></div></div>
  <div class="card stack"><h3>Cadastrar novas peças</h3>
   <div class="fields">
    <label class="field">Ferramenta<select id="nuTool">${perm().map(t=>`<option value="${t.id}">${t.item?t.item+" · ":""}${esc(t.desc)}</option>`).join("")}</select></label>
    <label class="field">Kit<select id="nuKit">${kitOpts((kitsAtivos()[0]||{}).id)}</select></label>
    <label class="field">Quantidade de peças<input id="nuQtd" type="number" min="1" max="100" value="1" inputmode="numeric"></label>
   </div>
   <div class="row"><span class="mini">Próximo código: <code class="k">FER-${String(max+1).padStart(4,"0")}</code></span><span class="spacer"></span><button type="button" class="btn" id="nuGo">Cadastrar e gerar códigos</button></div></div>
  <div class="stack"><div class="row"><h3>Peças cadastradas</h3><span class="spacer"></span>
   <select id="uKitF" style="width:auto"><option value="">Todos os kits</option>${D.kits.map(k=>`<option value="${k.id}" ${kf===k.id?"selected":""}>${esc(k.nome)}</option>`).join("")}</select>
   <input id="uSearch" placeholder="Filtrar por código, nome ou patrimônio" style="width:auto;min-width:200px" value="${esc(S.uq)}"></div>
  <div class="tablebox"><table><thead><tr><th>Código</th><th>Ferramenta</th><th>Nº patrimônio</th><th>Kit</th><th>Situação</th><th>Última leitura</th><th></th></tr></thead><tbody id="uRows">
  ${list.map(u=>{const t=toolById(u.ferramenta);return `<tr data-u="${u.codigo}" data-q="${esc((u.codigo+" "+(t?t.desc:"")+" "+(u.patrimonio||"")).toLowerCase())}"><td><code class="k">${u.codigo}</code></td><td style="min-width:200px">${esc(t?t.desc:"Ferramenta removida")}</td>
   <td style="width:150px"><input data-f="patrimonio" value="${esc(u.patrimonio||"")}" placeholder="—" aria-label="Nº de patrimônio de ${u.codigo}" autocomplete="off"></td>
   <td><select data-f="kit" style="width:auto">${kitOpts(u.kit)}</select></td>
   <td><select data-f="situacao" style="width:auto">${Object.entries(SIT).map(([k,[l]])=>`<option value="${k}" ${u.situacao===k?"selected":""}>${l}</option>`).join("")}</select></td>
   <td class="mini">${LR[u.codigo]?agoTxt(LR[u.codigo]):"nunca"}</td>
   <td style="white-space:nowrap"><button type="button" class="btn small" data-usave>Salvar</button> <button type="button" class="btn small" data-uficha>Ficha</button></td></tr>`;}).join("")}
  </tbody></table></div></div></div>`;
}
function fichaHtml(u,LR){
  const t=toolById(u.ferramenta),h=historicoPeca(u.codigo),[sl,sc]=SIT[u.situacao]||SIT.ativa,k=kitById(u.kit);
  const fp=u.foto||(t&&t.foto)||"";
  return `<div class="ficha"><div class="row"><code class="k" style="font-size:16px">${u.codigo}</code><b>${esc(t?t.desc:"")}</b><span class="spacer"></span><span class="chip ${sc}">${sl}</span></div>
  <div class="row" style="align-items:flex-start;margin:8px 0"><div class="fotopar" style="width:170px"><div class="ph">${fp?arqImg(fp,"Foto de cadastro"):`<span>Sem foto de cadastro</span>`}</div><span class="mini">${u.foto?"Foto desta peça":fp?"Foto da ferramenta (modelo)":"Sem foto"}</span></div>
   <div class="stack" style="gap:6px"><button type="button" class="btn small" data-fotopeca="${u.codigo}">${u.foto?"Trocar foto desta peça":"Adicionar foto desta peça"}</button>${t?`<button type="button" class="btn small" data-fototool="${t.id}">${t.foto?"Trocar":"Adicionar"} foto da ferramenta</button>`:""}</div></div>
  ${(()=>{const fs=fotosDaPeca(u.codigo),ul=fs[0],sits=(D.situacoes||[]).filter(x=>x.codigo===u.codigo).sort((a,b)=>b.em.localeCompare(a.em));
   return `<div class="card stack" style="margin:8px 0;padding:12px;gap:8px"><b>Situação por foto</b>
    <div class="row" style="align-items:flex-start;gap:10px"><div class="fotopar" style="width:220px"><div class="ph">${ul?arqImg(ul.arquivo,"Última foto"):`<span>Nenhuma foto ainda</span>`}</div><span class="mini">${ul?`Última foto · ${fmtDate(ul.em)}<br>${ul.origem}`:"Última foto: as fotos tiradas na conferência e os registros abaixo aparecem aqui."}</span></div>
     <div class="stack" style="gap:6px;flex:1;min-width:220px"><span class="mini">Registre a situação desta peça com uma foto do estado dela. Fica no histórico.</span>
      <label class="field">Situação<select id="sitSel">${Object.entries(SIT).map(([k,[l]])=>`<option value="${k}" ${u.situacao===k?"selected":""}>${l}</option>`).join("")}</select></label>
      <label class="field">Observação (opcional)<input id="sitObs" maxlength="300" placeholder="Ex.: cabo danificado, enviada para conserto"></label>
      <input type="file" accept="image/*" capture="environment" id="sitArq" hidden>
      <div class="row"><span class="spacer"></span><button type="button" class="btn primary small" id="sitGo" data-cod="${u.codigo}">📷 Foto e registrar situação</button></div><div class="msg" id="sitMsg" role="status"></div></div></div>
    ${sits.length?`<div class="fotos-conf">${sits.slice(0,8).map(x=>`<div class="fotopar" style="width:150px"><div class="ph">${arqImg(x.foto,"")}</div><span class="mini"><span class="chip ${(SIT[x.situacao]||SIT.ativa)[1]}">${(SIT[x.situacao]||SIT.ativa)[0]}</span> ${fmtDate(x.em)}${x.obs?"<br>"+esc(x.obs):""}</span></div>`).join("")}</div>`:""}</div>`;})()}
  <div class="row" style="margin:4px 0 8px"><label class="field" style="max-width:260px">Nº de patrimônio<input id="fPat" value="${esc(u.patrimonio||"")}" placeholder="Ainda sem patrimônio" autocomplete="off"></label><button type="button" class="btn small" id="fPatSave" data-cod="${u.codigo}" style="align-self:flex-end">Salvar patrimônio</button></div>
  <div class="mini">${esc(kitName(u.kit))}${k&&k.responsavel?" · responsável: "+esc(k.responsavel):""} · última leitura: ${LR[u.codigo]?fmtDate(LR[u.codigo]):"nunca lida"}</div>
  ${h.length?`<ul>${h.map(x=>`<li><span class="mini">${fmtDate(x.em)}</span> ${x.h}</li>`).join("")}</ul>`:`<div class="mini" style="margin-top:6px">Sem registros ainda.</div>`}</div>`;
}
// número de controle definido pelo supervisor (como está) ou FER-xxxx
function normCode(raw){const s=String(raw||"").toUpperCase().replace(/\s+/g,"");if(D&&D.pecas.some(p=>p.codigo===s))return s;const m=s.match(/FER-?(\d{1,6})/);if(m)return "FER-"+m[1].padStart(4,"0");if(/^\d{1,6}$/.test(s))return "FER-"+s.padStart(4,"0");return s;}
function etiquetasSel(){
  const w=$("lbWhich").value;let us=D.pecas.filter(u=>u.situacao!=="baixada");
  if(w.startsWith("kit:"))us=us.filter(u=>u.kit===w.slice(4));
  if(w==="range"){const a=normCode($("lbFrom").value||"FER-0000"),b=normCode($("lbTo").value||"FER-999999");us=D.pecas.filter(u=>u.codigo>=a&&u.codigo<=b);}
  return us.sort((a,b)=>a.codigo.localeCompare(b.codigo));
}
async function pdfEtiquetas(units,start){
  await carregarLib("../lib/jspdf.umd.min.js","jspdf");await carregarLib("lib/qrcode.js","qrcode");
  const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"}),W=63.5,H=25.4,L=7.25,T=8.8,G=2.5,Q=19;let page=0;
  units.forEach((u,i)=>{const pos=start-1+i,pg=Math.floor(pos/33);while(page<pg){doc.addPage();page++;}
    const slot=pos%33,x=L+(slot%3)*(W+G),y=T+Math.floor(slot/3)*H;
    const qr=window.qrcode(0,"M");qr.addData(u.codigo);qr.make();const n=qr.getModuleCount(),cs=Q/n,x0=x+3,y0=y+(H-Q)/2;
    doc.setFillColor(0,0,0);for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))doc.rect(x0+c*cs,y0+r*cs,cs+.02,cs+.02,"F");
    const tx=x0+Q+3,tw=x+W-tx-2.5,t=toolById(u.ferramenta);
    doc.setTextColor(0,43,73);doc.setFont("helvetica","bold");let fz=14;doc.setFontSize(fz);while(fz>7&&doc.getTextWidth(u.codigo)>tw){fz-=.5;doc.setFontSize(fz);}doc.text(u.codigo,tx,y+8.6);
    // com patrimônio: descrição em até 2 linhas e o nº de patrimônio em negrito logo abaixo
    doc.setTextColor(20,20,20);doc.setFont("helvetica","normal");doc.setFontSize(7.2);doc.text(doc.splitTextToSize(t?t.desc:"",tw).slice(0,u.patrimonio?2:3),tx,y+12.6,{lineHeightFactor:1.15});
    if(u.patrimonio){doc.setFont("helvetica","bold");doc.setFontSize(7.6);doc.setTextColor(0,43,73);doc.text(doc.splitTextToSize("Patrimônio: "+u.patrimonio,tw)[0],tx,y+19.3);doc.setFont("helvetica","normal");}
    doc.setTextColor(96,96,96);doc.setFontSize(5.6);doc.text("ECTAS · Controle de ferramentas",tx,y+H-3.2);});
  return doc.output("blob");
}
after.pecas=()=>{
  const go=()=>{const v=$("uCode").value.trim();if(!v)return;
    const np=x=>String(x||"").toUpperCase().replace(/[\s.\-\/]/g,"");const porPat=D.pecas.find(p=>p.patrimonio&&np(p.patrimonio)===np(v));
    S.uOpen=pecaBy(normCode(v))?normCode(v):porPat?porPat.codigo:normCode(v);render();};
  const sg=$("sitGo");if(sg){sg.onclick=()=>$("sitArq").click();
    $("sitArq").onchange=async e=>{const f=e.target.files[0];if(!f)return;sg.disabled=true;$("sitMsg").className="msg";$("sitMsg").textContent="Enviando a foto…";
      try{const img=await encolher(f,1280,.8);const r=await chamar("situacaoRegistrar",{codigo:sg.dataset.cod,situacao:$("sitSel").value,obs:$("sitObs").value.trim(),foto:img.split(",")[1]});
        if(!r.ok)throw new Error(r.erro||"Não consegui registrar.");if(r.foto)S.arquivos[r.foto]=img;toast("Situação registrada com foto.");await carregar();}
      catch(err){$("sitMsg").className="msg err";$("sitMsg").textContent=err.message;sg.disabled=false;}};}
  const fps=$("fPatSave");if(fps)fps.onclick=async()=>{fps.disabled=true;await acao("pecaSalvar",{peca:{codigo:fps.dataset.cod,patrimonio:$("fPat").value.trim()}},"Patrimônio salvo.");fps.disabled=false;};
  $("uGo").onclick=go;carregarPendentes();
  $("uLer").onclick=async()=>{const x=await lerCodigo("Leia a etiqueta da peça","qr");if(x){$("uCode").value=normCode(x);go();}};
  $("ccAbrir").onclick=()=>cadastroCelular();$("ptAbrir").onclick=formPatrimonioTodas;
  const fpz=document.querySelector("[data-fotopeca]");if(fpz){const u=pecaBy(fpz.dataset.fotopeca);fpz.onclick=()=>formFoto("peca",u.codigo,u.codigo,u.foto);}
  const ftz=document.querySelector("[data-fototool]");if(ftz){const t=toolById(ftz.dataset.fototool);ftz.onclick=()=>formFoto("ferramenta",t.id,t.desc,t.foto);}$("uCode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();go();}});
  const info=()=>{const n=etiquetasSel().length,st=Math.max(1,Math.min(33,+$("lbStart").value||1)),f=Math.ceil((n+st-1)/33)||0;$("lbInfo").textContent=`${n} etiqueta${n===1?"":"s"} · ${f} folha${f===1?"":"s"}`;};
  $("lbWhich").onchange=()=>{$("lbRange").hidden=$("lbWhich").value!=="range";info();};["lbFrom","lbTo","lbStart"].forEach(id=>$(id).oninput=info);info();
  $("lbGo").onclick=async()=>{const us=etiquetasSel();if(!us.length)return toast("Nenhuma etiqueta nessa seleção.");const b=$("lbGo");b.disabled=true;b.textContent="Gerando PDF…";
    try{const w=$("lbWhich").value,nm=w.startsWith("kit:")?kitName(w.slice(4)).replace(/\s+/g,"-").toLowerCase():w==="range"?`${us[0].codigo}-a-${us[us.length-1].codigo}`:"todas";
      baixar(await pdfEtiquetas(us,Math.max(1,Math.min(33,+$("lbStart").value||1))),`etiquetas-ferramentas-${nm}.pdf`);}catch(e){toast(e.message||"Não consegui gerar o PDF.");}
    finally{b.disabled=false;b.textContent="Baixar PDF das etiquetas";}};
  $("nuGo").onclick=async()=>{const b=$("nuGo");b.disabled=true;const r=await acao("pecasCriar",{ferramenta:$("nuTool").value,kit:$("nuKit").value,qtd:+$("nuQtd").value||1});
    if(r){toast(`Cadastrado: ${r.codigos[0]}${r.codigos.length>1?" a "+r.codigos[r.codigos.length-1]:""}. Gere as etiquetas pelo intervalo de códigos.`,5000);$("lbWhich").value="range";$("lbRange").hidden=false;$("lbFrom").value=r.codigos[0];$("lbTo").value=r.codigos[r.codigos.length-1];info();}else b.disabled=false;};
  $("uKitF").onchange=e=>{S.uKit=e.target.value;render();};
  const filt=()=>{const q=S.uq.trim().toLowerCase();document.querySelectorAll("#uRows tr[data-u]").forEach(tr=>tr.hidden=!!q&&!tr.dataset.q.includes(q));};
  $("uSearch").oninput=e=>{S.uq=e.target.value;filt();};filt();
  $("uRows").addEventListener("click",async e=>{const tr=e.target.closest("tr[data-u]");if(!tr)return;
    if(e.target.closest("[data-uficha]")){S.uOpen=tr.dataset.u;render();window.scrollTo({top:0,behavior:"smooth"});return;}
    if(e.target.closest("[data-usave]")){const v={codigo:tr.dataset.u};tr.querySelectorAll("[data-f]").forEach(i=>v[i.dataset.f]=i.value);await acao("pecaSalvar",{peca:v},`${tr.dataset.u} salva.`);}});
};

/* ---------- cadastro: kits, ferramentas e técnicos ---------- */
function vCadastro(){
  const ts=D.tecnicos;
  const inativas=D.ferramentas.filter(t=>!t.ativa).length;
  const tools=D.ferramentas.filter(t=>t.ativa||S.verInativas).sort((a,b)=>(a.ativa===b.ativa?0:a.ativa?-1:1)||(a.grupo>b.grupo?1:a.grupo<b.grupo?-1:(a.item||999)-(b.item||999)));
  return `<div class="stack"><div><h2>Cadastro</h2><p class="lead">Técnicos, kits e as ferramentas cadastradas. Na coluna Patrimônio (🏷) você cadastra o número de patrimônio de cada peça; na coluna Situação por foto (📷) vê cada peça com a foto de cadastro e a última foto. Clique no quadrado da coluna Foto para cadastrar a foto de cada ferramenta; marque "Exige foto" nas que o técnico deve fotografar em toda conferência e clique em Salvar na linha.</p></div>
  <details class="card"><summary style="cursor:pointer;font-weight:700">Opções avançadas: refazer a lista inteira do zero</summary>
   <div class="stack" style="margin-top:10px"><div class="banner">⚠ Esta opção <b>substitui a lista de todos os kits</b>. Para acrescentar ou tirar ferramentas de um kit, use o botão 🧰 do kit (em Kits, abaixo).</div>
   <div class="row"><span class="spacer"></span><a class="btn small" href="nova-lista.html">${D.rascunho?"Continuar a lista nova":"Começar lista nova"}</a></div>
   <p class="mini" style="margin:0">Monte a lista nova kit por kit (nome do kit, ferramentas com foto, quantidade e nº de controle da etiqueta definido por você). Enquanto não publicar, os técnicos continuam com a lista atual.${D.rascunho?` <b>Lista nova em andamento:</b> ${D.rascunho.kits} kit(s), ${D.rascunho.itens} item(ns), salva em ${fmtDate(D.rascunho.atualizado_em)}.`:""}${D.listaPublicada?` Última lista publicada em ${fmtDate(D.listaPublicada)}.`:""}</p></div></details>
  <div class="card stack"><div class="row"><h3>Técnicos (usuários do app)</h3><span class="spacer"></span><a class="btn small" href="../supervisor.html">Cadastrar no Diário de Obra</a></div>
   <p class="mini" style="margin:0">Os técnicos entram com o mesmo usuário e senha do Diário de Obra. Para cadastrar, trocar senha ou desativar, use o Painel do Diário de Obra: vale para os dois aplicativos.</p>
   ${ts.length?`<div class="tablebox"><table><thead><tr><th>Usuário</th><th>Nome</th><th>Situação</th><th></th></tr></thead><tbody id="tecRows">${ts.map(t=>`<tr data-login="${esc(t.login)}"><td><code class="k">${esc(t.login)}</code></td><td>${esc(t.nome)}</td><td>${t.ativo?`<span class="chip c-ok">Ativo</span>`:`<span class="chip c-mute">Desativado</span>`}</td><td></td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Nenhum técnico cadastrado no Diário de Obra.</div>`}</div>
  <div class="card stack"><div class="row"><h3>Kits</h3><span class="spacer"></span><button type="button" class="btn small" id="addKit">Novo kit</button></div>
   <div class="tablebox"><table><thead><tr><th>Kit</th><th>Responsável</th><th>Local / equipe</th><th>Técnicos autorizados</th><th>Situação</th><th>Ferramentas</th><th></th></tr></thead><tbody id="kitRows">
   ${D.kits.map(k=>`<tr data-k="${k.id}"><td><b>${esc(k.nome)}</b></td><td>${esc(k.responsavel||"—")}</td><td>${esc(k.local||"—")}</td><td class="mini">${k.tecnicos.length?esc(k.tecnicos.map(l=>(ts.find(t=>t.login===l)||{}).nome||l).join(", ")):`<span style="color:var(--bad)">Nenhum (ninguém acessa)</span>`}</td><td>${k.ativo?`<span class="chip c-ok">Ativo</span>`:`<span class="chip c-mute">Inativo</span>`}</td><td>${k.ativo?`<button type="button" class="btn small" data-kferr>🧰 ${ferrDoKit(k.id).length} ferramenta${ferrDoKit(k.id).length===1?"":"s"}</button>`:""}</td><td><button type="button" class="btn small" data-edkit>Editar</button></td></tr>`).join("")}
   </tbody></table></div></div>
  <div class="card stack"><div class="row"><h3>Ferramentas (${D.ferramentas.filter(t=>t.ativa).length})</h3><span class="spacer"></span><button type="button" class="btn primary small" id="addToolKit">+ Nova ferramenta para um kit</button><button type="button" class="btn small" id="addTool" title="Item de almoxarifado ou individual (pedido, fora da conferência)">+ Item de almoxarifado</button></div>
   <p class="mini" style="margin:0">Mostra só o que está cadastrado hoje. Para tirar ou pôr ferramentas num kit, use o botão 🧰 do kit (em Kits, acima).${inativas?` <button type="button" class="linkbtn" id="verInat">${S.verInativas?"Esconder":"Mostrar"} ${inativas} ferramenta(s) inativa(s) da lista antiga</button>`:""}</p>
   <div class="tablebox"><table><thead><tr><th>Foto</th><th class="num">Item</th><th>Descrição</th><th>Kits (qtd)</th><th>Grupo</th><th>Situação</th><th title="Número de patrimônio de cada peça desta ferramenta">Patrimônio</th><th title="Situação de cada peça com a foto de cadastro e a última foto">Situação por foto</th><th title="O técnico precisa fotografar cada peça desta ferramenta na conferência">Exige foto</th><th title="Valor unitário, para o custo das faltas e a lista de compras">Valor (R$)</th><th></th></tr></thead><tbody id="toolRows">
   ${tools.map(t=>`<tr data-t="${t.id}"><td style="width:56px"><button type="button" class="cadfoto" data-ftool title="${t.foto?"Ver ou trocar a foto":"Adicionar foto de cadastro"}" aria-label="Foto de ${esc(t.desc)}">${t.foto?(S.arquivos[t.foto]&&S.arquivos[t.foto]!=="x"?`<img src="${S.arquivos[t.foto]}" alt="">`:"🖼"):"＋"}</button></td><td style="width:74px"><input data-f="item" type="number" value="${t.item??""}"></td><td style="min-width:240px"><input data-f="desc" value="${esc(t.desc)}"></td><td style="min-width:130px">${t.grupo==="permanente"?(()=>{const ks=kitsDaFerr(t);return ks.length?ks.map(([k,q])=>`<div class="mini" style="white-space:nowrap"><b>${esc(k.nome)}</b>: ${q}</div>`).join(""):`<span class="mini">sem kit</span>`;})():`<input data-f="qtd" type="number" min="0" value="${t.qtd}" style="width:76px" title="Quantidade padrão">`}</td>
    <td style="width:170px"><select data-f="grupo">${Object.entries(GRUPOS).map(([k,l])=>`<option value="${k}" ${t.grupo===k?"selected":""}>${l}</option>`).join("")}</select></td>
    <td style="width:130px"><select data-f="ativa"><option value="1" ${t.ativa?"selected":""}>Ativa</option><option value="0" ${!t.ativa?"selected":""}>Inativa</option></select></td>
    <td style="width:110px">${(()=>{const ps=D.pecas.filter(p=>p.ferramenta===t.id&&p.situacao!=="baixada"),c=ps.filter(p=>p.patrimonio).length;return ps.length?`<button type="button" class="btn small" data-pat title="Cadastrar o nº de patrimônio das peças">🏷 ${c}/${ps.length}</button>`:`<span class="mini">sem peças</span>`;})()}</td>
    <td style="width:120px">${(()=>{const ps=D.pecas.filter(p=>p.ferramenta===t.id);const ult=ps.map(p=>fotosDaPeca(p.codigo)[0]).concat(ps.length?[]:[fotosDaFerramentaSemPeca(t.id)[0]]).filter(Boolean).sort((a,b)=>b.em.localeCompare(a.em))[0];
      const man=ps.filter(p=>p.situacao==="manutencao").length,bx=ps.filter(p=>p.situacao==="baixada").length;
      return `<button type="button" class="btn small" data-sitfoto title="Ver a situação de cada peça por foto">📷 ${ult?dataCurta(ult.em):"ver"}</button>${man||bx?`<div class="mini" style="margin-top:3px">${man?`<span style="color:var(--warn)">${man} em manutenção</span>`:""}${man&&bx?" · ":""}${bx?`${bx} baixada${bx>1?"s":""}`:""}</div>`:""}`;})()}</td>
    <td style="width:90px;text-align:center"><input type="checkbox" data-exige ${t.exigeFoto?"checked":""} aria-label="Exige foto na conferência" style="width:20px;height:20px"></td>
    <td style="width:104px"><input data-f="valor" inputmode="decimal" value="${t.valor?String(t.valor).replace(".",","):""}" placeholder="0,00" style="width:92px"></td>
    <td style="white-space:nowrap"><button type="button" class="btn small" data-savet>Salvar</button> <button type="button" class="btn small bad" data-delt>Excluir</button></td></tr>`).join("")}
   </tbody></table></div></div></div>`;
}
function abrirModal(html){$("modal-box").innerHTML=html;$("modal").hidden=false;}
function fecharModal(){$("modal").hidden=true;$("modal-box").innerHTML="";}
$("modal").addEventListener("click",e=>{if(e.target.id==="modal"||e.target.closest("[data-fechar]"))fecharModal();});
function formTec(t){
  abrirModal(`<h3>${t?"Editar técnico":"Novo técnico"}</h3><form id="fTec" class="stack" style="gap:12px">
   <label class="field">Usuário (letras minúsculas, números, ponto ou hífen)<input id="tLogin" value="${esc(t?t.login:"")}" autocapitalize="none" spellcheck="false" placeholder="joao.silva"></label>
   <label class="field">Nome completo (sai nas conferências)<input id="tNome" value="${esc(t?t.nome:"")}"></label>
   <label class="field">${t?"Nova senha (deixe em branco para manter)":"Senha (mínimo 6 caracteres)"}<input id="tSenha" type="text" autocomplete="off"></label>
   <label class="check"><input type="checkbox" id="tAtivo" ${!t||t.ativo?"checked":""}> Ativo (desmarque para bloquear o acesso)</label>
   <div class="msg" id="tMsg"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span><button type="submit" class="btn primary">Salvar</button></div></form>
   <p class="mini" style="margin:0">Passe o usuário e a senha ao técnico em particular, junto com o endereço do app: instalacao-ectas.github.io/ferramentas</p>`);
  $("fTec").addEventListener("submit",async e=>{e.preventDefault();
    const r=await chamar("usuarioSalvar",{usuario:{login:$("tLogin").value.trim().toLowerCase(),loginOriginal:t?t.login:"",nome:$("tNome").value.trim(),senha:$("tSenha").value,ativo:$("tAtivo").checked}}).catch(err=>({ok:false,erro:err.message}));
    if(!r.ok){$("tMsg").textContent=r.erro;$("tMsg").className="msg err";return;}fecharModal();toast("Técnico salvo.");carregar();});
}
function formKit(k){
  abrirModal(`<h3>${k?"Editar "+esc(k.nome):"Novo kit"}</h3><form id="fKit" class="stack" style="gap:12px">
   <div class="fields"><label class="field">Nome do kit<input id="kNome" value="${esc(k?k.nome:"KIT "+(D.kits.length+1))}"></label><label class="field">Ordem<input id="kOrdem" type="number" value="${k?k.ordem:D.kits.length+1}"></label></div>
   <div class="fields"><label class="field">Responsável<input id="kResp" value="${esc(k?k.responsavel:"")}" placeholder="Nome do técnico"></label><label class="field">Local / equipe<input id="kLocal" value="${esc(k?k.local:"")}"></label></div>
   <div class="field"><span class="label">Técnicos autorizados (só quem estiver marcado acessa o Controle de Ferramentas)</span>
    ${D.tecnicos.filter(t=>t.ativo||(k&&k.tecnicos.includes(t.login))).length?D.tecnicos.filter(t=>t.ativo||(k&&k.tecnicos.includes(t.login))).map(t=>`<label class="check"><input type="checkbox" data-tec="${esc(t.login)}" ${k&&k.tecnicos.includes(t.login)?"checked":""}> ${esc(t.nome)} (${esc(t.login)})</label>`).join(""):`<span class="mini">Cadastre os técnicos no Painel do Diário de Obra.</span>`}</div>
   <label class="check"><input type="checkbox" id="kAtivo" ${!k||k.ativo?"checked":""}> Ativo</label>
   <div class="msg" id="kMsg"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span><button type="submit" class="btn primary">Salvar</button></div></form>`);
  $("fKit").addEventListener("submit",async e=>{e.preventDefault();
    const tec=[...document.querySelectorAll("[data-tec]")].filter(i=>i.checked).map(i=>i.dataset.tec);
    const r=await chamar("kitSalvar",{kit:{id:k?k.id:"",nome:$("kNome").value,ordem:+$("kOrdem").value,responsavel:$("kResp").value,local:$("kLocal").value,tecnicos:tec,ativo:$("kAtivo").checked}}).catch(err=>({ok:false,erro:err.message}));
    if(!r.ok){$("kMsg").textContent=r.erro;$("kMsg").className="msg err";return;}fecharModal();toast("Kit salvo.");carregar();});
}
after.cadastro=()=>{
  const faltam=D.ferramentas.filter(t=>t.foto&&!S.arquivos[t.foto]).map(t=>t.foto);
  if(faltam.length&&!S.miniCarregando){S.miniCarregando=true;(async()=>{for(const id of faltam)await baixarArq(id);S.miniCarregando=false;if(S.tab==="cadastro")render();})();}
  $("addKit").onclick=()=>formKit(null);
  $("kitRows").addEventListener("click",e=>{const b=e.target.closest("[data-edkit]");if(b)formKit(kitById(b.closest("tr").dataset.k));const f=e.target.closest("[data-kferr]");if(f)formKitFerr(f.closest("tr").dataset.k);});
  $("addToolKit").onclick=()=>formNovaFerr({});
  if($("verInat"))$("verInat").onclick=()=>{S.verInativas=!S.verInativas;render();};
  $("addTool").onclick=()=>{const next=Math.max(0,...D.ferramentas.filter(t=>t.ativa&&t.grupo==="almox").map(t=>t.item||0))+1;acao("ferramentaSalvar",{ferramenta:{item:next,desc:"Novo item de almoxarifado",qtd:1,grupo:"almox"}},"Item de almoxarifado adicionado. Edite a descrição e salve.");};
  $("toolRows").addEventListener("click",async e=>{const row=e.target.closest("tr[data-t]");if(!row)return;
    if(e.target.closest("[data-ftool]")){const t=toolById(row.dataset.t);formFoto("ferramenta",t.id,t.desc,t.foto);return;}
    if(e.target.closest("[data-pat]")){formPatrimonio(row.dataset.t);return;}
    if(e.target.closest("[data-sitfoto]")){formSituacaoTool(row.dataset.t);return;}
    if(e.target.closest("[data-savet]")){const v={id:row.dataset.t};row.querySelectorAll("[data-f]").forEach(i=>v[i.dataset.f]=i.value.trim());v.ativa=v.ativa==="1";v.exigeFoto=row.querySelector("[data-exige]").checked;v.item=v.item===""?"":Number(v.item);v.qtd=v.qtd===undefined?toolById(row.dataset.t).qtd:Math.max(0,Number(v.qtd)||0);
      if(!v.desc)return toast("Informe a descrição.");await acao("ferramentaSalvar",{ferramenta:v},"Ferramenta salva.");}
    const del=e.target.closest("[data-delt]");if(del){if(del.dataset.c!=="1"){del.dataset.c="1";del.textContent="Confirmar exclusão";return;}await acao("ferramentaExcluir",{id:row.dataset.t},"Ferramenta excluída.");}});
};

/* ---------- valores, lista de compras, WhatsApp, termo em PDF e ficha do técnico ---------- */
const brl=v=>"R$ "+(Number(v)||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const valorOc=o=>((toolById(o.ferramenta)||{}).valor||0)*(Number(o.qtd)||1);
const DESTINOS={"":"Sem providência definida",compra:"Comprar",cobrar:"Cobrar do técnico",reposicao:"Repor do estoque",baixa:"Dar baixa"};
const hojeIso=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const waLink=txt=>"https://wa.me/?text="+encodeURIComponent(txt);
const APP_URL="https://instalacao-ectas.github.io/";
function waEntrega(e){return waLink(`Olá, ${e.tecnico}! O ${e.kit_nome} foi entregue para você${e.local?" ("+e.local+")":""}. Abra o app Controle de Ferramentas, confira as peças e assine para receber: ${APP_URL}`);}
function waPeriodica(e){return waLink(`Olá, ${e.tecnico}! A conferência periódica do ${e.kit_nome} está vencendo. Faça pelo app Controle de Ferramentas: ${APP_URL}`);}
function waDevolucao(e){return waLink(`Olá, ${e.tecnico}! O prazo para devolver o ${e.kit_nome} era ${e.prazo.split("-").reverse().join("/")}. Combine a devolução e registre pelo app Controle de Ferramentas: ${APP_URL}`);}
// lista de compras: faltas e ocorrências em aberto marcadas como "Comprar" (e, se quiser, as sem providência)
function formCompras(incluirSem){
  const os=D.ocorrencias.filter(o=>o.status!=="resolvida"&&(o.destino==="compra"||(incluirSem&&!o.destino)));
  const g={};os.forEach(o=>{const k=o.ferramenta||o.ferramenta_desc;const x=g[k]||(g[k]={desc:o.ferramenta_desc,qtd:0,valor:(toolById(o.ferramenta)||{}).valor||0,kits:new Set(),prazo:""});x.qtd+=Number(o.qtd)||1;if(o.kit_nome)x.kits.add(o.kit_nome);if(o.prazo&&(!x.prazo||o.prazo<x.prazo))x.prazo=o.prazo;});
  const ls=Object.values(g).sort((a,b)=>a.desc.localeCompare(b.desc,"pt")),total=ls.reduce((s,x)=>s+x.qtd*x.valor,0);
  const texto="Lista de compras · Controle de Ferramentas ECTAS · "+new Date().toLocaleDateString("pt-BR")+"\n\n"+ls.map(x=>`- ${x.qtd} x ${x.desc}${x.valor?` (${brl(x.valor)} cada)`:""}${x.prazo?` · até ${x.prazo.split("-").reverse().join("/")}`:""}`).join("\n")+(total?`\n\nTotal estimado: ${brl(total)}`:"");
  abrirModal(`<h3 style="margin:0">Lista de compras</h3>
   <span class="mini">Ocorrências em aberto com a providência <b>Comprar</b>, somadas por ferramenta. Ao comprar e repor, marque a ocorrência como resolvida.</span>
   <label class="check"><input type="checkbox" id="lcSem" ${incluirSem?"checked":""}> Incluir também as ocorrências ainda sem providência definida</label>
   ${ls.length?`<div class="tablebox" style="max-height:50vh;overflow:auto"><table><thead><tr><th>Ferramenta</th><th class="num">Qtd</th><th class="num">Valor unit.</th><th class="num">Total</th><th>Kits</th><th>Prazo</th></tr></thead><tbody>
    ${ls.map(x=>`<tr><td>${esc(x.desc)}</td><td class="num">${x.qtd}</td><td class="num">${x.valor?brl(x.valor):"—"}</td><td class="num">${x.valor?brl(x.qtd*x.valor):"—"}</td><td class="mini">${esc([...x.kits].join(", "))}</td><td>${x.prazo?x.prazo.split("-").reverse().join("/"):""}</td></tr>`).join("")}
    </tbody></table></div><div class="row"><b>Total estimado: ${total?brl(total):"cadastre os valores em Cadastro > Ferramentas"}</b></div>`:`<div class="empty">Nada para comprar agora. Marque “Comprar” nas ocorrências que precisam de compra.</div>`}
   <div class="row" style="gap:6px"><button type="button" class="btn" data-fechar>Fechar</button><span class="spacer"></span>${ls.length?`<button type="button" class="btn" id="lcCopiar">Copiar texto</button><a class="btn" id="lcMail" href="mailto:?subject=${encodeURIComponent("Lista de compras de ferramentas")}&body=${encodeURIComponent(texto)}">Enviar por e-mail</a><button type="button" class="btn primary" id="lcXls">Baixar Excel</button>`:""}</div>`);
  $("lcSem").onchange=e=>formCompras(e.target.checked);
  if(!ls.length)return;
  $("lcCopiar").onclick=async()=>{try{await navigator.clipboard.writeText(texto);toast("Lista copiada. Cole no e-mail ou no WhatsApp do setor de compras.");}catch(e){toast("Não consegui copiar. Use Baixar Excel.");}};
  $("lcXls").onclick=async()=>{try{await carregarLib("../lib/xlsx.full.min.js","XLSX");const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(ls.map(x=>({"Ferramenta":x.desc,"Quantidade":x.qtd,"Valor unitário (R$)":x.valor||"","Total (R$)":x.valor?x.qtd*x.valor:"","Kits":[...x.kits].join(", "),"Prazo":x.prazo?x.prazo.split("-").reverse().join("/"):""}))),"Compras");
    baixar(new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})]),`lista-de-compras-${hoje()}.xlsx`);}catch(e){toast(e.message);}};
}
// termo de responsabilidade: lista do que o técnico recebeu, pendências conhecidas e a assinatura dele
async function imagemDataUrl(src){const r=await fetch(src);const b=await r.blob();return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b);});}
async function termoPdf(e){
  const c=confByUid(e.conf_receb);if(!c)throw new Error("O técnico ainda não conferiu e recebeu este kit no app.");
  await carregarLib("../lib/jspdf.umd.min.js","jspdf");
  if(c.assinatura&&!S.arquivos[c.assinatura])await baixarArq(c.assinatura);
  const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"}),W=210,M=16;let y=16;
  try{const logo=await imagemDataUrl("../logo.png");doc.addImage(logo,"PNG",M,y-4,34,12);}catch(x){}
  doc.setFont("helvetica","bold");doc.setFontSize(15);doc.setTextColor(0,43,73);doc.text("Termo de responsabilidade de ferramentas",W-M,y+3,{align:"right"});
  y+=14;doc.setDrawColor(0,115,168);doc.setLineWidth(.8);doc.line(M,y,W-M,y);y+=8;
  doc.setTextColor(20,20,20);doc.setFontSize(10.5);
  const lin=(r,v)=>{doc.setFont("helvetica","bold");doc.text(r,M,y);doc.setFont("helvetica","normal");doc.text(doc.splitTextToSize(String(v||"—"),W-2*M-38),M+38,y);y+=6;};
  lin("Kit:",e.kit_nome);lin("Técnico:",e.tecnico);lin("Obra / local:",e.local||c.local);lin("Entregue em:",fmtDate(e.entregue_em)+(e.entregue_por&&e.entregue_por!=="Supervisor"?" ("+e.entregue_por+")":""));
  lin("Recebido em:",fmtDate(c.criado_em));if(e.prazo)lin("Devolver até:",e.prazo.split("-").reverse().join("/"));
  y+=3;doc.setFont("helvetica","bold");doc.setFillColor(0,43,73);doc.setTextColor(255,255,255);doc.rect(M,y-4.5,W-2*M,7,"F");
  doc.text("Ferramenta",M+2,y);doc.text("Qtd",M+112,y);doc.text("Nº de controle",M+124,y);doc.text("Estado",W-M-2,y,{align:"right"});y+=6;
  doc.setTextColor(20,20,20);doc.setFont("helvetica","normal");doc.setFontSize(9.5);
  const its=itensConf(c);let z=0;
  for(const {t,it} of its){const cods=Object.entries(c.pecas||{}).filter(([k,v])=>(pecaBy(k)||{}).ferramenta===t.id&&v!=="falta").map(([k])=>k).join(", ");
    const nome=doc.splitTextToSize(t.desc,104),cl=doc.splitTextToSize(cods||"—",44),h=Math.max(nome.length,cl.length)*4.4+1.6;
    if(y+h>270){doc.addPage();y=18;}
    if(z++%2){doc.setFillColor(242,245,248);doc.rect(M,y-4,W-2*M,h,"F");}
    doc.text(nome,M+2,y);doc.text(String(it.q),M+112,y);doc.text(cl,M+124,y);doc.text(it.q===0?"Não recebido":it.s==="ok"?"Conforme":(CONDS[it.s]||it.s),W-M-2,y,{align:"right"});y+=h;}
  doc.setFontSize(10);
  if(e.pendencias&&e.pendencias.length){if(y>240){doc.addPage();y=18;}y+=4;doc.setFont("helvetica","bold");doc.text("Pendências já conhecidas na entrega (não cobradas do técnico):",M,y);y+=5;doc.setFont("helvetica","normal");
    for(const p of e.pendencias){const l=doc.splitTextToSize("• "+p,W-2*M);if(y+l.length*4.5>275){doc.addPage();y=18;}doc.text(l,M,y);y+=l.length*4.5;}}
  if(y>220){doc.addPage();y=18;}y+=6;
  const termo="Declaro que recebi as ferramentas relacionadas acima, conferidas peça por peça, e assumo a responsabilidade pela guarda, conservação e uso adequado, comprometendo-me a devolvê-las nas mesmas condições ou a comunicar imediatamente qualquer perda, dano ou furto pelo aplicativo Controle de Ferramentas.";
  const tl=doc.splitTextToSize(termo,W-2*M);doc.text(tl,M,y);y+=tl.length*5+8;
  const sig=c.assinatura&&S.arquivos[c.assinatura]&&S.arquivos[c.assinatura]!=="x"?S.arquivos[c.assinatura]:"";
  if(sig){try{doc.addImage(sig,"JPEG",M,y,70,24);}catch(x){}}
  y+=26;doc.setDrawColor(60,60,60);doc.setLineWidth(.3);doc.line(M,y,M+80,y);doc.line(W-M-80,y,W-M,y);y+=5;
  doc.text(e.tecnico+" (técnico)",M,y);doc.text("Supervisor",W-M-80,y);y+=5;doc.setFontSize(8.5);doc.setTextColor(96,96,96);
  doc.text("Assinado no aplicativo em "+fmtDate(c.criado_em)+".",M,y);
  doc.text("ECTAS Saneamento · Controle de Ferramentas",W/2,290,{align:"center"});
  return doc.output("datauristring");
}
async function baixarTermo(uid,btn){
  const e=(D.entregas||[]).find(x=>x.uid===uid);if(!e)return;const t=btn?btn.textContent:"";
  try{if(btn){btn.disabled=true;btn.textContent="Gerando…";}
    const uri=await termoPdf(e),b64=uri.split(",")[1];
    const bytes=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));
    baixar(new Blob([bytes],{type:"application/pdf"}),`termo-${e.kit_nome}-${e.tecnico}.pdf`.replace(/[^\w.-]+/g,"-"));
    const r=await chamar("termoSalvar",{uid,pdf:b64});if(r.ok){e.termo=r.termo;toast("Termo baixado e guardado na pasta do Drive.",4000);}else toast(r.erro||"Termo baixado, mas não consegui guardar no Drive.",5000);}
  catch(x){toast(x.message,5000);}finally{if(btn){btn.disabled=false;btn.textContent=t;}}
}
// ficha do técnico: kits, conferências, atrasos e faltas
function fichaTecnico(login,nome){
  const ents=(D.entregas||[]).filter(e=>e.login===login||(!e.login&&e.tecnico===nome)).sort((a,b)=>b.entregue_em.localeCompare(a.entregue_em));
  const confs=D.conferencias.filter(c=>c.login===login||(!c.login&&c.tecnico===nome));
  const ocs=D.ocorrencias.filter(o=>o.login===login||(!o.login&&o.tecnico===nome));
  const porTipo=t=>confs.filter(c=>c.tipo===t).length;
  // atrasos: intervalos maiores que o prazo sem conferência enquanto o kit estava com ele
  let atrasos=0,periodos=0;
  for(const e of ents){if(!["com_tecnico","devolucao","fechada"].includes(e.status)||!e.recebido_em)continue;periodos++;
    const fim=e.devolvido_em||e.fechado_em||new Date().toISOString();
    const ds=[e.recebido_em,...confs.filter(c=>c.kit===e.kit&&c.criado_em>e.recebido_em&&c.criado_em<=fim).map(c=>c.criado_em).sort(),fim];
    for(let i=1;i<ds.length;i++)if((new Date(ds[i])-new Date(ds[i-1]))/864e5>D.prazo)atrasos++;}
  const faltas=ocs.filter(o=>o.tipo==="Falta na devolução"),abertas=ocs.filter(o=>o.status!=="resolvida");
  const valorFaltas=faltas.reduce((s,o)=>s+valorOc(o),0),valorAbertas=abertas.reduce((s,o)=>s+valorOc(o),0);
  const agora=ents.filter(e=>ENT_ABERTAS.includes(e.status));
  return `<div class="stack" style="gap:10px"><h3 style="margin:0">Ficha do técnico · ${esc(nome)}</h3>
   <div class="kpis"><div class="kpi"><span class="label">Kits com ele agora</span><b>${agora.length}</b></div><div class="kpi"><span class="label">Entregas recebidas</span><b>${periodos}</b></div>
    <div class="kpi"><span class="label">Conferências</span><b>${confs.length}</b></div><div class="kpi ${atrasos?"alert":""}"><span class="label">Periódicas atrasadas</span><b>${atrasos}</b></div>
    <div class="kpi ${faltas.length?"alert":""}"><span class="label">Faltas na devolução</span><b>${faltas.length}</b></div><div class="kpi ${abertas.length?"alert":""}"><span class="label">Ocorrências em aberto</span><b>${abertas.length}</b></div></div>
   <div class="mini">Retiradas: <b>${porTipo("Retirada do kit")}</b> · periódicas: <b>${porTipo("Conferência periódica")}</b> · devoluções: <b>${porTipo("Devolução do kit")}</b>${valorFaltas?` · valor das faltas na devolução: <b>${brl(valorFaltas)}</b>`:""}${valorAbertas?` · em aberto: <b>${brl(valorAbertas)}</b>`:""}</div>
   ${agora.length?`<div class="mini"><b>Com ele agora:</b> ${agora.map(e=>`${esc(e.kit_nome)} (desde ${fmtDia(e.recebido_em||e.entregue_em)})`).join(", ")}</div>`:""}
   <div class="tablebox" style="max-height:40vh;overflow:auto"><table><thead><tr><th>Kit</th><th>Entregue</th><th>Recebido</th><th>Devolvido</th><th>Situação</th><th></th></tr></thead><tbody>
    ${ents.slice(0,30).map(e=>`<tr><td>${esc(e.kit_nome)}</td><td>${fmtDia(e.entregue_em)}</td><td>${fmtDia(e.recebido_em)}</td><td>${fmtDia(e.devolvido_em||e.fechado_em)}</td><td class="mini">${{aguardando:"Aguardando recebimento",com_tecnico:"Com ele",devolucao:"Devolução a receber",fechada:"Encerrada",cancelada:"Cancelada"}[e.status]||e.status}</td><td>${e.conf_receb?`<button type="button" class="btn small" data-termo="${esc(e.uid)}">Termo PDF</button>`:""}</td></tr>`).join("")||`<tr><td colspan="6" class="mini">Nenhuma entrega registrada ainda.</td></tr>`}
   </tbody></table></div>
   ${ocs.length?`<b>Ocorrências</b><ul class="diffs" style="margin:0">${ocs.slice().sort((a,b)=>b.criado_em.localeCompare(a.criado_em)).slice(0,12).map(o=>`<li>${fmtDia(o.criado_em)} · ${esc(o.tipo)} · ${esc(o.ferramenta_desc)}${o.qtd>1?" ×"+o.qtd:""} · ${(ST_OC[o.status]||ST_OC.aberta)[0]}${o.destino?" · "+DESTINOS[o.destino]:""}</li>`).join("")}</ul>`:""}</div>`;
}
function formFicha(login){
  const ts=[...new Map([...D.tecnicos.map(t=>[t.login,t.nome]),...(D.entregas||[]).map(e=>[e.login,e.tecnico]),...D.conferencias.filter(c=>c.login).map(c=>[c.login,c.tecnico])]).entries()].sort((a,b)=>a[1].localeCompare(b[1],"pt"));
  if(!login&&ts.length)login=ts[0][0];const nome=(ts.find(t=>t[0]===login)||[login,login])[1];
  abrirModal(`<div class="row"><label class="field" style="max-width:320px">Técnico<select id="fiTec">${ts.map(([l,n])=>`<option value="${esc(l)}" ${l===login?"selected":""}>${esc(n)}</option>`).join("")}</select></label><span class="spacer"></span><button type="button" class="btn small" data-fechar>Fechar</button></div>
   ${ts.length?fichaTecnico(login,nome):`<div class="empty">Nenhum técnico ainda.</div>`}`);
  $("fiTec").onchange=e=>formFicha(e.target.value);
  document.querySelectorAll("#modal [data-termo]").forEach(b=>b.onclick=()=>baixarTermo(b.dataset.termo,b));
}

/* ---------- entrega do kit: quadro, entregar, receber devolução e inventário ---------- */
const ENT_ABERTAS=["aguardando","com_tecnico","devolucao"];
const entAberta=kitId=>(D.entregas||[]).filter(e=>e.kit===kitId&&ENT_ABERTAS.includes(e.status)).sort((a,b)=>b.entregue_em.localeCompare(a.entregue_em))[0]||null;
const confByUid=uid=>D.conferencias.find(c=>c.uid===uid)||null;
function situacaoKit(k){const e=entAberta(k.id);return {e,st:e?e.status:"disponivel"};}
function periodicaTxt(k){const c=lastConf(k.id);if(!c)return `<span class="mini" style="color:var(--bad)">Nenhuma conferência ainda</span>`;
  const resta=D.prazo-diasDesde(c.criado_em);return `<span class="mini" style="color:${resta<0?"var(--bad)":resta<=2?"var(--warn)":"inherit"}">Periódica: ${resta<0?`venceu há ${-resta} dia${resta===-1?"":"s"}`:resta===0?"vence hoje":`vence em ${resta} dia${resta===1?"":"s"}`}</span>`;}
function vQuadro(){
  const ks=kitsAtivos().map(k=>({k,...situacaoKit(k)}));
  const col=(st,tit,f)=>{const xs=ks.filter(x=>x.st===st);return `<div class="qcol"><h4>${tit} <span class="mini">(${xs.length})</span></h4>${xs.map(f).join("")||`<span class="mini">Nenhum</span>`}</div>`;};
  const prazoTxt=e=>e.prazo?`<span class="mini" style="color:${e.prazo<new Date().toISOString().slice(0,10)?"var(--bad)":"inherit"}">Devolver até ${e.prazo.split("-").reverse().join("/")}</span>`:"";
  return `<div class="card stack" style="gap:10px"><div class="row"><h3 style="margin:0">Quadro dos kits</h3><span class="spacer"></span><span class="mini">Entrega → recebimento pelo técnico → conferências → devolução → você recebe de volta</span></div>
   <div class="quadro">
   ${col("disponivel","Disponível",x=>`<div class="qkit" data-qk="${x.k.id}"><b>${esc(x.k.nome)}</b><span class="mini">${ferrDoKit(x.k.id).length} ferramentas · ${x.k.tecnicos.length?esc(x.k.tecnicos.length+" técnico(s) autorizado(s)"):`<span style="color:var(--bad)">ninguém autorizado</span>`}</span>${periodicaTxt(x.k)}
     <div class="row" style="gap:6px"><button type="button" class="btn primary small" data-qent>Entregar kit</button><button type="button" class="btn small" data-qinv>Inventário</button></div></div>`)}
   ${col("aguardando","Aguardando recebimento",x=>`<div class="qkit" data-qk="${x.k.id}"><b>${esc(x.k.nome)}</b><span class="mini">Entregue a <b>${esc(x.e.tecnico)}</b> ${agoTxt(x.e.entregue_em)}${x.e.local?" · "+esc(x.e.local):""}</span><span class="mini">Ainda não conferiu e recebeu no app.</span>
     <div class="row" style="gap:6px"><a class="btn small" href="${waEntrega(x.e)}" target="_blank" rel="noopener">📲 Avisar</a><button type="button" class="btn small" data-qcanc data-uid="${esc(x.e.uid)}">Cancelar entrega</button></div></div>`)}
   ${col("com_tecnico","Com técnico",x=>`<div class="qkit" data-qk="${x.k.id}"><b>${esc(x.k.nome)}</b><span class="mini">Com <b>${esc(x.e.tecnico)}</b> desde ${fmtDia(x.e.recebido_em||x.e.entregue_em)}${x.e.local?" · "+esc(x.e.local):""}</span>${/sem entrega/.test(x.e.entregue_por)?`<span class="mini">Retirado pelo técnico, sem entrega no painel.</span>`:""}${periodicaTxt(x.k)}${prazoTxt(x.e)}
     <div class="row" style="gap:6px"><button type="button" class="btn small" data-qtermo data-uid="${esc(x.e.uid)}">Termo PDF</button>${(()=>{const c=lastConf(x.k.id),resta=c?D.prazo-diasDesde(c.criado_em):-1;return resta<=1?`<a class="btn small" href="${waPeriodica(x.e)}" target="_blank" rel="noopener">📲 Cobrar periódica</a>`:"";})()}${x.e.prazo&&x.e.prazo<hojeIso()?`<a class="btn small" href="${waDevolucao(x.e)}" target="_blank" rel="noopener">📲 Cobrar devolução</a>`:""}<button type="button" class="btn small" data-qrec data-uid="${esc(x.e.uid)}" title="Receber o kit de volta mesmo sem a devolução do técnico">Receber kit</button><button type="button" class="btn small" data-qinv>Inventário</button></div></div>`)}
   ${col("devolucao","Devolução a conferir",x=>{const p=linhasDevolucao(x.e).L.length;return `<div class="qkit" data-qk="${x.k.id}"><b>${esc(x.k.nome)}</b><span class="mini">Devolvido por <b>${esc(x.e.tecnico)}</b> ${agoTxt(x.e.devolvido_em)}</span><span class="mini">${p?`<b style="color:var(--bad)">${p} diferença(s) em relação ao recebimento</b>`:"Voltou como foi recebido"}</span>
     <div class="row" style="gap:6px"><button type="button" class="btn primary small" data-qrec data-uid="${esc(x.e.uid)}">Receber devolução</button></div></div>`;})}
   </div></div>`;
}
function formEntregar(kitId){
  const k=kitById(kitId);if(!k)return;
  const tecs=D.tecnicos.filter(t=>t.ativo&&k.tecnicos.includes(t.login));
  const pend=[...D.ocorrencias.filter(o=>o.kit===k.id&&o.status!=="resolvida").map(o=>`${esc(o.ferramenta_desc||"Item")}${o.codigo?" ("+esc(o.codigo)+")":""}: ${esc(o.tipo)}${o.qtd>1?" · "+o.qtd:""}`),
    ...D.pecas.filter(p=>p.kit===k.id&&p.situacao==="manutencao").map(p=>`${esc((toolById(p.ferramenta)||{}).desc||"Peça")} (${esc(p.codigo)}): em manutenção`)];
  const ocupado=l=>{const e=(D.entregas||[]).find(x=>x.login===l&&ENT_ABERTAS.includes(x.status));return e?e.kit_nome:"";};
  abrirModal(`<h3 style="margin:0">Entregar ${esc(k.nome)} ao técnico</h3>
   ${tecs.length?`<div class="fields"><label class="field">Técnico<select id="enTec">${tecs.length>1?`<option value="">Escolha…</option>`:""}${tecs.map(t=>`<option value="${esc(t.login)}">${esc(t.nome)}${ocupado(t.login)?" · já está com "+esc(ocupado(t.login)):""}</option>`).join("")}</select></label>
    <label class="field">Obra / local<input id="enLocal" maxlength="120" value="${esc(k.local||"")}" placeholder="Ex.: ETE Jardim Paulista"></label></div>
   <div class="fields"><label class="field">Devolver até (opcional)<input id="enPrazo" type="date"></label><label class="field">Observação para o técnico<input id="enObs" maxlength="500" placeholder="Ex.: a furadeira voltou da manutenção"></label></div>`
   :`<div class="banner">Ninguém está autorizado neste kit. Marque o técnico em Cadastro &gt; Kits &gt; Editar e volte aqui.</div>`}
   ${pend.length?`<div class="banner info"><b>Pendências conhecidas deste kit (${pend.length})</b>: vão junto na entrega e aparecem para o técnico, para não serem cobradas dele. Não impedem a entrega (compra de ferramenta pode demorar).<ul class="diffs" style="margin-top:6px">${pend.slice(0,12).map(x=>`<li>${x}</li>`).join("")}${pend.length>12?`<li>e mais ${pend.length-12}</li>`:""}</ul></div>`:""}
   <div class="mini">O kit fica <b>aguardando recebimento</b> até o técnico conferir e assinar no app. Enquanto isso, nenhum outro técnico consegue retirar este kit.</div>
   <div class="msg" id="enMsg" role="status"></div>
   <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span>${tecs.length?`<button type="button" class="btn primary" id="enGo">Entregar kit</button>`:""}</div>`);
  if(!tecs.length)return;
  $("enGo").onclick=async()=>{const l=$("enTec").value;if(!l){$("enMsg").className="msg err";$("enMsg").textContent="Escolha o técnico.";return;}
    const t=tecs.find(x=>x.login===l);$("enGo").disabled=true;
    const r=await acao("entregaCriar",{kit:k.id,login:l,tecnico:t?t.nome:l,local:$("enLocal").value.trim(),prazo:$("enPrazo").value,obs:$("enObs").value.trim()},`${k.nome} entregue a ${t?t.nome:l}. Aguardando o recebimento no app.`);
    if(r)fecharModal();else $("enGo").disabled=false;};
}
// linhas para o recebimento da devolução: o que saiu (recebimento) × o que o técnico devolveu
function linhasDevolucao(e){
  const base=confByUid(e.conf_receb)||confsOrd().find(c=>c.kit===e.kit&&c.tipo==="Retirada do kit"&&c.criado_em<=(e.devolvido_em||"9"))||null;
  const dev=confByUid(e.conf_dev);const L=[];
  const ids=[...new Set([...Object.keys((base&&base.itens)||{}),...Object.keys((dev&&dev.itens)||{})])];
  const ferrIds=ids.length?ids:ferrDoKit(e.kit).map(t=>t.id);
  for(const id of ferrIds){const t=toolById(id);if(!t)continue;const bi=base&&base.itens[id],di=dev&&dev.itens[id];
    const saiu=bi?bi.q:qtdNoKit(t,e.kit);const cods=Object.entries((dev||base||{}).pecas||{}).filter(([c])=>(pecaBy(c)||{}).ferramenta===id);
    if(!dev){L.push({t,codigo:"",saiu,devolveu:"—",estado:"",opts:[["voltou","Voltou"],["faltou","Não voltou (vira ocorrência)"]],def:"voltou",qtd:1,todos:true});continue;}
    if(cods.length){for(const [c,v] of cods){if(v==="ok"||v==="man")continue;
        // peça que já faltava (ou já estava danificada) quando o técnico recebeu não é cobrada dele
        const vb=base&&base.pecas?base.pecas[c]:"ok";if(vb==="falta"||(vb==="dan"&&v==="dan"))continue;
        L.push({t,codigo:c,saiu:1,devolveu:v==="falta"?0:1,estado:CONDS[v]||v,opts:v==="dan"?[["manutencao","Mandar para manutenção"],["voltou","Está boa"],["faltou","Não voltou (vira ocorrência)"]]:[["faltou","Não voltou (vira ocorrência)"],["voltou","Voltou (o técnico não leu)"]],def:v==="dan"?"manutencao":"faltou",qtd:1});}
      continue;}
    if(di&&(di.q<saiu||di.s!=="ok"))L.push({t,codigo:"",saiu,devolveu:di.q,estado:CONDS[di.s]||di.s,opts:[["faltou",`Faltou ${Math.max(1,saiu-di.q)} (vira ocorrência)`],["voltou","Voltou tudo"]],def:di.q<saiu?"faltou":"voltou",qtd:Math.max(1,saiu-di.q)});}
  return {base,dev,L};
}
function formReceberDev(uid){
  const e=(D.entregas||[]).find(x=>x.uid===uid);if(!e)return;const {base,dev,L}=linhasDevolucao(e);
  abrirModal(`<h3 style="margin:0">${dev?"Receber devolução":"Receber kit de volta"} · ${esc(e.kit_nome)}</h3>
   <span class="mini">${dev?`Devolvido por ${esc(e.tecnico)} em ${fmtDate(dev.criado_em)}`:`${esc(e.tecnico)} não registrou a devolução no app. Confira o kit e marque o que não voltou.`}${base?` · comparação com o recebimento de ${fmtDate(base.criado_em)}`:""}</span>
   ${L.length?`<div class="tablebox" style="max-height:55vh;overflow:auto"><table><thead><tr><th>Ferramenta</th><th class="num">Saiu</th><th class="num">Devolveu</th><th>Você confere</th></tr></thead><tbody id="rdRows">
    ${L.map((x,i)=>`<tr data-i="${i}"><td>${esc(x.t.desc)}${x.codigo?` <code class="k">${esc(x.codigo)}</code>`:""}</td><td class="num">${x.saiu}</td><td class="num"${x.devolveu===0||(typeof x.devolveu==="number"&&x.devolveu<x.saiu)?' style="color:var(--bad);font-weight:800"':""}>${x.devolveu}${x.estado&&x.estado!=="Conforme"?" · "+esc(x.estado):""}</td>
     <td><select data-ac>${x.opts.map(([v,l])=>`<option value="${v}" ${v===x.def?"selected":""}>${l}</option>`).join("")}</select></td></tr>`).join("")}
    ${dev?`<tr><td class="mini" colspan="4">O restante voltou sem diferença.</td></tr>`:""}</tbody></table></div>`:`<div class="mini" style="color:#1F7A4D;font-weight:700">✓ Voltou tudo o que o técnico recebeu. O que já faltava no recebimento não é cobrado dele.</div>`}
   <label class="field">Observação<input id="rdObs" maxlength="300" placeholder="Ex.: a trena ficou na obra, técnico vai trazer"></label>
   <div class="mini">O que não voltou vira ocorrência aberta em nome de ${esc(e.tecnico)}: dá para resolver depois (reposição, compra ou baixa), sem travar a próxima entrega. O kit volta para <b>Disponível</b>.</div>
   <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span><button type="button" class="btn primary" id="rdGo">Confirmar recebimento</button></div>`);
  $("rdGo").onclick=async()=>{const itens=[...document.querySelectorAll("#rdRows tr[data-i]")].map(tr=>{const x=L[+tr.dataset.i];return {ferramenta:x.t.id,codigo:x.codigo,acao:tr.querySelector("[data-ac]").value,qtd:x.qtd};}).filter(i=>i.acao!=="voltou");
    $("rdGo").disabled=true;const r=await acao("entregaFechar",{uid:e.uid,itens,obs:$("rdObs").value.trim()},"Kit recebido de volta. Está disponível para nova entrega.");
    if(r){fecharModal();if(r.faltas)toast(`${r.faltas} falta(s) viraram ocorrência.`,4500);}else $("rdGo").disabled=false;};
}
// inventário do supervisor: confere o kit sem o técnico (auditoria)
function formInventario(kitId){
  const k=kitById(kitId);if(!k)return;const ts=ferrDoKit(kitId);const ok={};
  const draw=()=>{const ps=ts.flatMap(t=>pecasNoKit(t.id,kitId).map(p=>({t,p})));const n=ps.filter(x=>ok[x.p.codigo]).length;
    abrirModal(`<h3 style="margin:0">Inventário do supervisor · ${esc(k.nome)}</h3>
     <span class="mini">Confira o kit pessoalmente. Leia as etiquetas com a câmera ou marque na lista. Fica no histórico como "Inventário do supervisor".</span>
     <div class="row" style="gap:8px"><button type="button" class="btn primary" id="ivLer">📷 Ler etiquetas</button><span class="mini"><b>${n}</b> de ${ps.length} peças com etiqueta</span></div>
     <div class="tablebox" style="max-height:52vh;overflow:auto"><table><thead><tr><th>Ferramenta</th><th>Peças / quantidade</th></tr></thead><tbody>
     ${ts.map(t=>{const us=pecasNoKit(t.id,kitId);return `<tr><td>${esc(t.desc)}</td><td>${us.length?us.map(p=>`<label class="row" style="display:inline-flex;gap:4px;margin:2px 8px 2px 0"><input type="checkbox" data-iv="${esc(p.codigo)}" ${ok[p.codigo]?"checked":""}><code class="k">${esc(p.codigo)}</code></label>`).join(""):`<input type="number" min="0" data-ivq="${t.id}" value="${ok["q:"+t.id]??qtdNoKit(t,kitId)}" style="width:70px"> de ${qtdNoKit(t,kitId)}`}</td></tr>`;}).join("")}
     </tbody></table></div>
     <label class="field">Observação<input id="ivObs" maxlength="500" value="${esc(ok.obs||"")}"></label>
     <div class="row"><button type="button" class="btn" data-fechar>Cancelar</button><span class="spacer"></span><button type="button" class="btn primary" id="ivGo">Salvar inventário</button></div>`);
    document.querySelectorAll("[data-iv]").forEach(c=>c.onchange=()=>{ok[c.dataset.iv]=c.checked;});
    document.querySelectorAll("[data-ivq]").forEach(i=>i.oninput=()=>{ok["q:"+i.dataset.ivq]=Math.max(0,+i.value||0);});
    $("ivObs").oninput=e=>ok.obs=e.target.value;
    $("ivLer").onclick=async()=>{for(;;){const x=await lerCodigo("Leia a etiqueta (Fechar para terminar)");if(!x)break;const c=normCode(x),p=pecaBy(c);
      if(!p){toast(`${c}: etiqueta não cadastrada.`);continue;}if(p.kit!==kitId){toast(`${c} é de outro kit (${kitName(p.kit)||"sem kit"}).`,3500);continue;}ok[c]=true;toast(`✓ ${c} · ${(toolById(p.ferramenta)||{}).desc||""}`);}draw();};
    $("ivGo").onclick=async()=>{const itens={},pecas={};let lidas=0,esp=0,pend=0;
      for(const t of ts){const us=pecasNoKit(t.id,kitId);
        if(us.length){let q=0;us.forEach(p=>{pecas[p.codigo]=ok[p.codigo]?"ok":"falta";if(ok[p.codigo]){q++;lidas++;}esp++;});itens[t.id]={q,s:q<us.length?"falta":"ok",e:us.length};}
        else{const e=qtdNoKit(t,kitId),q=ok["q:"+t.id]??e;itens[t.id]={q,s:q<e?"falta":"ok",e};}
        if(itens[t.id].s!=="ok")pend++;}
      $("ivGo").disabled=true;const r=await acao("inventarioSalvar",{kit:kitId,itens,pecas,lidas,esperadas:esp,pendencias:pend,obs:ok.obs||""},pend?`Inventário salvo com ${pend} pendência(s).`:"Inventário salvo: kit completo.");
      if(r)fecharModal();else $("ivGo").disabled=false;};};
  draw();
}
after.painel=()=>{const q=$("quadroKits");if(!q)return;
  q.onclick=async e=>{const card=e.target.closest("[data-qk]");if(!card)return;const kid=card.dataset.qk;
    if(e.target.closest("[data-qent]"))return formEntregar(kid);
    if(e.target.closest("[data-qinv]"))return formInventario(kid);
    const rec=e.target.closest("[data-qrec]");if(rec)return formReceberDev(rec.dataset.uid);
    const tm=e.target.closest("[data-qtermo]");if(tm)return baixarTermo(tm.dataset.uid,tm);
    const cc=e.target.closest("[data-qcanc]");if(cc){if(cc.dataset.c!=="1"){cc.dataset.c="1";cc.textContent="Confirmar cancelamento";return;}cc.disabled=true;await acao("entregaCancelar",{uid:cc.dataset.uid},"Entrega cancelada. O kit voltou para Disponível.");}};
};

/* ---------- ferramentas de cada kit: ver, adicionar e remover ---------- */
// peças com etiqueta da ferramenta no kit (não baixadas)
const pecasNoKit=(toolId,kitId)=>D.pecas.filter(p=>p.ferramenta===toolId&&p.kit===kitId&&p.situacao!=="baixada").sort((a,b)=>a.codigo.localeCompare(b.codigo));
// quantidade da ferramenta no kit: peças com etiqueta, ou a quantidade "só contagem"
const qtdNoKit=(t,kitId)=>pecasNoKit(t.id,kitId).length||(t.qtdKits?(+t.qtdKits[kitId]||0):0);
const ferrDoKit=kitId=>perm().filter(t=>qtdNoKit(t,kitId)>0);
function kitsDaFerr(t){return kitsAtivos().map(k=>[k,qtdNoKit(t,k.id)]).filter(([,q])=>q>0);}
function formKitFerr(kitId){
  const k=kitById(kitId);if(!k)return;const ts=ferrDoKit(kitId),ids=[];
  const img=id=>{if(id&&!S.arquivos[id])ids.push(id);return id&&S.arquivos[id]&&S.arquivos[id]!=="x"?`<img src="${S.arquivos[id]}" alt="">`:"🖼";};
  abrirModal(`<div class="row"><h3 style="margin:0">Ferramentas do ${esc(k.nome)}</h3><span class="spacer"></span><button type="button" class="btn small" data-fechar>Fechar</button></div>
   <p class="mini" style="margin:0">${ts.length} ferramenta(s). Remover tira a ferramenta (ou só uma peça) deste kit: as peças continuam cadastradas, “sem kit”, e podem ir para outro kit pela ficha da peça. A conferência do técnico passa a seguir esta lista na hora.</p>
   <div class="row" style="gap:6px"><button type="button" class="btn primary small" id="kfNova">+ Nova ferramenta</button><button type="button" class="btn small" id="kfExist">+ Ferramenta já cadastrada</button></div>
   <div class="tablebox" style="max-height:60vh;overflow:auto"><table><thead><tr><th>Foto</th><th>Ferramenta</th><th class="num">Qtd</th><th>Nº de controle</th><th></th></tr></thead><tbody id="kfRows">
   ${ts.map(t=>{const ps=pecasNoKit(t.id,kitId);return `<tr data-kt="${t.id}"><td style="width:56px"><span class="cadfoto">${img(t.foto)}</span></td><td style="min-width:180px">${esc(t.desc)}${t.exigeFoto?` <span class="chip c-info" style="font-size:11px">exige foto</span>`:""}</td>
     <td class="num" style="width:90px">${ps.length?ps.length:`<input type="number" min="0" max="999" value="${qtdNoKit(t,kitId)}" data-kq style="width:70px">`}</td>
     <td>${ps.length?ps.map(p=>`<span class="row" style="display:inline-flex;gap:2px;margin:2px 6px 2px 0"><code class="k">${esc(p.codigo)}</code>${ps.length>1?`<button type="button" class="linkbtn" data-kp="${esc(p.codigo)}" title="Tirar só esta peça do kit" style="color:var(--bad);text-decoration:none">✕</button>`:""}</span>`).join(""):`<span class="mini">só contagem</span>`}</td>
     <td style="white-space:nowrap">${ps.length?"":`<button type="button" class="btn small" data-kqs>Salvar</button> `}<button type="button" class="btn small bad" data-krm>Remover</button></td></tr>`;}).join("")||`<tr><td colspan="5" class="mini">Nenhuma ferramenta neste kit ainda.</td></tr>`}
   </tbody></table></div>`);
  $("kfNova").onclick=()=>formNovaFerr({kit:kitId,volta:kitId});
  $("kfExist").onclick=()=>formNovaFerr({kit:kitId,volta:kitId,existente:true});
  $("kfRows").onclick=async e=>{const tr=e.target.closest("tr[data-kt]");if(!tr)return;const t=toolById(tr.dataset.kt);
    const um=e.target.closest("[data-kp]");
    if(um){if(um.dataset.c!=="1"){um.dataset.c="1";um.textContent="tirar?";return;}
      um.disabled=true;const r=await acao("kitFerramentaRemover",{kit:kitId,ferramenta:t.id,codigos:[um.dataset.kp]},`${um.dataset.kp} retirada do ${k.nome}.`);if(r)formKitFerr(kitId);return;}
    if(e.target.closest("[data-kqs]")){const q=Math.max(0,Math.floor(+tr.querySelector("[data-kq]").value||0));const r=await acao("kitFerramentaQtd",{kit:kitId,ferramenta:t.id,qtd:q},q?"Quantidade salva.":`${t.desc} retirada do ${k.nome}.`);if(r)formKitFerr(kitId);return;}
    const rm=e.target.closest("[data-krm]");
    if(rm){const n=pecasNoKit(t.id,kitId).length;if(rm.dataset.c!=="1"){rm.dataset.c="1";rm.textContent=n?`Tirar ${n} peça(s)?`:"Confirmar";return;}
      rm.disabled=true;const r=await acao("kitFerramentaRemover",{kit:kitId,ferramenta:t.id},`${t.desc} retirada do ${k.nome}.`);if(r)formKitFerr(kitId);}};
  const falta=[...new Set(ids)];if(falta.length)(async()=>{for(const id of falta)await baixarArq(id);if(!$("modal").hidden&&$("kfRows"))formKitFerr(kitId);})();
}
// nova ferramenta (ou uma já cadastrada) para um kit: foto, destino (técnico responsável e kit), quantidade e nº de controle
function formNovaFerr(op){
  op=op||{};const F={foto:"",img:"",nums:[""]};
  const ativos=kitsAtivos(),tecs=D.tecnicos.filter(t=>t.ativo);
  const kitsDoTec=l=>ativos.filter(k=>k.tecnicos.includes(l));
  const cat=perm().slice().sort((a,b)=>a.desc.localeCompare(b.desc,"pt"));
  const kIni=op.kit?kitById(op.kit):null,tIni=kIni?(tecs.find(t=>t.nome===kIni.responsavel)||tecs.find(t=>kIni.tecnicos.includes(t.login))):null;
  abrirModal(`<div class="row"><h3 style="margin:0">${op.existente?"Ferramenta já cadastrada para um kit":"Nova ferramenta para um kit"}</h3><span class="spacer"></span><button type="button" class="btn small" id="nfCancel">Cancelar</button></div>
   <div class="nf"><div class="stack" style="gap:6px"><button type="button" class="fotoslot" id="nfFoto"><span>📷<br>Tirar foto<br><b>obrigatória</b></span></button>
     <button type="button" class="linkbtn" id="nfArqBtn" style="font-size:12px">🖼 escolher arquivo</button>
     <input type="file" accept="image/*" capture="environment" id="nfIn" hidden><input type="file" accept="image/*" id="nfArq" hidden></div>
    <div class="stack" style="gap:12px">
     ${op.existente?`<label class="field">Ferramenta<select id="nfTool"><option value="">Escolha…</option>${cat.map(t=>`<option value="${t.id}">${esc(t.desc)}</option>`).join("")}</select></label>`
       :`<label class="field">Nome da ferramenta<input id="nfNome" list="nfCat" maxlength="160" placeholder="Ex.: Alicate Amperímetro"></label><datalist id="nfCat">${cat.map(t=>`<option value="${esc(t.desc)}">`).join("")}</datalist>`}
     <div class="mini" id="nfAviso" hidden></div>
     <div class="nf-sec">Destino</div>
     <div class="fields"><label class="field">Técnico responsável<select id="nfTec"><option value="">Escolha o técnico</option>${tecs.map(t=>`<option value="${esc(t.login)}">${esc(t.nome)}</option>`).join("")}</select></label>
      <label class="field">Kit<select id="nfKit"></select></label></div>
     <div class="mini" id="nfKitInfo"></div>
     <div class="nf-sec">Quantidade e controle</div>
     <label class="field" style="max-width:120px">Quantidade<input id="nfQtd" type="number" min="1" max="99" value="1" inputmode="numeric"></label>
     <div class="nf-opcoes"><label class="nf-opcao"><input type="radio" name="nfTipo" value="qr" checked><span><b>Etiqueta QR</b><br><span class="mini">Cada unidade com seu nº de controle, conferida peça por peça.</span></span></label>
      <label class="nf-opcao"><input type="radio" name="nfTipo" value="cont"><span><b>Só contagem</b><br><span class="mini">Itens pequenos ou de consumo, conferidos pela quantidade.</span></span></label></div>
     <div class="field" id="nfNumBox"><span>Nº de controle da etiqueta (você define)</span><div class="nf-nums" id="nfNums"></div>
      <div class="row" style="gap:6px"><button type="button" class="btn small" id="nfSeq">Preencher sequência</button><button type="button" class="btn small" id="nfLer">📷 Ler etiqueta colada</button></div></div>
     <label class="check"><input type="checkbox" id="nfExige"> Exigir foto desta ferramenta em toda conferência</label>
    </div></div>
   <div class="nf-destino stack" id="nfResumo" style="gap:6px"></div>
   <div class="msg" id="nfMsg" role="status"></div>
   <div class="row"><span class="mini" id="nfFalta" style="color:var(--bad)"></span><span class="spacer"></span><button type="button" class="btn primary" id="nfSalvar">Cadastrar e destinar ao kit</button></div>`);
  const tipo=()=>document.querySelector('[name=nfTipo]:checked').value;
  const usados=new Set(D.pecas.map(p=>normCode(p.codigo)));
  const normN=v=>String(v||"").toUpperCase().replace(/\s+/g,"");
  const OK=/^[A-Z0-9][A-Z0-9\-\/._]{0,19}$/;
  const proximo=(v,p)=>{const m=String(v).match(/^(.*?)(\d+)(\D*)$/);return m?m[1]+String(+m[2]+p).padStart(m[2].length,"0")+m[3]:"";};
  const ferrSel=()=>{if(op.existente)return toolById($("nfTool").value)||null;const n=$("nfNome").value.trim().replace(/\s+/g," ").toLowerCase();return n?cat.find(t=>t.desc.trim().replace(/\s+/g," ").toLowerCase()===n)||null:null;};
  const kits=()=>{const l=$("nfTec").value,ks=l?kitsDoTec(l):ativos;$("nfKit").innerHTML=(ks.length!==1?`<option value="">Escolha o kit</option>`:"")+ks.map(k=>`<option value="${k.id}">${esc(k.nome)}</option>`).join("");if(ks.length===1)$("nfKit").value=ks[0].id;};
  function nums(){const q=Math.max(1,Math.min(99,+$("nfQtd").value||1));F.nums=F.nums.slice(0,q);while(F.nums.length<q)F.nums.push("");const vistos={};
    $("nfNums").innerHTML=F.nums.map((v,i)=>{const n=normN(v),dup=n&&(usados.has(n)||vistos[n]),bad=n&&!OK.test(n);if(n)vistos[n]=1;
      return `<input data-n="${i}" value="${esc(v)}" maxlength="20" placeholder="${i===0?"Ex.: ELE-045":"Unidade "+(i+1)}" class="${dup||bad?"err":""}" title="${dup?"Este número já está em uso":bad?"Use letras, números, - / . _":""}" autocapitalize="characters" autocomplete="off">`;}).join("");
    $("nfNums").querySelectorAll("[data-n]").forEach(i=>{i.oninput=()=>{F.nums[+i.dataset.n]=normN(i.value);resumo();};i.onchange=()=>{nums();resumo();};});$("nfSeq").hidden=F.nums.length<2;}
  function problemas(){const p=[],t=ferrSel();
    if(op.existente&&!t)p.push("escolha a ferramenta");if(!op.existente&&!$("nfNome").value.trim())p.push("informe o nome");
    if(!F.foto&&!(t&&t.foto))p.push("tire a foto");if(!$("nfKit").value)p.push("escolha o kit");
    if(tipo()==="qr"){const vistos={};let vaz=0,dup=0,bad=0;F.nums.forEach(v=>{const n=normN(v);if(!n)vaz++;else{if(usados.has(n)||vistos[n])dup++;if(!OK.test(n))bad++;vistos[n]=1;}});
      if(vaz)p.push(`defina ${vaz} nº de controle`);if(dup)p.push(`${dup} nº já em uso`);if(bad)p.push(`${bad} nº com caractere inválido`);}
    return p;}
  function resumo(){const k=kitById($("nfKit").value),tec=tecs.find(x=>x.login===$("nfTec").value),t=ferrSel(),nome=t?t.desc:(op.existente?"":$("nfNome").value.trim());
    $("nfAviso").hidden=!t;$("nfAviso").innerHTML=t?`${op.existente?"":`Já existe <b>${esc(t.desc)}</b> no cadastro: as unidades serão somadas a essa ferramenta. `}${t.foto?"A foto de cadastro dela vale; tire outra só se quiser uma foto destas peças.":"Ela ainda não tem foto: tire a foto."}${(()=>{const ks=kitsDaFerr(t);return ks.length?` Hoje está em: ${ks.map(([kk,q])=>esc(kk.nome)+" ("+q+")").join(", ")}.`:"";})()}`:"";
    if(t&&!F.foto&&t.foto){const a=S.arquivos[t.foto];$("nfFoto").innerHTML=a&&a!=="x"?`<img src="${a}" alt="">`:`<span>Foto de cadastro<br>já existe</span>`;$("nfFoto").classList.add("ok");}
    else if(!F.foto){$("nfFoto").innerHTML=`<span>📷<br>Tirar foto<br><b>obrigatória</b></span>`;$("nfFoto").classList.remove("ok");}
    $("nfKitInfo").innerHTML=k?`Técnicos autorizados no kit: <b>${k.tecnicos.length?esc(k.tecnicos.map(l=>(D.tecnicos.find(x=>x.login===l)||{}).nome||l).join(", ")):"nenhum"}</b>${k.responsavel?" · responsável: "+esc(k.responsavel):""}`:($("nfTec").value&&!kitsDoTec($("nfTec").value).length?`<span style="color:var(--bad)">Este técnico não está autorizado em nenhum kit. Autorize em Cadastro &gt; Kits &gt; Editar.</span>`:"");
    $("nfNumBox").hidden=tipo()!=="qr";
    $("nfResumo").innerHTML=k?`<b>Vai entrar no ${esc(k.nome)}${tec?` (${esc(tec.nome)})`:""}</b><span>${esc(nome||"(sem nome)")} · ${F.nums.length} ${F.nums.length>1?"unidades":"unidade"} · ${tipo()==="qr"?`etiquetas: ${F.nums.map(n=>`<code class="k">${esc(normN(n)||"?")}</code>`).join(" ")}`:"só contagem"}${$("nfExige").checked?" · foto em toda conferência":""}</span>
      <span class="mini">A partir de agora, a conferência periódica, a retirada e a devolução deste kit passam a exigir esta ferramenta.</span>`:`<span class="mini">Escolha o técnico responsável ou o kit para ver o destino.</span>`;
    const p=problemas();$("nfFalta").textContent=p.length?"Falta: "+p.join(", ")+".":"";$("nfSalvar").disabled=!!p.length;}
  if(tIni)$("nfTec").value=tIni.login;kits();if(kIni)$("nfKit").value=kIni.id;
  $("nfTec").onchange=()=>{kits();resumo();};
  $("nfKit").onchange=()=>{const k=kitById($("nfKit").value);if(k&&!$("nfTec").value){const t=tecs.find(x=>x.nome===k.responsavel)||tecs.find(x=>k.tecnicos.includes(x.login));if(t){$("nfTec").value=t.login;kits();$("nfKit").value=k.id;}}resumo();};
  (op.existente?$("nfTool"):$("nfNome")).oninput=()=>{const t=ferrSel();if(t&&t.foto&&!S.arquivos[t.foto])baixarArq(t.foto).then(resumo);resumo();};
  if(op.existente)$("nfTool").onchange=$("nfTool").oninput;
  $("nfQtd").oninput=()=>{nums();resumo();};document.querySelectorAll('[name=nfTipo]').forEach(r=>r.onchange=resumo);$("nfExige").onchange=resumo;
  $("nfSeq").onclick=()=>{if(!F.nums[0])return toast("Digite o número da primeira unidade (ex.: ELE-045).");if(!proximo(F.nums[0],1))return toast("O primeiro número precisa terminar em algarismos.");for(let i=1;i<F.nums.length;i++)F.nums[i]=proximo(F.nums[0],i);nums();resumo();};
  $("nfLer").onclick=async()=>{const x=await lerCodigo("Leia a etiqueta já colada na peça");if(!x)return;const v=normN(x);if(F.nums.includes(v))return toast(v+" já está nesta lista.");
    const i=F.nums.findIndex(n=>!n);if(i<0)return toast("Todas as unidades já têm número. Aumente a quantidade.");F.nums[i]=v;nums();resumo();toast(`Unidade ${i+1}: ${v}`);};
  const usarFoto=async f=>{if(!f)return;try{F.img=await encolher(f,1280,.8);F.foto=F.img.split(",")[1];$("nfFoto").innerHTML=`<img src="${F.img}" alt="">`;$("nfFoto").classList.add("ok");resumo();}catch(e){toast("Não consegui usar esta foto.");}};
  $("nfFoto").onclick=()=>{$("nfIn").value="";$("nfIn").click();};$("nfArqBtn").onclick=()=>{$("nfArq").value="";$("nfArq").click();};
  $("nfIn").onchange=e=>usarFoto(e.target.files[0]);$("nfArq").onchange=e=>usarFoto(e.target.files[0]);
  $("nfCancel").onclick=()=>op.volta?formKitFerr(op.volta):fecharModal();
  $("nfSalvar").onclick=async()=>{const b=$("nfSalvar"),t=ferrSel();b.disabled=true;b.textContent="Salvando…";$("nfMsg").className="msg";$("nfMsg").textContent="";
    try{const r=await chamar("kitFerramentaAdicionar",{kit:$("nfKit").value,ferramenta:t?t.id:"",nome:op.existente?"":$("nfNome").value.trim(),tipo:tipo(),qtd:F.nums.length,nums:tipo()==="qr"?F.nums.map(normN):[],foto:F.foto,exigeFoto:$("nfExige").checked});
      if(!r.ok)throw new Error(r.erro||"Não consegui salvar.");
      const k=kitById($("nfKit").value),nome=t?t.desc:$("nfNome").value.trim();await carregar();
      abrirModal(`<h3 style="margin:0">✓ ${esc(nome)} cadastrada no ${esc(k.nome)}</h3>
        <span>${r.codigos.length?`${r.codigos.length} ${r.codigos.length>1?"peças":"peça"}: ${r.codigos.map(c=>`<code class="k">${esc(c)}</code>`).join(" ")}`:`${F.nums.length} ${F.nums.length>1?"unidades":"unidade"} (só contagem)`}. O técnico já vê no app na próxima conferência.</span>
        <div class="row">${r.codigos.length?`<button type="button" class="btn primary" id="nfEtq">Imprimir as etiquetas destas peças</button>`:""}<button type="button" class="btn" id="nfOutra">Cadastrar outra</button><span class="spacer"></span><button type="button" class="btn" id="nfFim">${op.volta?"Voltar ao kit":"Fechar"}</button></div>`);
      if($("nfEtq"))$("nfEtq").onclick=async()=>{try{const us=r.codigos.map(c=>pecaBy(c)).filter(Boolean);baixar(await pdfEtiquetas(us,1),`etiquetas-${r.codigos[0]}.pdf`);}catch(e){toast(e.message);}};
      $("nfOutra").onclick=()=>formNovaFerr({kit:k.id,volta:op.volta,existente:op.existente});$("nfFim").onclick=()=>op.volta?formKitFerr(op.volta):fecharModal();}
    catch(e){$("nfMsg").className="msg err";$("nfMsg").textContent=e.message==="Failed to fetch"?"Sem conexão com a central. Tente de novo.":e.message;b.disabled=false;b.textContent="Cadastrar e destinar ao kit";}};
  nums();resumo();
}

/* ---------- configurações ---------- */
function vConfig(){
  const c=D.config||{},si=D.senhaInfo||{},b=c.backup||{};
  return `<div class="stack"><div><h2>Configurações</h2></div>
  <div class="card stack"><h3>Aviso diário por e-mail</h3><p class="mini" style="margin:0">De segunda a sábado: kits com conferência atrasada, pendências da última conferência, conferências a aprovar e ocorrências abertas.</p>
   <div class="fields"><label class="field">E-mails (separados por vírgula)<input id="cEmails" value="${esc(c.emails||"")}"></label><label class="field">Horário<select id="cHora">${Array.from({length:24},(_,h)=>`<option value="${h}" ${c.hora===h?"selected":""}>${String(h).padStart(2,"0")}:00</option>`).join("")}</select></label></div>
   <div class="row"><span class="chip ${c.ativo?"c-ok":"c-mute"}">${c.ativo?"Ativo":"Desligado"}</span><span class="spacer"></span><button type="button" class="btn" id="cTeste">Enviar teste agora</button><button type="button" class="btn primary" id="cSalvar">Salvar aviso</button></div>
   <p class="mini" style="margin:0"><b>Resumo semanal:</b> toda segunda-feira às 7h, para os mesmos e-mails: onde está cada kit, periódicas vencidas, devoluções atrasadas, movimentação da semana, faltas em aberto por destino e o valor estimado.</p>
   <div class="row"><span class="spacer"></span><button type="button" class="btn" id="cResumo">Enviar resumo semanal de teste</button></div></div>
  <div class="card stack"><h3>Senha do painel</h3><p class="mini" style="margin:0">O painel usa a mesma senha do Painel do Diário de Obra. Para trocar a senha ou o e-mail de recuperação, use as Configurações do Diário de Obra: vale para os dois.</p>
   <div class="row"><span class="spacer"></span><a class="btn" href="../supervisor.html">Abrir o Painel do Diário de Obra</a></div></div>
  <div class="card stack"><h3>Cópia de segurança</h3><p class="mini" style="margin:0">Toda segunda-feira às 3h a planilha é copiada para o Google Drive (ficam as 12 mais recentes). Última cópia: ${b.ultimo?fmtDate(b.ultimo):"ainda não feita"}.</p>
   <div class="row"><span class="chip ${b.ativo?"c-ok":"c-mute"}">${b.ativo?"Automática ligada":"Automática desligada"}</span><span class="spacer"></span>${b.pasta?`<a class="btn" href="${esc(b.pasta)}" target="_blank" rel="noopener">Abrir pasta de cópias</a>`:""}<button type="button" class="btn" id="bAgora">Fazer cópia agora</button></div></div>
  <div class="card stack"><h3>Planilha central</h3><p class="mini" style="margin:0">Todos os dados ficam numa planilha do Google, na conta da central.</p><div class="row"><a class="btn" href="${esc(D.planilha||"#")}" target="_blank" rel="noopener">Abrir planilha</a></div></div></div>`;
}
after.config=()=>{
  $("cSalvar").onclick=()=>acao("configSalvar",{config:{emails:$("cEmails").value,hora:+$("cHora").value}},"Aviso salvo.");
  $("cTeste").onclick=async()=>{try{const r=await chamar("emailTeste");toast(r.ok?"E-mail de teste enviado para "+r.enviado+".":r.erro,5000);}catch(e){toast(e.message);}};
  $("bAgora").onclick=()=>acao("backupAgora",{},"Cópia de segurança feita.");
  $("cResumo").onclick=async()=>{try{const r=await chamar("resumoTeste");toast(r.ok?"Resumo de teste enviado para "+r.enviado+".":r.erro,5000);}catch(e){toast(e.message);}};
};

/* ---------- início ---------- */
try{const s=sessionStorage.getItem("sup-senha")||sessionStorage.getItem("fer-sup-senha");if(s){senha=s;entrar();}}catch(e){}
if(!CENTRAL.url)msg("msg-login","O painel ainda não está ligado à central. Siga o passo a passo de instalação.",true);
})();
