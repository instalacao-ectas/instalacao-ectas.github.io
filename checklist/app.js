/* Checklist de Pré-Instalação ECTAS - app de campo · VERSÃO DE TESTE
   Login do Diário de Obra, verificação final por partes ("Tudo conforme"), N/A e conferência
   das listas de materiais da engenharia. Dados separados do app oficial (chaves "ckt-").
   Funciona sem internet: tudo fica salvo no celular e é enviado à central
   (Google Apps Script, ver central-Code.gs.txt) assim que houver conexão. */
"use strict";
const CENTRAL = window.CENTRAL || { url: "" };
const DIARIO = window.DIARIO || { url: "", chave: "" };
const STATUS = ["Pendente", "Em andamento", "Concluído", "Não aplicável"];
const ROTULO = { "Pendente": "Pendente", "Em andamento": "Em andamento", "Concluído": "Concluído", "Não aplicável": "Não se aplica" };
const PARTES = ["Cliente", "ECTAS", "Terceiro"];
const SITUACOES = ["Em pré-instalação", "Mobilizada", "Instalação concluída", "Suspensa", "Cancelada"];
const ITENS_PADRAO = [["CIV-01", "Civil", "Bases para os tanques (cotas de nível conforme Guia Civil)", "Mobilização", "Guia Civil"], ["CIV-02", "Civil", "Base para os filtros pressurizados conforme Guia Civil", "Mobilização", "Guia Civil"], ["CIV-03", "Civil", "Base dos sopradores", "Mobilização", "Guia Civil"], ["CIV-04", "Civil", "Base das bombas", "Mobilização", "Guia Civil"], ["CIV-05", "Civil", "Base do painel elétrico", "Mobilização", "Guia Civil"], ["CIV-06", "Civil", "Base para a válvula automática dentro da casa de operação", "Mobilização", "Guia Civil"], ["CIV-07", "Civil", "Construção da casa de operação", "Mobilização", "Guia Civil"], ["CIV-08", "Civil", "Suportes de tubulações", "Montagem", "Guia Civil"], ["CIV-09", "Civil", "Concretagem da calha Parshall", "Montagem", "Guia Civil"], ["CIV-10", "Civil", "Bases de escadas", "Montagem", "Guia Civil"], ["CIV-11", "Civil", "Escada do distribuidor de vazão", "Montagem", "Guia Civil"], ["CIV-12", "Civil", "Bacia de contenção dos químicos", "Start-up", "Guia Civil"], ["CIV-13", "Civil", "Demais itens descritos no Guia Civil (detalhar nas observações)", "Montagem", "Guia Civil"], ["ELE-01", "Elétrica", "Disponibilidade de energia elétrica para a equipe de instalação", "Mobilização", ""], ["ELE-02", "Elétrica", "Caixas de passagem elétrica e dutos corrugados enterrados executados", "Montagem", "Projeto elétrico"], ["ELE-03", "Elétrica", "Alimentação elétrica para o painel de comando conforme projeto", "Testes", "Projeto elétrico"], ["MAT-01", "Materiais", "Materiais das listas disponíveis no local", "Mobilização", "Listas de materiais"], ["MAT-02", "Materiais", "Compra do meio filtrante para os filtros", "Montagem", "Lista de materiais"], ["MAT-03", "Materiais", "Itens dos filtros: crepinas superior e inferior e demais conexões", "Montagem", "Lista de materiais"], ["MON-01", "Montagem", "Posicionamento dos tanques", "Mobilização", ""], ["TES-01", "Testes", "Disponibilidade de água para testes (preferencialmente com caminhão-pipa)", "Testes", ""], ["STA-01", "Start-up", "Insumos para start-up", "Start-up", ""], ["SEG-01", "Segurança", "Integração de segurança e documentação de acesso da equipe liberadas", "Mobilização", "Exigências do cliente / NRs"], ["CIV-14", "Civil", "Acesso ao local liberado para caminhão e guindaste", "Mobilização", ""], ["CIV-15", "Civil", "Área para armazenamento de materiais e apoio da equipe", "Mobilização", ""], ["CIV-16", "Civil", "Tubulação de chegada do efluente bruto até o ponto de interligação", "Start-up", "Projeto hidráulico"], ["CIV-17", "Civil", "Ponto de lançamento do efluente tratado executado", "Start-up", "Projeto hidráulico"], ["PLA-01", "Planejamento", "Analise de projetos executivos e 3D", "Mobilização", "Projeto hidráulico"], ["PLA-02", "Planejamento", "Definição de equipe para obra", "Mobilização", ""], ["PLA-03", "Planejamento", "Confirmação do envio dos documentos com RH", "Mobilização", ""], ["PLA-04", "Planejamento", "Solicitação de carro ECTAS ou locação", "Mobilização", ""], ["PLA-05", "Planejamento", "Solicitação de hotel", "Mobilização", ""], ["PLA-06", "Planejamento", "Solicitação de passagem aérea (se aplicável)", "Mobilização", ""], ["PLA-07", "Planejamento", "Solicitação da diária", "Mobilização", ""], ["PLA-08", "Planejamento", "Reunião com a equipe de instalação", "Mobilização", ""], ["PLA-09", "Planejamento", "Reunião de alinhamento com cliente", "Mobilização", ""], ["PLA-10", "Planejamento", "Projetos impressos e placas de identificação", "Mobilização", ""], ["PLA-11", "Planejamento", "Criação do grupo no WhatsApp com as informações da obra", "Mobilização", ""], ["PLA-12", "Planejamento", "Conferencia das ferramentas e equipamentos", "Mobilização", ""]].map(r => ({ codigo: r[0], categoria: r[1], item: r[2], etapa: r[3], referencia: r[4], ativo: true }));

/* ---------- estado salvo no celular ---------- */
const ler = (k, pad) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? pad : v; } catch (e) { return pad; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Memória do celular cheia. Sincronize e libere espaço."); } };
let E = ler("ckt-estado", { obras: {}, itens: null, ultimaSync: null, planilha: "" });   // última cópia da central
let P = ler("ckt-pend", { obras: {}, itens: {}, mat: {} }); if (!P.mat) P.mat = {};                                        // alterações ainda não enviadas
let C = ler("ckt-config", { token: "", autor: "" });
let LK = ler("ckt-obras-link", {});                                                      // obras recebidas por link do supervisor
const salvarLK = () => gravar("ckt-obras-link", LK);
const salvarE = () => gravar("ckt-estado", E), salvarP = () => gravar("ckt-pend", P), salvarC = () => gravar("ckt-config", C);
const UI = { abrirUnica: true, rota: { v: "lista" }, filtro: "ativas", busca: "", filtroItens: "todos", abertos: new Set(), sinc: false, sincMsg: "", sincErro: false, instalar: null };

/* ---------- fotos (IndexedDB) ---------- */
let dbp = null;
function idb() {
  if (!dbp) dbp = new Promise((ok, no) => { const q = indexedDB.open("checklist-ectas-teste", 1); q.onupgradeneeded = () => q.result.createObjectStore("fotos"); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  return dbp;
}
async function fGet(k) { const d = await idb(); return new Promise(ok => { const r = d.transaction("fotos").objectStore("fotos").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); }
async function fPut(k, v) { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction("fotos", "readwrite"); t.objectStore("fotos").put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); }
async function fDel(k) { const d = await idb(); return new Promise(ok => { const t = d.transaction("fotos", "readwrite"); t.objectStore("fotos").delete(k); t.oncomplete = ok; t.onerror = ok; }); }
async function fPendentes() { const d = await idb(); return new Promise(ok => { const out = []; const c = d.transaction("fotos").objectStore("fotos").openCursor();
  c.onsuccess = () => { const cur = c.result; if (!cur) return ok(out); if (String(cur.key).startsWith("l:") && cur.value && cur.value.pendente) out.push({ key: cur.key, ...cur.value }); cur.continue(); }; c.onerror = () => ok(out); }); }

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue;
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); }
  for (const k of kids.flat()) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e; };
const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const fmt = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";
const dias = (a, b) => Math.round((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
function toast(m) { const t = h("div", { class: "toast", role: "status", text: m }); document.body.append(t); setTimeout(() => t.remove(), 2800); }

/* ---------- regras (as mesmas da planilha) ---------- */
const itensAtivos = o => ((o && o.itens && o.itens.length) ? o.itens : (E.itens && E.itens.length ? E.itens : ITENS_PADRAO)).filter(i => i.ativo !== false);
const reg = (o, c) => (o.checklist || {})[c] || {};
const stOf = (o, c) => reg(o, c).status || "Pendente";
function prazo(r) { const s = r.status || "Pendente";
  if (s === "Não aplicável") return null;
  if (s === "Concluído") { if (!r.prev || !r.concl) return null; return r.concl <= r.prev ? { t: "No prazo", c: "p-ok" } : { t: "Concluído com atraso", c: "p-warn" }; }
  if (!r.prev) return { t: "Sem data prevista", c: "p-na" };
  return r.prev < hoje() ? { t: "Atrasado " + dias(hoje(), r.prev) + "d", c: "p-bad" } : { t: "Prazo " + fmt(r.prev), c: "p-na" }; }
function resumo(o) { let apl = 0, conc = 0, pendMob = 0, atras = 0;
  for (const it of itensAtivos(o)) { const r = reg(o, it.codigo), s = r.status || "Pendente";
    if (s !== "Não aplicável") apl++; if (s === "Concluído") conc++;
    if (it.etapa === "Mobilização" && s !== "Concluído" && s !== "Não aplicável") pendMob++;
    if (s !== "Concluído" && s !== "Não aplicável" && r.prev && r.prev < hoje()) atras++; }
  const lib = o.dataRealMob ? { t: "MOBILIZADA", c: "p-mob" } : pendMob === 0 ? { t: "LIBERADA", c: "p-ok" } : { t: "NÃO LIBERADA", c: "p-bad" };
  return { apl, conc, pendMob, atras, pct: apl ? conc / apl : 0, lib }; }

/* obra como o celular a vê: cópia da central + alterações locais ainda não enviadas */
function obraView(id) {
  const base = E.obras[id] || (!CENTRAL.url && LK[id] && LK[id]._cod === C.token ? LK[id] : null), loc = null;
  if (!base && !loc) return null;
  const o = { ...(base || {}), ...(loc || {}), id, checklist: { ...((base || {}).checklist || {}) } };
  for (const p of Object.values(P.itens)) if (p.obra === id) o.checklist[p.cod] = { ...(o.checklist[p.cod] || {}), ...p.dados };
  return o; }
const minhaLK = () => CENTRAL.url ? [] : Object.keys(LK).filter(id => LK[id]._cod === C.token);
const idsObras = () => [...new Set([...Object.keys(E.obras), ...minhaLK()])];
const nPend = () => Object.keys(P.obras).length + Object.keys(P.itens).length + Object.keys(P.mat || {}).length;

/* ---------- alterações ---------- */
function alterarItem(obra, cod, patch) {
  const ov = obraView(obra);
  if (enviado(ov)) { toast("Checklist já enviado ao supervisor. Só muda se ele devolver para correção."); return; }
  const it = itensAtivos(ov).find(i => i.codigo === cod);
  const atual = reg(ov, cod);
  if (it && travadoSup(atual)) { toast(atual.rev === "aceito" ? "Problema já verificado pelo supervisor." : "Problema enviado ao supervisor. Aguarde ele verificar."); return; }
  if (it && travado(ov, it)) { toast("Na correção, só os itens devolvidos pelo supervisor podem ser alterados."); return; }
  const dados = { ...atual, ...patch, em: new Date().toISOString(), por: C.autor || "" };
  if (!("envSup" in patch)) dados.envSup = "";   // mudou o item: precisa enviar de novo
  if (marcadoRev(atual)) dados.rev = "corrigido";
  P.itens[obra + "|" + cod] = { obra, cod, dados }; salvarP(); render(); agendarSync(); }
function alterarObra(id, dados) {
  P.obras[id] = { ...(P.obras[id] || {}), ...dados, id, em: new Date().toISOString(), por: C.autor || "" }; salvarP(); agendarSync(); }

/* ---------- central ---------- */
async function api(corpo) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...corpo, token: C.token }), signal: ctl.signal });
    const j = await r.json();
    if (!j.ok && j.erro === "codigo") { const e = new Error("codigo"); e.codigo = true; throw e; }
    if (!j.ok) throw new Error(j.erro || "erro da central");
    return j;
  } finally { clearTimeout(t); } }
let timerSync = null, deNovo = false;
function agendarSync() { clearTimeout(timerSync); timerSync = setTimeout(sincronizar, 1500); }
function setSync(msg, erro) { UI.sincMsg = msg; UI.sincErro = !!erro; pintarSync(); }
function pintarSync() {
  const el = $("#sync"); if (!el) return; el.className = "sync wrap" + (UI.sincErro ? " erro" : "");
  const n = nPend();
  el.replaceChildren(...[h("span", { text: UI.sincMsg + (CENTRAL.url && n && !UI.sinc ? ` · ${n} a enviar` : "") }),
    CENTRAL.url && !UI.sinc ? h("button", { onclick: () => sincronizar() }, "Sincronizar") : null].filter(Boolean)); }
async function sincronizar() {
  if (!CENTRAL.url) { setSync("Salvo neste celular. Envie o PDF ou o Excel ao supervisor."); return; }
  if (!C.token) return;
  if (UI.sinc) { deNovo = true; return; }
  if (!navigator.onLine) { setSync("Sem internet. As alterações ficam no celular.", true); return; }
  UI.sinc = true; setSync("Sincronizando…");
  try {
    // 1. fotos novas
    for (const f of await fPendentes()) {
      const r = await api({ acao: "foto", obra: f.obra, item: f.cod, b64: f.dataUrl.split(",")[1] });
      await fPut("d:" + r.id, { dataUrl: f.dataUrl }); await fDel(f.key);
      trocarFoto(f.obra, f.cod, f.key, "d:" + r.id);
    }
    // 2. obras
    if (Object.keys(P.obras).length) { P.obras = {}; salvarP(); }   // obras são cadastradas só pelo supervisor
    // 3. itens (fotos ainda não enviadas ficam para a próxima rodada)
    const pi = Object.entries(P.itens).filter(([, v]) => !(v.dados.fotos || []).some(f => f.startsWith("l:")));
    if (pi.length) { await api({ acao: "salvarItens", mudancas: pi.map(([, v]) => v) });
      for (const [k, v] of pi) if (P.itens[k] === v) delete P.itens[k]; salvarP(); }
    // 3b. conferência das listas de materiais
    for (const uid of Object.keys(P.mat || {})) {
      const copia = JSON.parse(JSON.stringify(P.mat[uid] || {}));
      try { await api({ acao: "salvarConferencia", uid, conferencia: copia }); } catch (e) { if (e.codigo) throw e; toast(e.message); continue; }
      // só tira da fila o que foi enviado sem mudar no meio: um toque dado durante o envio não se perde
      const atual = P.mat[uid] || {};
      for (const n of Object.keys(copia)) if (JSON.stringify(atual[n]) === JSON.stringify(copia[n])) delete atual[n];
      if (!Object.keys(atual).length) delete P.mat[uid]; salvarP(); }
    // 4. traz tudo da central
    const r = await api({ acao: "carregar" });
    const obras = {}; for (const o of r.obras || []) obras[o.id] = o;
    const novas = Object.keys(obras).filter(id => E.ultimaSync && !E.obras[id]);
    if (novas.length) toast(novas.length === 1 ? "Nova obra para você: " + novas[0] : novas.length + " obras novas para você");
    E = { obras, itens: (r.itens && r.itens.length) ? r.itens : E.itens, ultimaSync: new Date().toISOString(), planilha: r.planilha || "", hoje: r.hoje || "" }; salvarE();
    setSync("Sincronizado às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    abrirObraUnica();
  } catch (e) {
    if (e.codigo) { C.token = ""; salvarC(); setSync("Sessão encerrada. Entre de novo com o usuário do Diário de Obra.", true); }
    else setSync("Sem conexão com a central. As alterações ficam no celular.", true);
  } finally { UI.sinc = false; pintarSync(); render(); if (deNovo) { deNovo = false; agendarSync(); } } }
function trocarFoto(obra, cod, de, para) {
  const k = obra + "|" + cod;
  if (P.itens[k]) P.itens[k].dados.fotos = (P.itens[k].dados.fotos || []).map(f => f === de ? para : f);
  else { const r = reg(obraView(obra) || {}, cod); if ((r.fotos || []).includes(de)) P.itens[k] = { obra, cod, dados: { ...r, fotos: r.fotos.map(f => f === de ? para : f) } }; }
  salvarP(); }
addEventListener("online", () => sincronizar());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sincronizar(); });
setInterval(() => { if (nPend() || (CENTRAL.url && C.token && document.visibilityState === "visible")) sincronizar(); }, 60000);   // obras novas aparecem sozinhas

/* ---------- navegação ---------- */
function lerHash() { const x = decodeURIComponent(location.hash.slice(1));
  if (x.startsWith("obra-")) return { v: "obra", id: x.slice(5) };
  if (x.startsWith("o=")) { try { localStorage.setItem("ckt-link", x.slice(2)); } catch (e) { } history.replaceState(null, "", location.pathname); setTimeout(processarLink, 0); return { v: "lista" }; }
  if (x === "config") return { v: "config" };
  return { v: "lista" }; }
function ir(hash) { if ((location.hash || "#") === "#" + hash) { UI.rota = lerHash(); render(); } else location.hash = hash; scrollTo(0, 0); }
addEventListener("hashchange", () => { UI.rota = lerHash(); render(); scrollTo(0, 0); });

function topo(titulo, sub, voltar, acoes = []) {
  $("#h-titulo").textContent = titulo; $("#h-sub").textContent = sub || "";
  const b = $("#b-voltar"); b.hidden = voltar == null; b.onclick = () => ir(voltar || "");
  $("#logo-box").hidden = voltar != null;
  document.querySelectorAll(".top .acao").forEach(x => x.remove());
  for (const a of acoes) { a.classList.add("acao"); $(".top").append(a); } }

/* ---------- telas ---------- */
let sujo = false;
function render() {
  const ae = document.activeElement;
  if (ae && ae.id !== "busca" && $("#main").contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== "file") { sujo = true; return; }
  sujo = false; $("#fab").replaceChildren(); pintarSync();
  if (!C.token) return telaEntrada();
  const r = UI.rota;
  if (r.v === "obra") return telaObra(r.id);
  if (r.v === "config") return telaConfig();
  return telaLista(); }
document.addEventListener("focusout", () => setTimeout(() => { if (sujo) render(); }, 0));

/* entrada automática com o login já feito no Diário de Obra (mesmo site) */
let tentouDiario = false;
async function entrarPeloDiario() {
  let sd = null; try { sd = JSON.parse(localStorage.getItem("sessao") || "null"); } catch (e) { }
  if (!sd || !sd.token || !CENTRAL.url || !navigator.onLine) return false;
  try { const r = await fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "loginDiario", tokenDiario: sd.token }) }).then(x => x.json());
    if (!r.ok) return false;
    if (C.usuario !== r.usuario.login) { E = { obras: {}, itens: E.itens, ultimaSync: null, planilha: "" }; salvarE(); }
    C = { token: r.token, autor: r.usuario.nome, usuario: r.usuario.login }; salvarC(); render(); sincronizar(); return true; } catch (e) { return false; } }
function telaEntrada() {
  if (!tentouDiario) { tentouDiario = true; topo("Checklist ECTAS", "Entrando com o login do Diário de Obra…"); $("#main").replaceChildren(h("p", { class: "vazio", text: "Entrando…" }));
    entrarPeloDiario().then(ok => { if (!ok) render(); }); return; }
  topo("Checklist ECTAS", "Entrar com o usuário do Diário de Obra");
  const msg = h("p", { class: "meta", id: "ent-msg" });
  const f = h("form", { class: "card ent", onsubmit: async e => { e.preventDefault();
      const usuario = $("#e-nome").value.trim().toLowerCase(), senha = $("#e-cod").value;
      if (!usuario || !senha) { msg.textContent = "Digite o usuário e a senha do Diário de Obra."; return; }
      if (!navigator.onLine) { msg.textContent = "Sem internet agora. Conecte-se para entrar."; return; }
      msg.textContent = "Entrando…";
      try {
        const rd = await fetch(DIARIO.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "login", usuario, senha, chave: DIARIO.chave }) }).then(x => x.json());
        if (!rd.ok) { msg.textContent = rd.erro || "Usuário ou senha incorretos."; return; }
        const r = await fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "loginDiario", tokenDiario: rd.token }) }).then(x => x.json());
        if (!r.ok) { msg.textContent = r.erro === "sessao_diario" ? "Não consegui confirmar o login. Tente de novo." : (r.erro || "Não consegui entrar."); return; }
        if (C.usuario !== r.usuario.login) { E = { obras: {}, itens: E.itens, ultimaSync: null, planilha: "" }; salvarE(); }
        const destino = UI.rota.v === "obra" ? "obra-" + UI.rota.id : "";
        try { localStorage.setItem("sessao", JSON.stringify({ token: rd.token, usuario: rd.usuario.login, nome: rd.usuario.nome })); } catch (err) { }   // entra também no Diário de Obra
        C = { token: r.token, autor: r.usuario.nome, usuario: r.usuario.login }; salvarC(); UI.abrirUnica = !destino; ir(destino); sincronizar();
      } catch (err) { msg.textContent = "Sem conexão com a central. Tente de novo."; } } },
    h("h2", { text: "Entrar" }),
    h("p", { class: "meta", text: "Use o mesmo usuário e a mesma senha do Diário de Obra. Você vê só as obras em que é o responsável de campo." }),
    h("label", { class: "f" }, "Usuário", h("input", { id: "e-nome", required: true, autocomplete: "username", autocapitalize: "none", spellcheck: "false", value: C.usuario || "" })),
    h("label", { class: "f" }, "Senha", h("input", { id: "e-cod", type: "password", required: true, autocomplete: "current-password" })),
    h("button", { class: "btn", type: "submit" }, "Entrar"), msg,
    h("p", { class: "meta", style: "margin:0", text: "Esqueceu a senha? Peça ao supervisor para redefinir no Painel do Diário." }));
  $("#main").replaceChildren(f); }

function avisoInstalar() { return null;
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) return null;
  try { if (+localStorage.getItem("ckt-instalar-nao") > Date.now()) return null; } catch (e) { }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!UI.instalar && !ios) return null;
  return h("div", { class: "card instalar" }, h("img", { src: "../icon-192.png", alt: "" }),
    h("div", { class: "grow" }, h("b", { text: "Instale no celular" }), h("div", { class: "meta", text: ios ? "No Safari: Compartilhar > Adicionar à Tela de Início." : "Fica com ícone na tela inicial e funciona sem internet." })),
    UI.instalar ? h("button", { class: "btn", style: "padding:10px 12px", onclick: async () => { UI.instalar.prompt(); await UI.instalar.userChoice; UI.instalar = null; render(); } }, "Instalar") : null,
    h("button", { class: "more", onclick: () => { try { localStorage.setItem("ckt-instalar-nao", Date.now() + 7 * 864e5); } catch (e) { } render(); } }, "Agora não")); }
addEventListener("beforeinstallprompt", e => { e.preventDefault(); UI.instalar = e; render(); });

/* ---------- obras recebidas por link do supervisor ---------- */
const b64u = { de: t => { const s = t.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0)); } };
async function abrirPacote(pac, codigo) {   // o link da obra vem cifrado com o código pessoal do técnico
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(codigo), "PBKDF2", false, ["deriveKey"]);
  const chave = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64u.de(pac.s), iterations: 150000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const txt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64u.de(pac.i) }, chave, b64u.de(pac.c));
  return JSON.parse(new TextDecoder().decode(txt)); }
async function processarLink() {
  let cod = null; try { cod = localStorage.getItem("ckt-link"); } catch (e) { }
  if (!cod || !C.token) return;
  try { localStorage.removeItem("ckt-link"); } catch (e) { }
  let pac; try { pac = JSON.parse(new TextDecoder().decode(b64u.de(cod))); } catch (e) { toast("Link de obra inválido. Peça um novo link ao supervisor."); return; }
  let o; try { o = await abrirPacote(pac, C.token); }
  catch (e) { telaBloqueada(pac.t); return; }
  const id = String(o.id || "").toUpperCase(); if (!/^[A-Z0-9-]+$/.test(id)) { toast("Link de obra inválido."); return; }
  if (Array.isArray(o.itens)) o.itens = o.itens.map(r => ({ codigo: r[0], categoria: r[1], item: r[2], etapa: r[3] || "Mobilização", referencia: r[4] || "", ativo: true }));
  LK[id] = { ...(LK[id] || {}), ...o, id, _cod: C.token };
  if (o.analise === "Devolvido") delete LK[id].enviadoCampo;   // supervisor devolveu para correção
  salvarLK(); toast("Obra " + id + " liberada para você"); ir("obra-" + id); }
function telaBloqueada(tecnico) {
  topo("Checklist de Pré-Instalação", "Obra não liberada", "");
  $("#main").replaceChildren(h("div", { class: "card vazio" }, h("h2", { text: "Esta obra não está liberada para você" }),
    h("p", { text: tecnico ? `Ela foi liberada para ${tecnico}. Se a obra deveria ser sua, peça ao supervisor para trocar o técnico responsável.` : "Peça ao supervisor para liberar a obra para você." }))); }

// Ao entrar, se o técnico tem uma só obra liberada, o checklist dela abre direto.
// obra concluída continua no celular por 15 dias, para o técnico enviar o relatório e ver a mensagem final
const visivelTec = o => o && o.situacao !== "Cancelada" && (o.situacao !== "Instalação concluída" || (o.concluidaEm && Date.now() - new Date(o.concluidaEm).getTime() < 15 * 864e5));
function obrasAtivas() { return idsObras().map(obraView).filter(visivelTec); }
function abrirObraUnica() {
  if (!UI.abrirUnica || !C.token || UI.rota.v !== "lista") return;
  const at = obrasAtivas(); if (!at.length) return;
  UI.abrirUnica = false; if (at.length === 1) ir("obra-" + at[0].id); }
function telaLista() {
  if (UI.abrirUnica && obrasAtivas().length === 1) { abrirObraUnica(); return; }
  topo("Checklist de Pré-Instalação", (C.autor ? C.autor + " · " : "") + "Minhas obras", null,
    [CENTRAL.url ? h("button", { onclick: () => sincronizar() }, UI.sinc ? "Atualizando…" : "Atualizar") : null, h("button", { onclick: () => ir("config") }, "Mais")].filter(Boolean));
  const kids = [avisoInstalar(),
    idsObras().length > 3 ? h("input", { class: "busca", id: "busca", type: "search", placeholder: "Buscar obra, cliente ou cidade", value: UI.busca, oninput: e => { UI.busca = e.target.value; desenharLista(); } }) : null,
    h("div", { id: "lista", style: "display:flex;flex-direction:column;gap:10px" })];
  $("#main").replaceChildren(...kids.filter(Boolean)); desenharLista(); }
function desenharLista() {
  const box = $("#lista"); if (!box) return;
  const q = UI.busca.trim().toLowerCase();
  const todas = idsObras().map(obraView).filter(visivelTec);
  if (!todas.length) { box.replaceChildren(h("div", { class: "vazio" }, h("h2", { text: "Nenhuma obra para conferir" }),
    h("p", { text: CENTRAL.url ? (E.ultimaSync ? "Nenhuma obra liberada para você no momento. Quando o supervisor vincular uma obra a você, ela aparece aqui." : "Conecte-se à internet para receber as obras cadastradas pelo supervisor.")
      : "As obras são cadastradas pelo supervisor. Toque no link da obra que ele enviar pelo WhatsApp e ela aparece aqui." }))); return; }
  const lista = todas.filter(o => !q || [o.id, o.nome, o.cliente, o.cidade].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (a.previsaoMob || "9999").localeCompare(b.previsaoMob || "9999"));
  box.replaceChildren(...lista.map(o => { const r = resumoCampo(o);
    return h("button", { class: "card obra", onclick: () => ir("obra-" + o.id) },
      h("div", { class: "row" }, h("span", { class: "code", text: o.id }), h("span", { class: "grow" }),
        !planejamento(o).liberada ? h("span", { class: "pill p-na", text: "Aguardando autorização" })
          : (() => { const e = etapaEnvio(o); return e ? h("span", { class: "pill " + e.c, text: e.t }) : h("span", { class: "pill " + (r.vazio ? "p-warn" : "p-mob"), text: r.vazio ? r.vazio + " sem resposta" : "Pronto para enviar" }); })()),
      h("h3", { text: o.nome || "(sem nome)" }), h("div", { class: "meta", text: [o.cliente, o.cidade].filter(Boolean).join(" · ") }),
      h("div", { class: "prog" }, h("i", { style: `width:${Math.round(r.pct * 100)}%` })),
      h("div", { class: "row meta" }, h("span", { text: `${r.resp} de ${r.total} respondidos · ${r.sim} Sim · ${r.nao} Não` + (r.na ? ` · ${r.na} N/A` : "") }), h("span", { class: "grow" }),
        o.previsaoMob ? h("span", { text: "Mobilização " + fmt(o.previsaoMob) }) : null)); })); }

/* Planejamento é do supervisor: o campo só é liberado com todo o planejamento Sim ou Não se aplica */
const semAc = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const ehPlanejamento = it => semAc(it.categoria) === "planejamento";
// O técnico confere só os itens de "Campo": planejamento, itens do cliente para a mobilização e materiais ficam com o supervisor.
const quemConfere = it => { const q = semAc(it.quem);
  if (q === "supervisor" || q === "cliente") return "Supervisor"; if (q === "campo" || q === "tecnico") return "Campo";
  return (ehPlanejamento(it) || semAc(it.etapa || "Mobilização") === "mobilizacao" || semAc(it.categoria) === "materiais") ? "Supervisor" : "Campo"; };
const itensCampo = o => itensAtivos(o).filter(it => quemConfere(it) === "Campo");
function planejamento(o) { const its = itensAtivos(o).filter(ehPlanejamento);
  const ok = its.filter(it => ["Concluído", "Não aplicável"].includes(reg(o, it.codigo).status)).length;
  return { total: its.length, ok, liberada: !!o.liberadoCampo }; }   // liberada só com a autorização enviada pelo supervisor
/* Envio ao supervisor: depois de enviado o checklist fica só para leitura, até o supervisor devolver */
const enviado = o => !!(o && o.enviadoCampo);
const dataHora = t => t ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const PARTES_RESOLVE = ["Cliente", "ECTAS", "Terceiro"];
const faltaNoNao = r => resposta(r) !== "nao" ? [] : [!r.parte && "quem resolve", !r.prev && "prazo", !(r.fotos || []).length && "foto"].filter(Boolean);
const marcadoRev = r => r.rev === "corrigir" || r.rev === "corrigido";
const emCorrecao = o => !enviado(o) && o.analise === "Devolvido" && itensCampo(o).some(it => marcadoRev(reg(o, it.codigo)));
// problema enviado ao supervisor: travado no celular até ele aceitar ou pedir correção
const travadoSup = r => !!(r && r.envSup && resposta(r) === "nao" && r.rev !== "corrigir");
const aguardaSup = r => travadoSup(r) && r.rev !== "aceito";
const travado = (o, it) => enviado(o) || travadoSup(reg(o, it.codigo)) || (emCorrecao(o) && !marcadoRev(reg(o, it.codigo)));
function etapaEnvio(o) {
  if (o.analise === "Aprovado" && enviado(o)) return { t: o.ressalva ? "Checklist completo com ressalva" : "Checklist completo", c: o.ressalva ? "p-warn" : "p-ok" };
  if (enviado(o)) return { t: "Concluída · em análise", c: "p-mob" };
  if (o.analise === "Devolvido") return { t: "Devolvido para correção", c: "p-bad" };
  return null; }
/* Lista de checagem: Sim = "Concluído", Não = "Pendente", N/A = "Não aplicável" (status da planilha), sem resposta = vazio */
const resposta = r => r.status === "Concluído" ? "sim" : r.status === "Não aplicável" ? "na" : r.status ? "nao" : "";
function resumoCampo(o) { let sim = 0, nao = 0, na = 0, total = 0, mob = 0;
  for (const it of itensCampo(o)) { const r = reg(o, it.codigo); total++;
    const v = resposta(r); if (v === "sim") sim++; else if (v === "na") na++; else { if (v === "nao") nao++; if (it.etapa === "Mobilização") mob++; } }
  const resp = sim + nao + na;
  return { sim, nao, na, resp, vazio: total - resp, total, mob, conf: sim, pct: total ? resp / total : 0 }; }

/* ---------- obra: verificação final por partes + listas de materiais ---------- */
const somaDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
function alterarVarios(obra, lista) {   // lista: [[cod, patch]]
  const ov = obraView(obra); if (enviado(ov)) { toast("Verificação já enviada ao supervisor."); return; }
  for (const [cod, patch] of lista) { const it = itensAtivos(ov).find(i => i.codigo === cod); if (it && travado(ov, it)) continue;
    const atual = reg(ov, cod), dados = { ...atual, ...patch, em: new Date().toISOString(), por: C.autor || "" };
    if (marcadoRev(atual)) dados.rev = "corrigido";
    P.itens[obra + "|" + cod] = { obra, cod, dados }; }
  salvarP(); render(); agendarSync(); }
const naSugerido = (o, it) => (o.naAuto || {})[it.codigo] || "";

function telaObra(id) {
  const o = obraView(id);
  if (!o) { topo("Obra", "", ""); $("#main").replaceChildren(h("div", { class: "vazio" }, UI.sinc ? h("h2", { text: "Buscando a obra…" }) : h("h2", { text: "Obra não encontrada" }),
    UI.sinc ? null : h("p", { text: "Esta obra não está com você, ou ainda não chegou. Confira com o supervisor." }))); return; }
  topo(o.nome || o.id, o.id, "");
  const listas = (o.listas || []).filter(l => l.enviadaEm);
  if (!UI.abaObra || UI.abaObraDe !== o.id) { UI.abaObra = listas.length && (!planejamento(o).liberada || sessionStorage.getItem("ckt-aba-" + o.id) === "mat") ? "mat" : "verif"; UI.abaObraDe = o.id; UI.matLista = null; }   // antes da autorização, abre direto nos materiais
  const ag = o.agenda || {}, hj = E.hoje || hoje();
  const kids = [];
  if (ag.fim) kids.push(h("div", { class: "notice" + (hj >= ag.fim && !enviado(o) ? " erro" : ""), text: hj >= ag.fim && !enviado(o)
    ? `Último dia na obra pela Agenda (${fmt(ag.fim)}). Faça a verificação final antes de sair.` : `Equipe na obra pela Agenda: ${fmt(ag.ini)} a ${fmt(ag.fim)}.` }));
  const fim = tudoResolvido(o);
  if (fim && !(UI.detalhes || new Set()).has(o.id)) { kids.push(fim); $("#main").replaceChildren(...kids); return; }
  kids.push(...blocoRelatorio(o));
  if (listas.length) kids.push(h("div", { class: "chips abas", role: "tablist" },
    [["verif", "Verificação final" + (enviado(o) ? " ✓" : "")], ["mat", "Lista de material", listas.reduce((t, l) => t + itensConferir(l).filter(i => confDe(l, i.n).s !== "ok").length, 0)]].map(([k, t, n]) =>
      h("button", { class: "chip", role: "tab", "aria-selected": String(UI.abaObra === k), "aria-pressed": String(UI.abaObra === k), onclick: () => { UI.abaObra = k; if (k === "mat") UI.matLista = null; try { sessionStorage.setItem("ckt-aba-" + o.id, k); } catch (e) { } render(); scrollTo(0, 0); } }, t, n ? h("span", { class: "chip-num", text: n }) : null))));
  if (UI.abaObra === "mat" && listas.length) { kids.push(...telaMateriais(o, listas)); $("#main").replaceChildren(...kids); return; }
  if (!planejamento(o).liberada) { kids.push(h("div", { class: "card vazio" }, h("h2", { text: "Aguardando a autorização do supervisor" }),
      h("p", { text: "O supervisor ainda está confirmando os itens com o cliente. Quando ele autorizar, a verificação desta obra aparece aqui." }),
      h("button", { class: "btn sec", style: "margin:8px auto 0", onclick: () => sincronizar() }, "Verificar de novo")));
    $("#main").replaceChildren(...kids); return; }
  kids.push(...telaVerificacao(o));
  $("#main").replaceChildren(...kids); }

/* ---------- pendências concluídas pelo supervisor: o técnico confere e envia o relatório (aviso no painel) ---------- */
const dm = t => t ? new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";
function concluidasSup(o) {
  const out = [];
  for (const it of itensCampo(o)) { const g = reg(o, it.codigo), r = g.resol;
    if (r && r.s === "aceita") out.push({ k: "v|" + it.codigo, t: `${it.item}: pendência concluída${r.valPor ? " por " + r.valPor : ""} em ${dm(r.valEm)}` + (r.obs ? ` (${r.obs})` : ""), onde: "Verificação final" }); }
  for (const l of (o.listas || []).filter(x => x.enviadaEm)) { const an = l.analise || {};
    for (const i of itensConferir(l)) { const d = an[i.n] || {}; if (!["aceito", "realizada", "local"].includes(d.d) || confDe(l, i.n).s === "ok") continue;
      out.push({ k: "m|" + l.uid + "|" + i.n + "|" + d.d, t: `${i.desc}: ${d.d === "aceito" ? "aceito sem reposição" : d.d === "local" ? "compra local" : "reposição realizada"}${d.por ? " por " + d.por : ""} em ${dm(d.em)}` + (d.obs ? ` (${d.obs})` : ""), onde: nomeLista(l) }); } }
  return out; }
// tudo resolvido (verificação concluída, nenhuma pendência nem material em aberto, relatório enviado): no celular fica só a mensagem final
function tudoResolvido(o) {
  if (!enviado(o)) return null;
  if (itensCampo(o).some(it => ["Pendente", "Em andamento"].includes(reg(o, it.codigo).status))) return null;
  for (const l of (o.listas || []).filter(x => x.enviadaEm)) { const an = l.analise || {};
    if ((l.revPend || []).length) return null;
    for (const i of itensConferir(l)) { const c = confDe(l, i.n); if (c.s === "ok") continue; if (!["aceito", "realizada", "local"].includes((an[i.n] || {}).d)) return null; } }
  const todas = concluidasSup(o), rel = relatorios(o), vistas = new Set(rel.flatMap(r => (r.itens || []).map(x => x.k)));
  if (todas.some(x => !vistas.has(x.k))) return null;
  const u = rel.slice(-1)[0];
  return h("section", { class: "card", style: "display:flex;flex-direction:column;gap:10px;align-items:center;text-align:center;padding:26px 18px;border:2px solid var(--ok)" },
    h("div", { style: "width:64px;height:64px;border-radius:50%;background:var(--ok);color:#fff;font-size:36px;font-weight:800;display:grid;place-items:center", text: "✓" }),
    h("b", { style: "font-size:18px", text: "Todas as pendências resolvidas" }),
    u ? h("span", { text: `Relatório enviado ao supervisor em ${dataHora(u.em)} com ${(u.itens || []).length} pendência(s) concluída(s).` }) : null,
    h("span", { class: "meta", text: `Verificação concluída em ${dataHora(o.enviadoCampo)}` + (o.analise === "Aprovado" ? ` · checklist completo em ${dataHora(o.analiseEm)}` : "") + "." }),
    h("button", { class: "more", onclick: () => { (UI.detalhes = UI.detalhes || new Set()).add(o.id); render(); } }, "Ver detalhes da obra")); }
const relatorios = o => Array.isArray(o.relatorio) ? o.relatorio : [];
function blocoRelatorio(o) {
  const todas = concluidasSup(o); if (!todas.length) return [];
  const vistas = new Set(relatorios(o).flatMap(r => (r.itens || []).map(x => x.k))), novas = todas.filter(x => !vistas.has(x.k)), ult = relatorios(o).slice(-1)[0];
  if (!novas.length) return [h("div", { class: "notice ok", text: `✓ Relatório das pendências concluídas enviado ao supervisor${ult ? " em " + dataHora(ult.em) : ""}.` })];
  const grupos = {}; novas.forEach(x => (grupos[x.onde] = grupos[x.onde] || []).push(x));
  const bt = h("button", { class: "btn wa", style: "min-height:50px" }, "Enviar relatório ao supervisor");
  bt.onclick = async () => { bt.disabled = true; bt.textContent = "Enviando…";
    try { await api({ acao: "relatorioPendencias", obra: o.id, itens: novas.map(x => ({ k: x.k, t: x.onde + " · " + x.t })) });
      const ob = E.obras[o.id]; if (ob) { ob.relatorio = [...relatorios(ob), { em: new Date().toISOString(), por: C.autor || "", itens: novas.map(x => ({ k: x.k })) }]; salvarE(); }
      toast("Relatório enviado ao supervisor."); render(); }
    catch (e) { toast(e.message && !/fetch/i.test(e.message) ? e.message : "Sem conexão. Tente de novo quando tiver sinal."); bt.disabled = false; bt.textContent = "Enviar relatório ao supervisor"; } };
  return [h("section", { class: "card", style: "display:flex;flex-direction:column;gap:8px;border:2px solid var(--ok)" },
    h("b", { style: "font-size:16px", text: `✓ Pendências concluídas pelo supervisor · ${novas.length}` }),
    h("span", { class: "meta", text: "Confira o que o supervisor concluiu (aparece também ao lado de cada item) e envie o relatório." }),
    ...Object.entries(grupos).map(([onde, xs]) => h("div", { class: "rel-grupo" }, h("div", { class: "f-lbl", text: onde }), ...xs.map(x => h("div", { class: "rel-it", text: "✓ " + x.t })))),
    bt)]; }
function telaVerificacao(o) {
  const its = itensCampo(o), cats = [...new Set(its.map(i => i.categoria))], r = resumoCampo(o), est = etapaEnvio(o), corr = emCorrecao(o);
  const out = [];
  if (enviado(o)) out.push(h("div", { class: "notice " + (o.analise === "Aprovado" ? "ok" : ""), text: o.analise === "Aprovado"
    ? `Checklist completo: encerrado pelo supervisor em ${dataHora(o.analiseEm)}.` + (o.ressalva ? " Ressalva: " + o.ressalva : "") + (o.analiseObs ? " Comentário: " + o.analiseObs : "")
    : `Verificação concluída em ${dataHora(o.enviadoCampo)}. Aguardando o supervisor encerrar.` }));
  else if (o.analise === "Devolvido") out.push(h("div", { class: "notice erro", text: "Devolvida para correção" + (o.analiseObs ? ": " + o.analiseObs : ".") + " Só os itens marcados podem ser alterados." }));
  out.push(h("section", { class: "card", style: "display:flex;flex-direction:column;gap:8px" },
    h("div", { class: "row" }, h("div", { class: "meta grow", text: [o.cliente, o.cidade].filter(Boolean).join(" · ") || "Verificação final da instalação" }), est ? h("span", { class: "pill " + est.c, text: est.t }) : null),
    h("div", { class: "prog" }, h("i", { style: `width:${Math.round(r.resp / (r.total || 1) * 100)}%` })),
    h("div", { class: "meta", text: `${r.resp} de ${r.total} conferidos` + (r.nao ? ` · ${r.nao} com problema` : "") + (r.na ? ` · ${r.na} não se aplica` : "") }),
    enviado(o) ? null : h("p", { class: "meta", style: "margin:0", text: "Feita uma vez, ao terminar a instalação. Tudo certo numa parte: um toque em “Tudo conforme”. Marque só o item com problema (!) ou que não se aplica a esta obra (N/A)." })));
  out.push(...blocoPendCliente(o), ...blocoBaixas(o));
  const numero = {}; let n = 0; for (const it of cats.flatMap(c => its.filter(i => i.categoria === c))) numero[it.codigo] = ++n;
  for (const c of cats) {
    const ci = its.filter(i => i.categoria === c), feitos = ci.filter(i => resposta(reg(o, i.codigo))).length;
    const prob = ci.filter(i => resposta(reg(o, i.codigo)) === "nao").length, na = ci.filter(i => resposta(reg(o, i.codigo)) === "na").length;
    const completo = feitos === ci.length, chave = o.id + "|cat|" + c;
    const aberta = UI.abertos.has(chave) || (!completo && !UI.fechadas?.has(chave)) || corr;
    const livres = ci.filter(i => !resposta(reg(o, i.codigo)) && !travado(o, i));
    const card = h("section", { class: "card parte" },
      h("div", { class: "row" }, h("div", { class: "grow" }, h("b", { style: "font-size:16px", text: c + " " }), h("span", { class: "pill p-na", text: ci.length + (ci.length === 1 ? " item" : " itens") }),
          h("div", { class: "meta", text: (completo ? "Conferido" : `${feitos} de ${ci.length} conferidos`) + (prob ? ` · ${prob} com problema` : "") + (na ? ` · ${na} não se aplica` : "") })),
        completo ? h("span", { class: "pill p-ok", text: prob || na ? `✓ ${ci.length - prob - na}` + (na ? ` · N/A ${na}` : "") + (prob ? ` · ! ${prob}` : "") : "✓ Conforme" }) : null));
    if (aberta) for (const it of ci) card.append(linhaItem(o, it, numero[it.codigo]));
    card.append(h("div", { class: "row", style: "gap:8px" },
      enviado(o) ? null : h("button", { class: "btn" + (livres.length ? "" : " sec"), style: "flex:1", disabled: livres.length ? null : true,
        onclick: () => { alterarVarios(o.id, livres.map(i => naSugerido(o, i) ? [i.codigo, { status: "Não aplicável", concl: "", obs: reg(o, i.codigo).obs || naSugerido(o, i) }] : [i.codigo, { status: "Concluído", concl: hoje() }]));
          UI.abertos.delete(chave); (UI.fechadas = UI.fechadas || new Set()).add(chave); } }, livres.length ? "✓ Tudo conforme" : "Conferido"),
      h("button", { class: "btn sec", style: "flex:0 0 auto", onclick: () => { if (aberta) { UI.abertos.delete(chave); (UI.fechadas = UI.fechadas || new Set()).add(chave); } else { UI.abertos.add(chave); UI.fechadas && UI.fechadas.delete(chave); } render(); } }, aberta ? "Fechar" : "Ver itens")));
    out.push(card);
  }
  out.push(...rodapeEnvio(o, its, r, corr));
  out.push(h("button", { class: "btn sec", onclick: () => enviarPdf(o) }, "Compartilhar PDF da verificação"));
  return out; }

function rodapeEnvio(o, its, r, corr) {
  if (enviado(o)) return [];
  const vazios = its.filter(i => !resposta(reg(o, i.codigo))), incompletos = its.filter(i => faltaNoNao(reg(o, i.codigo)).length);
  const aCorrigir = corr ? its.filter(i => reg(o, i.codigo).rev === "corrigir") : [];
  const semConf = listasSemConferir(o), pcli = pendClienteSemResposta(o);
  const naoEnv = its.filter(i => { const g = reg(o, i.codigo); return resposta(g) === "nao" && !g.envSup && !faltaNoNao(g).length; }), aguard = its.filter(i => aguardaSup(reg(o, i.codigo)));
  const devSup = its.filter(i => { const g = reg(o, i.codigo); return resposta(g) === "nao" && g.rev === "corrigir"; });
  const bloqueio = pcli.length ? `Confirme na chegada as pendências do cliente (${pcli.map(i => i.codigo).join(", ")}).` : aCorrigir.length ? `Corrija ${aCorrigir.length} item(ns) devolvido(s) pelo supervisor.` : vazios.length ? `Faltam ${vazios.length} ${vazios.length === 1 ? "item" : "itens"} para concluir.`
    : incompletos.length ? `Complete o problema de ${incompletos.length} item(ns): quem resolve, prazo e foto.`
    : devSup.length ? `Corrija e reenvie ${devSup.length} problema(s) devolvido(s) pelo supervisor.`
    : naoEnv.length ? `Envie ao supervisor ${naoEnv.length} problema(s).`
    : aguard.length ? `Aguardando o supervisor verificar ${aguard.length} problema(s).`
    : semConf.length ? `Confira as listas de material: ${semConf.reduce((a, x) => a + x.n, 0)} item(ns) sem conferir.` : "";
  const bt = h("button", { class: "btn wa", style: "min-height:52px", disabled: bloqueio || UI.enviando ? true : null }, UI.enviando ? "Concluindo…" : bloqueio || "Concluir verificação");
  bt.onclick = () => folhaConcluir(o, its, r);
  const out = [bt];
  if (semConf.length && !aCorrigir.length && !vazios.length && !incompletos.length) out.push(h("button", { class: "btn sec", onclick: () => { UI.abaObra = "mat"; UI.matLista = null; try { sessionStorage.setItem("ckt-aba-" + o.id, "mat"); } catch (e) { } render(); scrollTo(0, 0); } }, "Ir para a conferência de material"));
  return out; }
// obra autorizada com pendência do cliente: o técnico confere na chegada se o cliente cumpriu
function pendCliente(o) { return itensAtivos(o).filter(it => quemConfere(it) === "Supervisor" && !ehPlanejamento(it) && ["Pendente", "Em andamento"].includes((reg(o, it.codigo) || {}).status)); }
function gruposPendCliente(o) { const g = {};
  for (const it of pendCliente(o)) { const r = reg(o, it.codigo) || {}, k = (r.obs || "") + "|" + (r.prev || ""); (g[k] = g[k] || { r, its: [] }).its.push(it); }
  return Object.values(g); }
const pendClienteSemResposta = o => pendCliente(o).filter(it => !((reg(o, it.codigo) || {}).campo || {}).s);
function blocoPendCliente(o) {
  const gs = gruposPendCliente(o); if (!gs.length) return [];
  const resp = async (gr, cumpriu, obs) => { try { if (document.activeElement) document.activeElement.blur(); await api({ acao: "confirmarCliente", obra: o.id, cods: gr.its.map(i => i.codigo), cumpriu, obs }); toast(cumpriu ? "Pendência resolvida" : "Supervisor avisado"); await sincronizar(); } catch (e) { toast(e.message); } };
  return [h("section", { class: "card", style: "display:flex;flex-direction:column;gap:10px;border:2px solid var(--warn)" },
    h("b", { style: "font-size:16px", text: "Conferir na chegada: pendências do cliente" }),
    h("span", { class: "meta", text: "A obra foi liberada com estes itens ainda por conta do cliente. Confira na obra se ele cumpriu." }),
    ...gs.map(gr => { const r = gr.r, c = r.campo || {}, chave = "pc|" + o.id + "|" + gr.its[0].codigo, abre = UI.abertos.has(chave);
      const obs = h("textarea", { placeholder: "O que você encontrou na obra? (obrigatório)", style: "min-height:56px" });
      return h("div", { style: "display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--line)" },
        h("b", { text: gr.its.map(i => i.item).join(" · ") }),
        h("span", { class: "meta", text: gr.its.map(i => i.codigo).join(", ") + (r.obs ? " · falta: " + r.obs : "") + (r.prev ? " · prazo do cliente " + fmt(r.prev) : "") }),
        c.s ? h("div", { class: "mat-dec " + (c.s === "sim" ? "aceito" : "espera") }, h("b", { text: c.s === "sim" ? "✓ Cliente cumpriu" : "✗ Cliente ainda não cumpriu: supervisor avisado" }), c.obs ? h("span", { text: c.obs }) : null, h("span", { class: "meta", text: (c.por || "") + " · " + dataHora(c.em) }))
          : enviado(o) ? null : abre ? h("div", { style: "display:flex;flex-direction:column;gap:6px" }, obs,
              h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn sec", onclick: () => { UI.abertos.delete(chave); render(); } }, "Voltar"),
                h("button", { class: "btn", style: "flex:1;background:var(--bad)", onclick: () => { if (!obs.value.trim()) { toast("Descreva o que encontrou."); obs.focus(); return; } resp(gr, false, obs.value.trim()); } }, "Enviar ao supervisor")))
          : h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn wa", style: "flex:1", onclick: () => resp(gr, true, "") }, "✓ Cliente cumpriu"),
              h("button", { class: "btn sec", style: "flex:1;color:var(--bad)", onclick: () => { UI.abertos.add(chave); render(); } }, "✗ Ainda não"))); }))]; }
// depois da verificação concluída: pendências da obra (itens com problema). O técnico dá baixa com foto; o supervisor valida.
function blocoBaixas(o) {
  if (!enviado(o)) return [];
  const its = itensCampo(o).filter(it => ["Pendente", "Em andamento"].includes(reg(o, it.codigo).status));
  if (!its.length) return [];
  return [h("section", { class: "card", style: "display:flex;flex-direction:column;gap:10px;border:2px solid var(--bad)" },
    h("b", { style: "font-size:16px", text: `Pendências da obra · ${its.length}` }),
    h("span", { class: "meta", text: "Quando a pendência for resolvida, dê baixa com a foto do serviço. O supervisor confere e fecha." }),
    ...its.map(it => { const g = reg(o, it.codigo), res = g.resol || null, chave = "bx|" + o.id + "|" + it.codigo, abre = UI.abertos.has(chave);
      const venc = g.prev && g.prev < new Date().toISOString().slice(0, 10);
      const topo = [h("b", { text: it.item }), h("span", { class: "meta", text: [it.codigo, g.parte ? "resolve: " + g.parte : "", g.prev ? "prazo " + fmt(g.prev) + (venc ? " (vencido)" : "") : "", g.obs].filter(Boolean).join(" · ") })];
      if (res && res.s === "resolvido") return h("div", { style: "display:flex;flex-direction:column;gap:4px;padding-top:8px;border-top:1px solid var(--line)" }, ...topo,
        h("div", { class: "mat-dec enviado" }, h("b", { text: "Baixa enviada: aguardando o supervisor validar" }), h("span", { class: "meta", text: (res.por || "") + " · " + dataHora(res.em) + (res.obs ? " · " + res.obs : "") })));
      const obs = h("textarea", { placeholder: "Como foi resolvido? (opcional)", style: "min-height:52px" }), prev = h("div", { class: "meta", text: "Nenhuma foto ainda" }); let foto = null;
      const fi = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
        try { foto = await reduzir(f, o, it); prev.replaceChildren(h("img", { src: foto, style: "max-width:140px;border-radius:8px" })); } catch (err) { toast("Não foi possível ler a foto."); } } });
      const enviar = async bt => { if (!foto) { toast("Tire a foto do serviço resolvido."); return; } bt.disabled = true; bt.textContent = "Enviando…";
        try { const r = await api({ acao: "foto", obra: o.id, item: it.codigo, b64: foto.split(",")[1] });
          await api({ acao: "resolverPendencia", obra: o.id, cod: it.codigo, obs: obs.value.trim(), fotos: ["d:" + r.id] }); UI.abertos.delete(chave); const g0 = reg(o, it.codigo); g0.resol = { s: "resolvido", em: new Date().toISOString(), por: C.autor || "", obs: obs.value.trim() }; if (document.activeElement) document.activeElement.blur(); render(); toast("Baixa enviada ao supervisor"); sincronizar(); }
        catch (e) { toast(e.message && !/fetch/i.test(e.message) ? e.message : "Sem conexão. Tente de novo quando tiver sinal."); bt.disabled = false; bt.textContent = "Enviar baixa"; } };
      return h("div", { style: "display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--line)" }, ...topo,
        res && res.s === "devolvida" ? h("div", { class: "mat-dec espera" }, h("b", { text: "Supervisor devolveu a baixa" }), h("span", { text: res.valObs || "" })) : null,
        abre ? h("div", { style: "display:flex;flex-direction:column;gap:8px" }, h("label", { class: "btn sec" }, "📷 Foto do serviço resolvido", fi), prev, obs,
            h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn sec", onclick: () => { UI.abertos.delete(chave); render(); } }, "Voltar"),
              (() => { const b = h("button", { class: "btn wa", style: "flex:1" }, "Enviar baixa"); b.onclick = () => enviar(b); return b; })()))
          : h("button", { class: "btn wa", onclick: () => { UI.abertos.add(chave); render(); } }, "✓ Resolvido: dar baixa")); }))]; }
// listas enviadas ao campo com itens ainda sem conferir (no celular ou na central)
function listasSemConferir(o) { return (o.listas || []).filter(l => l.enviadaEm).map(l => ({ l, n: faltandoDe(l).filter(x => x.semConferir).length })).filter(x => x.n); }
// etapa 1 da conclusão: resumo, responsável do cliente e assinatura (opcional), confirmação
function folhaConcluir(o, its, r) {
  const ls = (o.listas || []).filter(l => l.enviadaEm), falt = ls.flatMap(l => faltandoDe(l).map(x => ({ ...x, l })));
  const cv = h("canvas", { class: "assin-box", width: 600, height: 200 }); let riscou = false;
  const ctx = cv.getContext("2d"); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#14232F";
  const pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
  let des = false;
  const ok = h("button", { class: "btn wa", style: "flex:1", disabled: true, onclick: () => { if (!riscou) { toast("Assine para concluir."); return; } const ass = cv.toDataURL("image/png").split(",")[1]; fundo.remove(); enviarChecklist(o, { assinatura: ass }); } }, "Assinar e concluir");
  cv.addEventListener("pointerdown", e => { des = true; riscou = true; ok.disabled = false; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); });
  cv.addEventListener("pointermove", e => { if (!des) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); });
  cv.addEventListener("pointerup", () => { des = false; });
  const fundo = h("div", { class: "mat-folha-fundo", onclick: e => { if (e.target === fundo) fundo.remove(); } },
    h("div", { class: "mat-folha", style: "overflow:auto" },
      h("b", { style: "font-size:17px", text: "Concluir verificação" }),
      h("div", { class: "conc-resumo" }, h("div", {}, h("b", { style: "color:var(--ok)", text: r.sim }), "Sim"), h("div", {}, h("b", { style: r.nao ? "color:var(--bad)" : "", text: r.nao }), "Com problema"), h("div", {}, h("b", { text: r.na }), "N/A")),
      ls.length ? h("span", { class: "meta", text: falt.length ? `Material: ${falt.length} item(ns) faltando vão para o supervisor resolver (${falt.filter(x => x.zero).length} não vieram, ${falt.filter(x => x.parcial).length} parciais).` : "Material: todas as listas chegaram completas." }) : null,
      h("span", { class: "meta", text: "Depois de concluída, a verificação e as listas de material ficam só para leitura. A decisão do supervisor sobre o que faltou aparece em cada item." }),
      h("div", { class: "row", style: "margin-top:4px" }, h("b", { class: "grow", style: "font-size:14px", text: `Assinatura do técnico · ${C.autor || C.usuario || "técnico"} (obrigatória)` }),
        h("button", { class: "more", onclick: () => { ctx.clearRect(0, 0, cv.width, cv.height); riscou = false; ok.disabled = true; } }, "Limpar")), cv,
      h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn sec", style: "flex:0 0 auto", onclick: () => fundo.remove() }, "Voltar"),
        ok)));
  document.body.append(fundo); }

function linhaItem(o, it, num) {
  const key = o.id + "|" + it.codigo, r = reg(o, it.codigo), v = resposta(r), so = travado(o, it);
  const marcar = novo => { if (novo === v) return alterarItem(o.id, it.codigo, { status: "", concl: "" });
    if (novo === "nao") UI.abertos.add(key);
    alterarItem(o.id, it.codigo, novo === "sim" ? { status: "Concluído", concl: r.concl || hoje() } : novo === "na" ? { status: "Não aplicável", concl: "" } : { status: "Pendente", concl: "", prev: r.prev || somaDias(7) }); };
  const sug = naSugerido(o, it);
  const linha = h("div", { class: "it-linha" + (marcadoRev(r) && !enviado(o) ? " ck-rev" : "") + (v === "na" ? " it-na" : "") },
    h("div", { class: "it-txt" }, h("span", {}, h("b", { class: "ck-n", text: num + ". " }), it.item),
      marcadoRev(r) && (o.analise === "Devolvido" || enviado(o)) ? h("div", { class: "ck-recado" }, h("span", { class: "pill " + (r.rev === "corrigir" ? "p-bad" : "p-ok"), text: r.rev === "corrigir" ? "Corrigir" : "Corrigido" }), r.revObs ? " Supervisor: " + r.revObs : "") : null,
      sug && !v ? h("div", { class: "meta", style: "color:var(--azul);font-weight:600", text: "Sugestão: N/A · " + sug }) : null,
      v === "nao" ? pillSup(r) : null,
      r.resol && r.resol.s === "aceita" ? h("div", { class: "sup-st sup-ok", text: `✓ Pendência concluída pelo supervisor em ${dm(r.resol.valEm)}` + (r.resol.obs ? ": " + r.resol.obs : "") }) : null,
      v === "nao" && !UI.abertos.has(key) ? h("button", { class: "more", onclick: () => { UI.abertos.add(key); render(); } }, "Problema: " + [r.parte || "quem resolve?", r.prev ? "prazo " + fmt(r.prev) : "", (r.fotos || []).length ? r.fotos.length + " foto(s)" : "sem foto"].filter(Boolean).join(" · ") + " ›") : null),
    h("button", { class: "it-b it-ok", disabled: so || null, "aria-pressed": String(v === "sim"), "aria-label": "Conforme", onclick: () => marcar("sim") }, "✓"),
    h("button", { class: "it-b it-na", disabled: so || null, "aria-pressed": String(v === "na"), "aria-label": "Não se aplica", onclick: () => marcar("na") }, "N/A"),
    h("button", { class: "it-b it-prob", disabled: so || null, "aria-pressed": String(v === "nao"), "aria-label": "Problema", onclick: () => marcar("nao") }, "!"));
  if (v === "nao" && UI.abertos.has(key)) linha.append(so ? h("div", { class: "conf-extra meta", text: [r.parte ? "Quem resolve: " + r.parte : "", r.prev ? "Prazo: " + fmt(r.prev) : "", r.obs].filter(Boolean).join(" · ") }) : problema(o, it, r, key));
  return linha; }
function pillSup(r) {
  if (r.rev === "corrigir") return h("div", { class: "ck-recado" }, h("span", { class: "pill p-bad", text: "Supervisor pediu correção" }), r.revObs ? " " + r.revObs : "", h("div", { class: "meta", text: "Ajuste o problema e envie de novo." }));
  if (!r.envSup) return h("div", { class: "sup-st sup-novo", text: "Ainda não enviado ao supervisor" });
  if (r.rev === "aceito") return h("div", { class: "sup-st sup-ok", text: "✓ Verificado pelo supervisor" + (r.revObs ? ": " + r.revObs : "") });
  return h("div", { class: "sup-st sup-esp", text: "⏳ Com o supervisor desde " + new Date(r.envSup).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " · travado até ele verificar" }); }

// problema em 3 toques: quem resolve, prazo e foto; observação opcional (o teclado do celular tem o microfone para ditar)
function problema(o, it, r, key) {
  const base = (o.id + "-" + it.codigo).replace(/[^A-Za-z0-9-]/g, "");
  const salvar = patch => alterarItem(o.id, it.codigo, patch);
  const chips = (arr, atual, f) => h("div", { class: "pend-partes" }, arr.map(([v, t]) => h("button", { type: "button", class: "chip", "aria-pressed": String(atual === v), onclick: () => f(v) }, t)));
  const prazos = [[somaDias(3), "3 dias"], [somaDias(7), "7 dias"], [somaDias(15), "15 dias"]];
  const fotos = h("div", { class: "fotos" });
  for (const ref of (r.fotos || [])) { const ph = h("div", { class: "ph", text: "carregando…" }); mostrarFoto(ref, ph);
    const x = h("button", { class: "x", type: "button", "aria-label": "Remover foto" }, "✕");
    x.onclick = ev => { ev.stopPropagation(); salvar({ fotos: (r.fotos || []).filter(f => f !== ref) }); if (ref.startsWith("l:")) fDel(ref); };
    ph.append(x); if (ref.startsWith("l:")) ph.append(h("span", { class: "pend", text: "a enviar" })); fotos.append(ph); }
  const fi = h("input", { type: "file", accept: "image/*", capture: "environment", id: "f-" + base, hidden: true, onchange: async e => {
    const arqs = [...e.target.files]; e.target.value = ""; const novas = [];
    for (const f of arqs) { try { const dataUrl = await reduzir(f, o, it); const k = "l:" + uid(); await fPut(k, { dataUrl, obra: o.id, cod: it.codigo, pendente: true }); novas.push(k); } catch (err) { toast("Não foi possível ler a foto."); } }
    if (novas.length) { const atual = reg(obraView(o.id), it.codigo); salvar({ fotos: [...(atual.fotos || []), ...novas] }); } } });
  fotos.append(h("label", { class: "addph", for: "f-" + base }, h("b", { text: "📷" }), "Foto"), fi);
  const outroPrazo = r.prev && !prazos.some(p => p[0] === r.prev);
  return h("div", { class: "conf-extra prob-box" },
    h("div", { class: "f-lbl", text: "Quem resolve" }), chips(PARTES_RESOLVE.map(p => [p, p]), r.parte, v => salvar({ parte: v })),
    h("div", { class: "f-lbl", text: "Até quando" }),
    h("div", { class: "row", style: "gap:6px;flex-wrap:wrap" }, chips(prazos, r.prev, v => salvar({ prev: v })),
      h("input", { type: "date", id: "pz-" + base, value: outroPrazo ? r.prev : "", min: hoje(), style: "max-width:150px", onchange: e => salvar({ prev: e.target.value }) })),
    h("div", { class: "f-lbl", text: "Foto" }), fotos,
    h("label", { class: "f" }, "O que falta? (opcional)", h("textarea", { id: "ob-" + base, placeholder: "Escreva ou toque no microfone do teclado para ditar", onchange: e => salvar({ obs: e.target.value }) }, r.obs || "")),
    h("button", { class: "btn" + (faltaNoNao(r).length ? " sec" : ""), type: "button", disabled: faltaNoNao(r).length ? true : null,
      onclick: () => { const g = reg(obraView(o.id), it.codigo); if (faltaNoNao(g).length) return;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        alterarItem(o.id, it.codigo, { envSup: new Date().toISOString(), rev: g.rev === "corrigir" || g.rev === "corrigido" ? "corrigido" : "" });
        UI.abertos.delete(key); toast("Problema enviado ao supervisor."); render(); } },
      faltaNoNao(r).length ? "Para enviar falta: " + faltaNoNao(r).join(", ") : "Enviar ao supervisor"),
    h("button", { class: "more", type: "button", onclick: () => { UI.abertos.delete(key); render(); } }, "Fechar (enviar depois)")); }

const nomeLista = l => { const t = String(l.titulo || l.arquivo || "Lista").replace(/^LISTA\s+(DE\s+)?(MATERIAL|MATERIAIS)?\s*[-–]?\s*/i, "").replace(/^LISTA\s+/i, "").trim().toLowerCase(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Lista"; };
/* ---------- listas de materiais: check item a item; o que falta vai ao supervisor a qualquer momento ---------- */
const confDe = (l, n) => { const v = { ...((l.conferencia || {})[n] || {}), ...(((P.mat || {})[l.uid] || {})[n] || {}) }; if (v.s === "div") v.s = "parcial"; return v; };
const MAT_ROT = { ok: "chegou", parcial: "parcial", zero: "não veio" };
const itensConferir = l => (l.itens || []).filter(i => i.cor !== "excluido" && i.cor !== "definir");
const numQtd = q => { const x = parseFloat(String(q || "").replace(",", ".")); return isNaN(x) ? 0 : x; };
const fmtQ = x => String(+(+x).toFixed(2)).replace(".", ",");
// revisão da lista: mudanças por item, itens reabertos para conferir e sobras
const mudDe = (l, n) => ((l.mudancas || {}).itens || {})[n] || null;
const pendRev = l => l.revPend || [];
function etqRev(l, i) { const m = mudDe(l, i.n), r = (l.mudancas || {}).rev;
  if (!m) return i.cor === "novo" ? h("span", { class: "etq etq-novo", text: "Novo" }) : i.cor === "alterado" ? h("span", { class: "etq etq-alt", text: "Alterado" }) : null;
  return m.t === "novo" ? h("span", { class: "etq etq-novo", text: "Novo na R" + r }) : m.t === "alterado" ? h("span", { class: "etq etq-alt", text: "Alterado" }) : h("span", { class: "etq", style: "background:var(--bad);color:#fff", text: "Retirado na R" + r }); }
function blocoSobra(l, i) { const x = (l.sobras || {})[i.n]; if (!x) return null;
  return h("div", { class: "mat-dec espera", style: "margin-top:6px" }, h("b", { text: `Sobra de ${fmtQ(x.q)} ${x.un || ""}: separar e guardar` }),
    x.dest ? h("span", { text: "Guardada" + (x.por ? " · " + x.por : "") }) : null); }
function linhaRetirada(l, i) { const c = confDe(l, i.n), m = mudDe(l, i.n) || {}, q = numQtd(m.de || i.qtd), rec = !c.s ? 0 : c.s === "ok" ? q : c.s === "parcial" ? numQtd(c.rec) : 0;
  return h("div", { class: "mat-linha", style: "opacity:.85" }, h("span", { class: "mat-box", style: "background:#C9D3DB;border-color:#C9D3DB;cursor:default" }, "–"),
    h("div", { class: "it-txt" }, h("span", {}, etqRev(l, i), h("s", { text: i.desc })), h("span", { class: "meta", text: `${i.n.replace(/^R/, "")}. Cód. ${i.cod || "—"} · era ${m.de || i.qtd} ${i.un || ""}` + (rec ? ` · já chegaram ${fmtQ(rec)}` : "") }), blocoSobra(l, i))); }
// item já enviado ao supervisor: travado até ele pedir reposição ou enviar à obra (aí o técnico marca quando chegar)
function matTravado(l, n) {
  const t = (l.travados || {})[n]; if (!t || pendRev(l).includes(n)) return false;
  if (t === "ok") return true;
  const d = ((l.analise || {})[n] || {}).d; return !(d === "reposicao" || d === "enviado"); }
function marcarMat(l, n, patch) {
  if (l.obra && enviado(obraView(l.obra)) && !pendRev(l).includes(n)) { toast("Verificação concluída: a lista está travada."); return; }
  if (matTravado(l, n)) { toast("Item já enviado ao supervisor. Só muda depois da decisão dele."); return; }
  P.mat = P.mat || {}; const atual = confDe(l, n);
  (P.mat[l.uid] = P.mat[l.uid] || {})[n] = { ...atual, ...patch, rev: undefined }; salvarP(); render(); agendarSync(); }
function faltandoDe(l) {
  return itensConferir(l).filter(i => confDe(l, i.n).s !== "ok").map(i => { const c = confDe(l, i.n), prev = numQtd(i.qtd), rec = c.s === "parcial" ? numQtd(c.rec) : 0;
    return { i, rec, falta: Math.max(0, prev - rec), parcial: c.s === "parcial", zero: c.s === "zero", semConferir: !c.s }; }); }
// menu "Verificar lista de material": um cartão por lista (Infra elétrica, Infra hidráulica…); o toque abre a conferência
function menuListas(o, listas) {
  const out = [h("div", { style: "display:flex;flex-direction:column;gap:2px" }, h("b", { style: "font-size:17px", text: "Verificar lista de material" }),
    h("span", { class: "meta", text: "Escolha a lista para conferir item a item, com o PDF ao lado." }))];
  for (const x of listas) {
    const v = itensConferir(x), ok = v.filter(i => confDe(x, i.n).s === "ok").length, sem = v.filter(i => !confDe(x, i.n).s).length, falt = v.length - ok - sem;
    const np = pendRev(x).length;
    const st = np ? ["p-mob", `Revisada · ${np} a conferir`] : !v.length ? ["p-na", "Sem itens"] : sem === v.length ? ["p-na", "Não iniciada"] : sem ? ["p-mob", "Em conferência"] : falt ? ["p-bad", falt + " faltando"] : ["p-ok", "Completa"];
    out.push(h("button", { class: "card lista-menu", onclick: () => { UI.matLista = x.uid; UI.matFiltro = "todos"; UI.matVista = "lista"; render(); scrollTo(0, 0); } },
      h("div", { class: "row" }, h("div", { class: "grow", style: "text-align:left" }, h("b", { style: "font-size:16px", text: nomeLista(x) }),
          h("div", { class: "meta", text: [x.tipo, x.revisao ? "rev. " + x.revisao : "", v.length + " itens"].filter(Boolean).join(" · ") })),
        h("span", { class: "pill " + st[0], text: st[1] }), h("span", { class: "lista-seta", text: "›" })),
      h("div", { class: "prog" }, h("i", { style: `width:${Math.round(ok / (v.length || 1) * 100)}%` })),
      h("div", { class: "meta", style: "text-align:left", text: `${ok} de ${v.length} chegaram` + (falt ? ` · ${falt} faltando` : "") + (sem ? ` · ${sem} a conferir` : "") })));
  }
  return out; }
function telaMateriais(o, listas) {
  if (!listas.some(l => l.uid === UI.matLista)) UI.matLista = null;
  if (!UI.matLista) return menuListas(o, listas);
  UI.matFiltro = UI.matFiltro || "todos";
  const trav = enviado(o);
  const l = listas.find(x => x.uid === UI.matLista), vale = itensConferir(l), fora = (l.itens || []).filter(i => !/^R/.test(i.n)).length - vale.length;
  const ok = vale.filter(i => confDe(l, i.n).s === "ok").length, falt = vale.length - ok, env = (l.envios || []).slice(-1)[0];
  const zeroN = vale.filter(i => confDe(l, i.n).s === "zero").length, semN = vale.filter(i => !confDe(l, i.n).s).length;
  const out = [];
  out.push(h("button", { class: "more", style: "align-self:flex-start;font-size:15px", onclick: () => { UI.matLista = null; render(); scrollTo(0, 0); } }, "‹ Voltar às listas de material"));
  out.push(h("section", { class: "card", style: "display:flex;flex-direction:column;gap:8px" },
    h("div", { class: "row" }, h("div", { class: "grow" }, h("b", { style: "font-size:15px", text: nomeLista(l) }), h("div", { class: "meta", text: [l.tipo, l.revisao ? "rev. " + l.revisao : ""].filter(Boolean).join(" · ") })),
      null),
    h("div", { class: "prog" }, h("i", { style: `width:${Math.round(ok / (vale.length || 1) * 100)}%` })),
    h("div", { class: "meta", text: `${ok} chegaram · ${vale.length - ok - semN} faltando (${zeroN} não veio) · ${semN} a conferir` })));
  // conferência e PDF lado a lado: duas abas na mesma tela, sem sair do app
  UI.matVista = l.pdf ? (UI.matVista || "lista") : "lista";
  if (l.pdf) out.push(h("div", { class: "mat-vista" }, [["lista", enviado(o) ? "☑ Itens e decisões" : "☑ Conferir itens"], ["pdf", "📄 Ver PDF da lista"]].map(([k, t]) =>
    h("button", { "aria-pressed": String(UI.matVista === k), onclick: () => { UI.matVista = k; render(); scrollTo(0, 0); } }, t))));
  if (UI.matVista === "pdf") { out.push(visorPdf(l)); return out; }
  const decs = vale.filter(i => confDe(l, i.n).s !== "ok").map(i => ((l.analise || {})[i.n] || {}).d).filter(Boolean);
  const nRep = decs.filter(d => d === "reposicao").length, nEnv = decs.filter(d => d === "enviado").length;
  const mud = (l.mudancas || {}).itens || {}, nMud = Object.keys(mud).length, pend = pendRev(l);
  if (nMud) { const c = t => Object.values(mud).filter(x => x.t === t).length;
    out.push(h("div", { class: "notice", text: `Lista atualizada para a revisão ${l.mudancas.rev}: ${c("novo")} novo(s), ${c("alterado")} alterado(s), ${c("retirado")} retirado(s).` + (pend.length ? ` Confira só o que mudou: ${pend.length} item(ns).` : "") })); }
  if (trav) out.push(h("div", { class: "notice", style: "background:#DCEAF5;color:#002B49", text: `Verificação concluída em ${dataHora(o.enviadoCampo)}: a lista fica só para leitura` + (pend.length ? `, menos os ${pend.length} item(ns) da revisão.` : ". Em cada item que faltou aparece a decisão do supervisor.") }));
  else if (nRep || nEnv) out.push(h("div", { class: "notice", style: "background:#DCEAF5;color:#002B49", text: "O supervisor respondeu: " + [nRep ? `${nRep} item(ns) com reposição pedida` : "", nEnv ? `${nEnv} já enviado(s) à obra` : ""].filter(Boolean).join(" e ") + ". Quando chegar, marque ✓." }));
  if (env && !trav && !jaEnviado(l, env)) out.push(h("div", { class: "notice ok", text: `Enviado ao supervisor em ${dataHora(env.em)} com ${env.falta} item(ns) faltando. Pode continuar conferindo: quando o material chegar, marque e envie de novo.` }));
  const nTrav = vale.filter(i => matTravado(l, i.n)).length, nLib = vale.filter(i => (l.travados || {})[i.n] && (l.travados || {})[i.n] !== "ok" && !matTravado(l, i.n)).length;
  if (!trav && nTrav) out.push(h("div", { class: "notice", style: "background:#DCEAF5;color:#002B49", text: `🔒 ${nTrav} item(ns) já enviados ao supervisor estão travados.` + (nLib ? ` ${nLib} item(ns) com reposição ou envio do supervisor: marque quando chegar.` : " Os que faltaram destravam quando o supervisor pedir reposição ou enviar à obra.") + (semN ? ` Ainda há ${semN} item(ns) a conferir.` : "") }));
  if (!trav) out.push(h("p", { class: "meta", style: "margin:0", text: "Toque no quadrado quando o item chegar completo. Chegou só uma parte? Toque em “parcial”." }));
  const chaveRev = l.uid + "|" + (l.mudancas || {}).em; if (nMud && UI.matFiltroVisto !== chaveRev) { UI.matFiltroVisto = chaveRev; if (pend.length) UI.matFiltro = "mud"; }
  out.push(h("div", { class: "chips" }, [["todos", "Todos " + vale.length], ...(nMud ? [["mud", "Mudou na revisão " + nMud]] : []), ["sem", "A conferir " + semN], ["falt", "Faltando " + falt], ["ok", "Chegaram " + ok]].map(([k, t]) =>
    h("button", { class: "chip", "aria-pressed": String(UI.matFiltro === k), onclick: () => { UI.matFiltro = k; render(); } }, t))));
  let lista = vale; if (UI.matFiltro === "sem") lista = vale.filter(i => !confDe(l, i.n).s); if (UI.matFiltro === "falt") lista = vale.filter(i => confDe(l, i.n).s !== "ok"); if (UI.matFiltro === "ok") lista = vale.filter(i => confDe(l, i.n).s === "ok");
  if (UI.matFiltro === "mud") lista = (l.itens || []).filter(i => mudDe(l, i.n));
  // busca por nome, código, nº ou fabricante e agrupamento por tipo de material (primeira palavra da descrição)
  const travI = i => (trav && !pend.includes(i.n)) || matTravado(l, i.n);
  const linhaDe = i => /^R/.test(i.n) || (mudDe(l, i.n) || {}).t === "retirado" ? linhaRetirada(l, i) : linhaMat(l, i, travI(i));
  const card = h("section", { class: "card", style: "padding:2px 12px" });
  const montar = () => { const t = semAcento(UI.matBusca || "").trim();
    const achou = t ? lista.filter(i => semAcento([i.n, i.desc, i.cod, i.fab].join(" ")).includes(t)) : lista;
    if (!achou.length) return [h("p", { class: "meta", style: "text-align:center;padding:14px 0", text: t ? `Nenhum item com “${UI.matBusca.trim()}” neste filtro.` : UI.matFiltro === "falt" ? "Nada faltando nesta lista." : "Nenhum item conferido ainda." })];
    if (UI.matAgrupar === false || UI.matFiltro === "mud") return achou.map(linhaDe);
    const g = {}; achou.forEach(i => (g[familia(i.desc)] = g[familia(i.desc)] || []).push(i));
    return Object.keys(g).sort((a, b) => a === "Outros" ? 1 : b === "Outros" ? -1 : a.localeCompare(b)).flatMap(k => { const its = g[k], todosG = vale.filter(i => familia(i.desc) === k);
      const feitos = todosG.filter(i => confDe(l, i.n).s).length, livres = its.filter(i => !confDe(l, i.n).s && !travI(i) && !/^R/.test(i.n));
      return [h("div", { class: "mat-grupo" }, h("div", { class: "grow" }, h("b", { text: k }), h("span", { class: "meta", text: ` · ${feitos}/${todosG.length}` })),
        livres.length && !trav ? h("button", { class: "chip", onclick: () => { P.mat = P.mat || {}; const m = P.mat[l.uid] = P.mat[l.uid] || {};
          livres.forEach(i => { m[i.n] = { ...confDe(l, i.n), s: "ok", rec: "", rev: undefined }; }); salvarP(); render(); agendarSync(); toast(`${k}: ${livres.length} item(ns) marcados como chegou`); } }, `✓ Chegou tudo (${livres.length})`) : null),
        ...its.map(linhaDe)]; }); };
  card.replaceChildren(...montar());
  const busca = h("input", { class: "mat-busca", type: "search", placeholder: "🔍 Buscar por nome ou código do material", value: UI.matBusca || "", autocomplete: "off",
    oninput: e => { UI.matBusca = e.target.value; card.replaceChildren(...montar()); } });
  out.push(h("div", { class: "row", style: "gap:8px;align-items:center" }, busca,
    h("button", { class: "chip", "aria-pressed": String(UI.matAgrupar !== false), onclick: () => { UI.matAgrupar = UI.matAgrupar === false; render(); } }, UI.matAgrupar === false ? "Ordem da lista" : "Por tipo")));
  out.push(card);
  if (fora) out.push(h("p", { class: "meta", style: "margin:0", text: `${fora} item(ns) fora da conferência: excluído(s) ou a definir pela engenharia.` }));
  if (!trav) out.push(botaoEnvioMat(l, env, falt));
  return out; }
const semAcento = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// tipo do material = primeira palavra da descrição (BUCHA, CONDULETE, PARAFUSO…)
function familia(desc) { const w = String(desc || "").trim().split(/[\s_\/]+/)[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z]/g, "");
  return w.length < 2 ? "Outros" : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
// quantidade grande à esquerda: é o que o técnico confere com a peça na mão
const qtdEl = (i, m) => h("div", { class: "mat-qtd" }, h("b", { text: m && m.t === "alterado" ? m.para : (i.qtd || "—") }), h("span", { text: i.un || "" }));
function linhaMat(l, i, trav) {
  if (trav) return linhaMatTravada(l, i);
  const c = confDe(l, i.n), s = c.s || "", prev = numQtd(i.qtd), rec = s === "parcial" ? numQtd(c.rec) : 0, chave = "parc|" + l.uid + "|" + i.n, aberto = s === "parcial" && UI.abertos.has(chave);
  const etq = etqRev(l, i), m = mudDe(l, i.n);
  const box = h("button", { class: "mat-box mat-" + (s || "nada"), "aria-label": "Chegou completo", "aria-pressed": String(s === "ok"),
    onclick: () => { UI.abertos.delete(chave); marcarMat(l, i.n, s === "ok" ? { s: "", rec: "" } : { s: "ok", rec: "" }); } }, s === "ok" ? "✓" : s === "parcial" ? "½" : s === "zero" ? "✕" : "");
  const zero = s === "ok" ? null : h("button", { class: "mat-zero" + (s === "zero" ? " on" : ""), "aria-pressed": String(s === "zero"),
    onclick: () => { UI.abertos.delete(chave); marcarMat(l, i.n, s === "zero" ? { s: "", rec: "" } : { s: "zero", rec: "0" }); } }, s === "zero" ? "não veio ✕" : "não veio");
  const parc = s === "zero" ? null : h("button", { class: "more", style: "padding:2px 0;color:" + (s === "parcial" ? "#8A5A00" : "var(--azul)") ,
    onclick: () => { if (s === "parcial") { aberto ? UI.abertos.delete(chave) : UI.abertos.add(chave); render(); } else { UI.abertos.add(chave); marcarMat(l, i.n, { s: "parcial", rec: String(Math.max(0, Math.ceil(prev) - 1)) }); } } },
    s === "parcial" ? (aberto ? "fechar" : `${fmtQ(rec)}/${i.qtd}`) : s === "ok" ? "" : "parcial");
  const dec = (l.analise || {})[i.n] || {};
  const sitTxt = s === "ok" ? "" : dec.d === "local" ? "Compra local" + (dec.real ? " · " + fmt(dec.real) : "") : dec.d === "realizada" ? "Reposição realizada" + (dec.real ? " · " + fmt(dec.real) : "") : dec.d === "reposicao" ? "Reposição pedida" + (dec.prev ? " · até " + fmt(dec.prev) : "") : dec.d === "enviado" ? "Enviado à obra" + (dec.envio ? " · " + fmt(dec.envio) : "") : dec.d === "aceito" ? "Supervisor: não precisa repor" : "";
  const txt = h("div", { class: "it-txt" }, h("span", { style: s === "ok" ? "color:var(--muted)" : "" }, etq, i.desc),
    h("span", { class: "meta" }, [i.n + ". Cód. " + (i.cod || "—"), i.fab].filter(Boolean).join(" · ") + " · ",
      m && m.t === "alterado" ? h("b", { text: `${m.de} → ${m.para} ${i.un || ""}` }) : (i.qtd || "") + " " + (i.un || "") + (i.orig ? " (calc. " + i.orig + ")" : ""),
      c.rev ? ` · já chegaram ${fmtQ(rec)}, faltam ${fmtQ(prev - rec)} — confirme` : ""),
    sitTxt ? h("span", {}, h("span", { class: "mat-sit " + dec.d, text: sitTxt })) : null, blocoSobra(l, i));
  const parcEl = !aberto ? null : (h("div", { class: "mat-parc" }, h("span", { class: "grow", text: "Chegaram" }),
    h("button", { class: "it-b", onclick: () => marcarMat(l, i.n, { s: "parcial", rec: String(Math.max(0, rec - 1)) }) }, "−"),
    h("input", { type: "number", inputmode: "decimal", value: fmtQ(rec).replace(",", "."), style: "width:70px;text-align:center", onchange: e => { const r = numQtd(e.target.value); if (r >= prev) { UI.abertos.delete(chave); marcarMat(l, i.n, { s: "ok", rec: "" }); } else marcarMat(l, i.n, { s: "parcial", rec: String(r) }); } }),
    h("span", { class: "meta", text: "de " + i.qtd }),
    h("button", { class: "it-b", onclick: () => { const r = rec + 1; if (r >= prev) { UI.abertos.delete(chave); marcarMat(l, i.n, { s: "ok", rec: "" }); } else marcarMat(l, i.n, { s: "parcial", rec: String(r) }); } }, "+")));
  return h("div", { class: "mat-linha com-qtd" + (s === "zero" ? " mat-l-zero" : "") }, box, qtdEl(i, m), txt, h("div", { class: "mat-acoes" }, parc, zero), parcEl); }
// depois da conclusão: a lista fica só para leitura e cada item que faltou mostra a decisão do supervisor
function textoDecisao(dec) {
  if (dec.d === "reposicao") return "Reposição pedida" + (dec.prev ? " · entrega até " + fmt(dec.prev) : "") + (dec.sr ? " · " + dec.sr : "");
  if (dec.d === "enviado") return "Enviado à obra" + (dec.envio ? " em " + fmt(dec.envio) : "");
  if (dec.d === "aceito") return "Aceito sem reposição";
  if (dec.d === "local") return "Compra local" + (dec.real ? " em " + fmt(dec.real) : "");
  if (dec.d === "realizada") return "Reposição realizada" + (dec.real ? " em " + fmt(dec.real) : "") + (dec.sr ? " · " + dec.sr : "");
  return ""; }
function linhaMatTravada(l, i) {
  const c = confDe(l, i.n), s = c.s || "", prev = numQtd(i.qtd), rec = s === "parcial" ? numQtd(c.rec) : 0, dec = (l.analise || {})[i.n] || {};
  const etq = etqRev(l, i), m = mudDe(l, i.n);
  const box = h("span", { class: "mat-box mat-" + (s || "nada"), style: "cursor:default", "aria-label": s === "ok" ? "Chegou" : "Faltou" }, s === "ok" ? "✓" : s === "parcial" ? "½" : s === "zero" ? "✕" : "");
  const conf = s === "ok" ? "Chegou completo" : s === "zero" ? "Não veio" : s === "parcial" ? `Chegou ${fmtQ(rec)} de ${i.qtd}` : "Sem conferir";
  const txt = h("div", { class: "it-txt" }, h("span", { style: s === "ok" ? "color:var(--muted)" : "" }, etq, i.desc),
    h("span", { class: "meta", text: [i.n + ". Cód. " + (i.cod || "—"), i.fab, m && m.t === "alterado" ? `${m.de} → ${m.para} ${i.un || ""}` : (i.qtd || "") + " " + (i.un || "")].filter(Boolean).join(" · ") + " · " + conf }), blocoSobra(l, i));
  if (s !== "ok") txt.append(dec.d
    ? h("div", { class: "mat-dec " + dec.d }, h("b", { text: (["aceito", "realizada", "local"].includes(dec.d) ? "✓ Pendência concluída pelo supervisor: " : "Decisão do supervisor: ") + textoDecisao(dec) }),
        dec.obs ? h("span", { text: "Observação: " + dec.obs }) : null,
        h("span", { class: "meta", text: [dec.por, dec.em ? dataHora(dec.em) : ""].filter(Boolean).join(" · ") }))
    : h("div", { class: "mat-dec espera" }, h("b", { text: "Aguardando a decisão do supervisor" })));
  return h("div", { class: "mat-linha com-qtd" + (s === "zero" ? " mat-l-zero" : "") }, box, qtdEl(i, m), txt); }
// assinatura da conferência: muda quando o técnico marca algo. Igual à do último envio = nada novo para mandar
const sigMat = l => JSON.stringify(itensConferir(l).map(i => { const c = confDe(l, i.n); return [i.n, c.s || "", c.s === "parcial" ? String(c.rec) : ""]; }));
function jaEnviado(l, env) {
  if (!env) return false;
  const guardada = localStorage.getItem("ckt-envsig-" + l.uid);
  if (guardada) return guardada === sigMat(l);
  const f = faltandoDe(l);   // enviado de outro aparelho: compara os números do último envio
  return env.falta === f.length && (env.zero === undefined || env.zero === f.filter(x => x.zero).length) && (env.sem === undefined || env.sem === f.filter(x => x.semConferir).length); }
function botaoEnvioMat(l, env, falt) {
  if (UI.enviandoMat) return h("button", { class: "btn wa", style: "min-height:52px", disabled: true }, "Enviando…");
  if (jaEnviado(l, env)) return h("div", { class: "env-ok" },
    h("b", { text: `✓ Enviado ao supervisor ${dataHora(env.em)}` }),
    h("span", { text: (falt ? `${falt} item(ns) faltando` : "Material completo") + " · nada mudou desde o último envio. Não precisa enviar de novo." }),
    h("span", { class: "meta", text: "Quando chegar material, marque o item: o botão de envio volta a aparecer." }));
  return h("button", { class: "btn wa", style: "min-height:52px", onclick: () => folhaEnvioMat(l) },
    (env ? "Enviar atualização ao supervisor · " : "Enviar o que falta ao supervisor · ") + falt); }
function avisoEnviado(l, falt, obs) {
  const fundo = h("div", { class: "mat-folha-fundo", onclick: e => { if (e.target === fundo) fundo.remove(); } },
    h("div", { class: "mat-folha", style: "text-align:center;align-items:center" },
      h("div", { style: "width:64px;height:64px;border-radius:50%;background:var(--ok);color:#fff;font-size:36px;font-weight:800;display:grid;place-items:center", text: "✓" }),
      h("b", { style: "font-size:18px", text: "Enviado ao supervisor" }),
      h("span", { text: `${nomeLista(l)} · ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` }),
      h("span", { class: "meta", text: (falt ? `${falt} item(ns) faltando foram para o supervisor resolver.` : "Lista completa: o supervisor foi avisado.") + (obs ? ` Observação: “${obs}”.` : "") }),
      h("span", { class: "meta", text: "Não precisa enviar de novo. Quando chegar material, marque o item e envie a atualização." }),
      h("button", { class: "btn wa", style: "width:100%", onclick: () => fundo.remove() }, "OK")));
  document.body.append(fundo); }
function folhaEnvioMat(l) {
  const f = faltandoDe(l), vale = itensConferir(l);
  const obs = h("textarea", { placeholder: "Observação (opcional) · pode ditar pelo microfone do teclado", style: "min-height:60px" });
  const fundo = h("div", { class: "mat-folha-fundo", onclick: e => { if (e.target === fundo) fundo.remove(); } },
    h("div", { class: "mat-folha" },
      h("b", { style: "font-size:16px", text: "Enviar ao supervisor" }),
      h("span", { class: "meta", text: f.length ? `${vale.length - f.length} de ${vale.length} itens chegaram. Estes ${f.length} vão para o supervisor como pendência de material:` : `Todos os ${vale.length} itens chegaram. O supervisor recebe a lista completa.` }),
      f.length ? h("div", { class: "mat-falt" }, f.map(x => h("div", {}, h("span", { class: "grow", text: x.i.desc }), h("b", { style: x.semConferir ? "color:var(--muted)" : "", text: x.semConferir ? "não conferido" : x.zero ? `não veio · ${fmtQ(x.falta)} ${x.i.un || ""}` : `faltam ${fmtQ(x.falta)} ${x.i.un || ""} (chegaram ${fmtQ(x.rec)})` })))) : null,
      obs,
      h("div", { class: "row", style: "gap:8px" }, h("button", { class: "btn sec", style: "flex:0 0 auto", onclick: () => fundo.remove() }, "Voltar"),
        h("button", { class: "btn wa", style: "flex:1", onclick: async () => { fundo.remove(); UI.enviandoMat = true; render();
          try { await sincronizar(); const sig = sigMat(l), nf = faltandoDe(l).length;
            await api({ acao: "salvarConferencia", uid: l.uid, conferencia: (P.mat || {})[l.uid] || {}, enviar: true, obs: obs.value.trim() }); if (P.mat) delete P.mat[l.uid]; salvarP();
            try { localStorage.setItem("ckt-envsig-" + l.uid, sig); } catch (e) { }
            await sincronizar(); avisoEnviado(l, nf, obs.value.trim()); }
          catch (e) { toast(e.message && !/fetch/i.test(e.message) ? e.message : "Sem conexão. A conferência fica guardada; envie de novo quando tiver sinal."); }
          finally { UI.enviandoMat = false; render(); } } }, "Enviar agora"))));
  document.body.append(fundo); }
/* visor do PDF dentro do app (fica guardado no celular para abrir sem sinal) */
const PDFS = {};
function visorPdf(l) {
  const box = h("div", { class: "card", style: "padding:8px;display:flex;flex-direction:column;gap:8px" },
    h("div", { class: "row" }, h("span", { class: "meta grow", text: (l.arquivo || "PDF") + " · use dois dedos para ampliar" }),
      h("button", { class: "btn sec", style: "padding:7px 12px;font-size:13px", onclick: () => { UI.matVista = "lista"; render(); scrollTo(0, 0); } }, "Voltar à conferência")));
  const pags = h("div", { class: "pdf-pags" }, h("p", { class: "meta", style: "text-align:center", text: "Abrindo o PDF…" }));
  box.append(pags);
  (async () => {
    try {
      if (!window.pdfjsLib) throw new Error("Leitor de PDF não carregou. Atualize a página.");
      let dados = PDFS[l.uid];
      if (!dados) { const salvo = await fGet("pdf:" + l.uid).catch(() => null);
        if (salvo && salvo.b64) dados = salvo.b64;
        else { if (!navigator.onLine) throw new Error("Sem internet para baixar o PDF desta lista."); const r = await api({ acao: "verPdfLista", uid: l.uid }); dados = r.b64; fPut("pdf:" + l.uid, { b64: dados }).catch(() => { }); }
        PDFS[l.uid] = dados; }
      const bin = atob(dados), arr = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
      const doc = await pdfjsLib.getDocument({ data: arr, isEvalSupported: false }).promise;
      pags.replaceChildren();
      const larg = Math.max(320, pags.clientWidth || 360);
      for (let p = 1; p <= doc.numPages; p++) {
        const pg = await doc.getPage(p), v1 = pg.getViewport({ scale: 1 }), esc = (larg / v1.width) * Math.min(3, (window.devicePixelRatio || 1) * 1.5);
        const vp = pg.getViewport({ scale: esc }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.style.width = "100%"; cv.style.height = "auto";
        await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise; pags.append(cv); }
    } catch (e) { pags.replaceChildren(h("p", { class: "notice erro", text: e.message || "Não consegui abrir o PDF." })); }
  })();
  return box; }
async function abrirPdfLista(l) {
  if (!navigator.onLine) { toast("Sem internet para abrir o PDF."); return; }
  toast("Abrindo o PDF…");
  try { const r = await api({ acao: "verPdfLista", uid: l.uid });
    const bin = atob(r.b64), arr = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    const url = URL.createObjectURL(new Blob([arr], { type: "application/pdf" })); window.open(url, "_blank"); }
  catch (e) { toast(e.message || "Não consegui abrir o PDF."); } }

async function enviarChecklist(o, extra) {
  if (UI.enviando) return;
  if (!CENTRAL.url) {   // sem central: marca como enviado no celular e gera o Excel da obra para o supervisor importar
    LK[o.id] = { ...(LK[o.id] || {}), enviadoCampo: new Date().toISOString(), enviadoPor: C.autor || "", analise: "" }; salvarLK();
    render(); exportarExcel([o.id]); toast("Checklist marcado como enviado. Mande o Excel ao supervisor."); return; }
  if (!navigator.onLine) { toast("Sem internet. Conecte-se para enviar ao supervisor."); return; }
  UI.enviando = true; render();
  try {
    await sincronizar();   // primeiro manda as respostas que ainda estão no celular
    if (Object.values(P.itens).some(p => p.obra === o.id)) throw new Error("Ainda há respostas ou fotos no celular que não chegaram à central. Tente de novo.");
    if ((o.listas || []).some(l => P.mat && P.mat[l.uid] && Object.keys(P.mat[l.uid]).length)) throw new Error("Ainda há conferência de material no celular que não chegou à central. Tente de novo.");
    await api({ acao: "enviarChecklist", obra: o.id, ...(extra || {}) });
    UI.enviando = false; await sincronizar();
    toast("Verificação concluída. O supervisor foi avisado.");
  } catch (e) { toast(e.codigo ? "Senha incorreta. Entre de novo." : (e.message && e.message !== "Failed to fetch" ? e.message : "Sem conexão com a central. Tente de novo.")); }
  finally { UI.enviando = false; render(); } }

let ultimaPos = null;
function posicao() {   // localização do celular na hora da foto (o técnico autoriza uma vez)
  if (ultimaPos && Date.now() - ultimaPos.t < 120000) return Promise.resolve(ultimaPos);
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(ok => { const t = setTimeout(() => ok(null), 9000);
    navigator.geolocation.getCurrentPosition(p => { clearTimeout(t); ultimaPos = { lat: p.coords.latitude, lon: p.coords.longitude, prec: p.coords.accuracy, t: Date.now() }; ok(ultimaPos); },
      () => { clearTimeout(t); ok(null); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }); }); }
async function reduzir(file, o, it) {
  const [bmp, pos] = await Promise.all([createImageBitmap(file), posicao()]); const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0, c.width, c.height);
  // carimbo: obra e item, data e hora, coordenadas
  const agora = new Date(), dt = agora.toLocaleDateString("pt-BR") + " " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const linhas = [(o ? o.id + (o.nome ? " · " + o.nome : "") : "") + (it ? " · " + it.codigo : ""), dt + (C.autor ? " · " + C.autor : ""),
    pos ? `Lat ${pos.lat.toFixed(6)}  Lon ${pos.lon.toFixed(6)}  (±${Math.round(pos.prec)} m)` : "Localização não disponível"].filter(Boolean);
  const fs = Math.max(14, Math.round(c.width / 48)), pad = Math.round(fs * 0.6), alt = linhas.length * fs * 1.3 + pad * 2;
  g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(0, c.height - alt, c.width, alt);
  g.fillStyle = "#fff"; g.font = `600 ${fs}px Montserrat, Arial, sans-serif`; g.textBaseline = "top";
  linhas.forEach((l, i) => g.fillText(l, pad, c.height - alt + pad + i * fs * 1.3, c.width - pad * 2));
  return c.toDataURL("image/jpeg", 0.8); }
async function dadosFoto(ref) {
  const loc = await fGet(ref); if (loc && loc.dataUrl) return loc.dataUrl;
  if (ref.startsWith("d:") && CENTRAL.url && navigator.onLine) { try { const r = await api({ acao: "verFoto", id: ref.slice(2) }); const d = "data:image/jpeg;base64," + r.b64; await fPut(ref, { dataUrl: d }); return d; } catch (e) { } }
  return null; }
async function mostrarFoto(ref, ph) {
  const d = await dadosFoto(ref);
  const alvo = ph.firstChild && ph.firstChild.nodeType === 3 ? ph.firstChild : null;
  if (!d) { if (alvo) alvo.textContent = "Foto na central (sem internet)"; return; }
  const img = h("img", { src: d, alt: "Foto de evidência" }); if (alvo) alvo.replaceWith(img); else ph.prepend(img);
  ph.onclick = () => { const lb = h("div", { class: "lightbox", onclick: () => lb.remove() }, h("img", { src: d, alt: "Foto" })); document.body.append(lb); }; }

function telaConfig() {
  topo("Mais opções", C.autor || "", "");
  const kids = [
    h("div", { class: "card" }, h("b", { text: "Técnico" }), h("p", { class: "meta", style: "margin:4px 0 0", text: (C.autor || "") + " · você vê só as obras liberadas para você." })),
    CENTRAL.url ? null : h("button", { class: "btn wa", onclick: () => exportarExcel(null) }, "Exportar minhas obras (Excel)")].filter(Boolean);
  if (CENTRAL.url) kids.push(h("div", { class: "card" }, h("b", { text: "Central" }),
      h("p", { class: "meta", text: E.ultimaSync ? "Última sincronização: " + new Date(E.ultimaSync).toLocaleString("pt-BR") : "Ainda não sincronizou." }),
      h("p", { class: "meta", text: nPend() ? nPend() + " alteração(ões) aguardando envio." : "Nada pendente neste celular." }),
      h("button", { class: "btn sec", onclick: () => sincronizar() }, "Sincronizar agora")));
  else kids.push(h("div", { class: "notice", text: "Os dados ficam salvos neste celular. Envie o PDF ou o Excel ao supervisor." }));
  kids.push(h("button", { class: "btn sec", onclick: () => { if (CENTRAL.url && nPend()) { toast("Sincronize antes de sair: há alterações não enviadas."); return; } C = { token: "", autor: "", usuario: C.usuario || "" }; salvarC(); ir(""); } }, "Sair (trocar de técnico)"));
  kids.push(h("p", { class: "meta", style: "text-align:center", text: "Checklist ECTAS · versão de teste · " + itensAtivos().length + " itens padrão" }));
  $("#main").replaceChildren(...kids); }

/* ---------- compartilhar arquivos ---------- */
async function entregar(blob, nome, texto) {
  const file = new File([blob], nome, { type: blob.type });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: nome, text: texto }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  const a = h("a", { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast("Arquivo baixado: " + nome); }

function exportarExcel(ids) {
  if (!window.XLSX) { toast("Aguarde o app terminar de carregar."); return; }
  const d = s => s ? new Date(s + "T12:00:00") : "";
  const O = [["ID Obra", "Obra / Empreendimento", "Cliente", "Cidade/UF", "Modelo / Tipo de ETE", "Responsável ECTAS", "Técnico responsável", "Contato do cliente", "Telefone / E-mail", "Data da verificação", "Previsão de mobilização", "Data real de mobilização", "Situação da obra", "Observações gerais", "Checklist enviado pelo técnico em"]];
  const R = [["ID Obra", "Código item", "Categoria", "Item de verificação", "Etapa limite", "Status", "Parte responsável", "Responsável (nome)", "Data prevista", "Data conclusão", "Evidência (link foto/doc)", "Observações / Pendências", "Última atualização", "Atualizado por"]];
  for (const o of (ids || idsObras()).slice().sort().map(obraView).filter(Boolean)) {
    O.push([o.id, o.nome, o.cliente, o.cidade, o.modelo, o.respEctas, o.tecnico || C.autor, o.contato, o.telefone, d(o.dataVerificacao), d(o.previsaoMob), d(o.dataRealMob), o.situacao, o.obs, o.enviadoCampo ? new Date(o.enviadoCampo) : ""].map(x => x == null ? "" : x));
    for (const it of itensAtivos(o)) { const r = reg(o, it.codigo);
      R.push([o.id, it.codigo, it.categoria, it.item, it.etapa, r.status || "", r.parte || "", r.resp || "", d(r.prev), d(r.concl),
        [r.link, (r.fotos || []).length ? r.fotos.length + " foto(s)" : ""].filter(Boolean).join(" | "), r.obs || "", r.em ? new Date(r.em) : "", r.por || ""]); } }
  const wb = XLSX.utils.book_new();
  const w1 = XLSX.utils.aoa_to_sheet(O, { cellDates: true, dateNF: "dd/mm/yyyy" }), w2 = XLSX.utils.aoa_to_sheet(R, { cellDates: true, dateNF: "dd/mm/yyyy" });
  w1["!cols"] = [12, 32, 24, 16, 22, 20, 20, 20, 22, 13, 13, 13, 18, 40, 18].map(w => ({ wch: w })); w2["!cols"] = [12, 10, 13, 52, 13, 14, 13, 20, 12, 12, 26, 42, 16, 18].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, w1, "OBRAS"); XLSX.utils.book_append_sheet(wb, w2, "REGISTRO");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx", cellDates: true });
  entregar(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Checklist_ECTAS_${hoje()}.xlsx`, "Checklist de pré-instalação ECTAS"); }

let logoData = null;
async function enviarPdf(o) {
  if (!window.jspdf) { toast("Aguarde o app terminar de carregar."); return; }
  toast("Gerando PDF…");
  if (!logoData) { const b = await (await fetch("../logo.png")).blob(); logoData = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); }
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, M = 12, r = resumo(o); let y = 12;
  const NAVY = [0, 43, 73], CINZA = [96, 96, 96];
  const cab = () => { doc.addImage(logoData, "PNG", M, 8, 34, 9); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...NAVY);
    doc.text("CHECKLIST DE INSTALAÇÃO", W - M, 12, { align: "right" }); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA);
    doc.text(o.id + " · " + (o.nome || ""), W - M, 16.5, { align: "right" }); doc.setDrawColor(102, 211, 205); doc.setLineWidth(0.8); doc.line(M, 20, W - M, 20); y = 25; };
  cab();
  doc.setFontSize(9); doc.setTextColor(29, 29, 27);
  const linhasInfo = [["Obra", o.nome], ["Cliente", o.cliente], ["Cidade/UF", o.cidade], ["Modelo", o.modelo], ["Responsável ECTAS", o.respEctas], ["Contato do cliente", [o.contato, o.telefone].filter(Boolean).join(" · ")],
    ["Previsão de mobilização", fmt(o.previsaoMob)], ["Checagem", (() => { const q = resumoCampo(o); return q.sim + " Sim · " + q.nao + " Não · " + q.na + " N/A · " + q.vazio + " sem resposta (de " + q.total + " itens)"; })()]];
  for (const [k, v] of linhasInfo) { if (!v) continue; doc.setFont("helvetica", "bold"); doc.text(k + ":", M, y); doc.setFont("helvetica", "normal");
    const t = doc.splitTextToSize(String(v), W - 2 * M - 42); doc.text(t, M + 42, y); y += 4.6 * t.length; }
  y += 3;
  const cols = [[M, 15, "Cód."], [M + 15, 70, "Item"], [M + 85, 22, "Resposta"], [M + 107, 28, "Responsável"], [M + 135, 18, "Prazo"], [M + 153, W - 2 * M - 153, "Observações"]];
  const cabTab = () => { doc.setFillColor(...NAVY); doc.rect(M, y - 4, W - 2 * M, 6, "F"); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    for (const c of cols) doc.text(c[2], c[0] + 1, y); y += 4; doc.setTextColor(29, 29, 27); doc.setFont("helvetica", "normal"); };
  cabTab();
  const cor = { "Concluído": [30, 123, 74], "Em andamento": [163, 18, 42], "Pendente": [163, 18, 42], "Não aplicável": [96, 96, 96], "": [138, 90, 0] };
  let catAtual = "";
  const ordem = [...new Set(itensAtivos(o).map(i => i.categoria))];
  for (const it of ordem.flatMap(c => itensAtivos(o).filter(i => i.categoria === c))) {
    const g = reg(o, it.codigo), s = g.status || "";
    const cel = [it.codigo, it.item, g.status === "Concluído" ? "Sim" : g.status === "Não aplicável" ? "Não se aplica" : g.status ? "Não" : "Sem resposta", [g.parte, g.resp].filter(Boolean).join(" - "), g.concl ? "Ok " + fmt(g.concl).slice(0, 5) : g.prev ? fmt(g.prev) : "", g.obs || ""];
    const quebras = cel.map((t, i) => doc.splitTextToSize(String(t), cols[i][1] - 2));
    const alt = Math.max(...quebras.map(q => q.length)) * 3.4 + 2.2;
    if (it.categoria !== catAtual) { if (y + 6 + alt > 285) { doc.addPage(); cab(); cabTab(); }
      catAtual = it.categoria; doc.setFont("helvetica", "bold"); doc.setTextColor(0, 115, 168); doc.text(catAtual.toUpperCase(), M, y + 3); y += 5; doc.setFont("helvetica", "normal"); doc.setTextColor(29, 29, 27); }
    if (y + alt > 285) { doc.addPage(); cab(); cabTab(); }
    quebras.forEach((q, i) => { if (i === 2) { doc.setTextColor(...cor[s]); doc.setFont("helvetica", "bold"); } doc.text(q, cols[i][0] + 1, y + 2.6); doc.setTextColor(29, 29, 27); doc.setFont("helvetica", "normal"); });
    y += alt; doc.setDrawColor(213, 222, 229); doc.setLineWidth(0.2); doc.line(M, y - 1, W - M, y - 1); }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7); doc.setTextColor(...CINZA);
    doc.text("Gerado em " + new Date().toLocaleString("pt-BR") + (C.autor ? " por " + C.autor : "") + " · ECTAS Saneamento", M, 292); doc.text(i + "/" + n, W - M, 292, { align: "right" }); }
  const pend = itensAtivos(o).filter(it => !["Concluído", "Não aplicável"].includes(stOf(o, it.codigo)));
  const texto = `Checklist de pré-instalação - ${o.id} ${o.nome || ""}\n${resumoCampo(o).sim} Sim · ${resumoCampo(o).nao} Não · ${resumoCampo(o).na} N/A · ${resumoCampo(o).vazio} sem resposta` +
    (r.pendMob ? `\nItens de mobilização ainda sem Sim: ${itensAtivos(o).filter(it => it.etapa === "Mobilização" && pend.includes(it)).map(it => it.codigo).join(", ")}` : "");
  entregar(doc.output("blob"), `Checklist ${o.id} ${hoje()}.pdf`, texto); }

/* abas das partes ficam presas logo abaixo do cabeçalho ao rolar */
const medirTopo = () => document.documentElement.style.setProperty("--topo", ($("#topo") ? $("#topo").offsetHeight : 0) + "px");
if (window.ResizeObserver) new ResizeObserver(medirTopo).observe($("#topo")); addEventListener("resize", medirTopo);
/* ---------- início ---------- */

UI.rota = lerHash(); render(); processarLink();
if (!CENTRAL.url) setSync("Salvo neste celular. Envie o PDF ou o Excel ao supervisor."); else sincronizar();

/* ---------- atualização automática: quando sai versão nova, a página recarrega sozinha (os dados ficam salvos) ---------- */
const VERSAO_JS = ((document.querySelector('script[src*="app.js?v="]') || {}).src || "").replace(/.*[?&]v=(\d+).*/, "$1");
async function checarVersao() {
  try {
    const t = await (await fetch(location.href.split("#")[0].split("?")[0] + "?cb=" + Date.now(), { cache: "no-store" })).text();
    const v = (t.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!v || !VERSAO_JS || v === VERSAO_JS) return;
    const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;   // não atrapalha quem está digitando
    if (sessionStorage.getItem("ck-recarregou") === v) return; sessionStorage.setItem("ck-recarregou", v);
    location.reload();
  } catch (e) { } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checarVersao(); });
setInterval(checarVersao, 5 * 60000); setTimeout(checarVersao, 5000);
