/* Painel do Supervisor - Checklist de Pré-Instalação ECTAS · VERSÃO DE TESTE
   Só leitura. Lê a central (Google Apps Script) com a senha do supervisor,
   ou, enquanto a central não estiver ligada, os arquivos Excel enviados pela equipe. */
"use strict";
const CENTRAL = window.CENTRAL || { url: "" };
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ler = (k, p) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? p : v; } catch (e) { return p; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
let D = ler("supt-dados", { obras: {}, itens: [], fonte: "", em: null });   // dados em uso
const ssGet = k => { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }, ssSet = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) { } };
let TOKEN = ssGet("supt-token"), NOME = ler("supt-nome", "");   // sessão do supervisor (usuário e senha próprios, criados pelo gerente)
let FILA = ler("supt-fila", []), enviandoFila = false, timerFila = null;   // fila de gravação (ver o fim do arquivo)
const UI = { rascunhos: ler("supt-rasc", {}), aba: "obras", filtro: "ativas", busca: "", ano: new Date().getFullYear(), obra: null, form: null, link: null, carregando: false, erro: "" };
const SITUACOES = ["Em pré-instalação", "Mobilizada", "Instalação concluída", "Suspensa", "Cancelada"];
const ROTULO = { "Concluído": "Sim", "Pendente": "Não", "Em andamento": "Não", "Não aplicável": "Não se aplica", "": "Sem resposta" };
const APP_CAMPO = "https://instalacao-ectas.github.io/checklist/";

const $ = s => document.querySelector(s);
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue;
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); }
  for (const k of kids.flat()) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e; };
const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const fmt = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";
const dias = (a, b) => Math.round((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5);
const pct = x => Math.round(x * 100) + "%";

/* ---------- regras (as mesmas do app e da planilha) ---------- */
const itensAtivos = () => ((D.itens && D.itens.length) ? D.itens : ITENS_BASE()).filter(i => i.ativo !== false);
const reg = (o, c) => (o.checklist || {})[c] || {};
function situacaoPrazo(r) { const s = r.status || "Pendente";
  if (s === "Não aplicável") return "N/A";
  if (s === "Concluído") return (!r.prev || !r.concl) ? "Concluído" : r.concl <= r.prev ? "Concluído no prazo" : "Concluído com atraso";
  if (!r.prev) return "Sem data prevista"; return r.prev < hoje() ? "Atrasado" : "No prazo"; }
function resumo(o) { let apl = 0, conc = 0, pendMob = 0, atras = 0, and = 0;
  for (const it of itensAtivos()) { const r = reg(o, it.codigo), s = r.status || "Pendente";
    if (s !== "Não aplicável") apl++; if (s === "Concluído") conc++; if (s === "Em andamento") and++;
    if (it.etapa === "Mobilização" && s !== "Concluído" && s !== "Não aplicável") pendMob++;
    if (situacaoPrazo(r) === "Atrasado") atras++; }
  const lib = o.dataRealMob ? { t: "MOBILIZADA", c: "p-mob" } : pendMob === 0 ? { t: "LIBERADA", c: "p-ok" } : { t: "NÃO LIBERADA", c: "p-bad" };
  return { apl, conc, and, pendMob, atras, pct: apl ? conc / apl : 0, lib }; }
const obras = () => Object.values(D.obras || {}).sort((a, b) => (a.previsaoMob || "9999").localeCompare(b.previsaoMob || "9999"));
const encerrada = o => ["Instalação concluída", "Cancelada"].includes(o.situacao);

/* ---------- fontes de dados ---------- */
async function api(corpo) {
  const r = await fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...corpo, token: TOKEN }) });
  const j = await r.json(); if (!j.ok) { const e = new Error(j.erro === "sessao" ? "Sua sessão terminou. Entre de novo." : (j.erro || "erro")); e.senha = j.erro === "sessao"; throw e; } return j; }
function encerrarSessao(msg) { TOKEN = ""; ssSet("supt-token", ""); UI.erro = msg || ""; UI.carregando = false; render(); }
async function subirLocais() {
  if (D.fonte === "central" || D.migrado) return;
  const tecs = D.tecnicos || [], obs = Object.values(D.obras || {});
  if (!tecs.length && !obs.length) return;
  toast("Enviando para a central as obras cadastradas neste navegador…");
  for (const t of tecs) await api({ acao: "supSalvarTecnico", tecnico: t });
  for (const o of obs) { const d = { ...o }; delete d.checklist; await api({ acao: "supSalvarObra", obra: d });
    const mud = Object.entries(o.checklist || {}).filter(([, g]) => g && g.status).map(([cod, g]) => ({ obra: o.id, cod, dados: g }));
    if (mud.length) await api({ acao: "supSalvarRespostas", mudancas: mud }); }
  D.migrado = true; gravar("supt-dados", D);
  toast(`${obs.length} obra(s) e ${tecs.length} técnico(s) enviados para a central.`); }
async function carregarCentral() {
  UI.carregando = true; UI.erro = ""; render();
  try { await subirLocais(); } catch (e) { if (e.senha) return encerrarSessao(e.message); }
  try { const r = await api({ acao: "supCarregar" }); const ob = {}, lixo = []; for (const o of r.obras || []) { if (o.situacao === "Excluída") lixo.push(o); else ob[o.id] = o; }
    for (const m of FILA) { const x = ob[m.obra]; if (x) x.checklist = { ...(x.checklist || {}), [m.cod]: m.dados }; }   // o que ainda não chegou à central continua valendo
    D = { obras: ob, lixeira: lixo, itens: r.itens || [], tecnicos: r.tecnicos || [], fonte: "central", em: new Date().toISOString(), planilha: r.planilha || "", eu: r.eu || null, config: r.config || {},
      usuarios: r.usuarios || [], obrasDiario: r.obrasDiario || [], obrasAgenda: r.obrasAgenda || [], agendaOk: !!r.agendaOk, supervisores: r.supervisores || [], diario: r.diario || {} }; gravar("supt-dados", D);
    if (D.eu && D.eu.nome) { NOME = D.eu.nome; gravar("supt-nome", NOME); }
  } catch (e) { if (e.senha) return encerrarSessao(e.message); else if (e.message && e.message !== "erro" && !/fetch/i.test(e.message)) UI.erro = e.message; else UI.erro = "Não foi possível falar com a central. Mostrando os últimos dados carregados."; }
  UI.carregando = false; render(); }

const dIso = v => { if (v instanceof Date && !isNaN(v)) return v.getFullYear() + "-" + String(v.getMonth() + 1).padStart(2, "0") + "-" + String(v.getDate()).padStart(2, "0");
  const s = String(v || "").trim(); let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`; m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ""; };
const tIso = v => v instanceof Date && !isNaN(v) ? v.toISOString() : (String(v || "") ? new Date(v).toISOString() : "");
async function importar(arquivos) {
  let nObras = 0, nItens = 0; const base = D.fonte === "arquivos" ? D : { obras: {}, itens: [], tecnicos: D.tecnicos || [], fonte: "arquivos" };
  const cat = new Map((base.itens || []).map(i => [i.codigo, i]));
  for (const f of arquivos) {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const so = wb.Sheets["OBRAS"], sr = wb.Sheets["REGISTRO"];
      if (!so || !sr) { UI.erro = `O arquivo ${f.name} não é uma exportação do app (faltam as abas OBRAS e REGISTRO).`; continue; }
      for (const r of XLSX.utils.sheet_to_json(so, { defval: "" })) { const id = String(r["ID Obra"] || "").trim().toUpperCase(); if (!id) continue;
        const o = base.obras[id] || (base.obras[id] = { id, checklist: {} }); nObras++;
        const map = { nome: "Obra / Empreendimento", cliente: "Cliente", cidade: "Cidade/UF", modelo: "Modelo / Tipo de ETE", respEctas: "Responsável ECTAS", tecnico: "Técnico responsável", contato: "Contato do cliente", telefone: "Telefone / E-mail", situacao: "Situação da obra", obs: "Observações gerais" };
        for (const [k, c] of Object.entries(map)) if (String(r[c] || "").trim()) o[k] = String(r[c]).trim();
        for (const [k, c] of [["dataVerificacao", "Data da verificação"], ["previsaoMob", "Previsão de mobilização"], ["dataRealMob", "Data real de mobilização"]]) if (dIso(r[c])) o[k] = dIso(r[c]);
        const env = r["Checklist enviado pelo técnico em"]; if (env && tIso(env) && (!o.enviadoCampo || tIso(env) > o.enviadoCampo)) { o.enviadoCampo = tIso(env); o.enviadoPor = o.tecnico || ""; o.analise = ""; } }
      for (const r of XLSX.utils.sheet_to_json(sr, { defval: "" })) { const id = String(r["ID Obra"] || "").trim().toUpperCase(), cod = String(r["Código item"] || "").trim(); if (!id || !cod) continue;
        if (!cat.has(cod)) cat.set(cod, { codigo: cod, categoria: r["Categoria"], item: r["Item de verificação"], etapa: r["Etapa limite"] || "Mobilização", ativo: true });
        const o = base.obras[id] || (base.obras[id] = { id, checklist: {} });
        const novo = { status: r["Status"] || "", parte: r["Parte responsável"], resp: r["Responsável (nome)"], prev: dIso(r["Data prevista"]), concl: dIso(r["Data conclusão"]),
          link: r["Evidência (link foto/doc)"], obs: r["Observações / Pendências"], em: tIso(r["Última atualização"]), por: r["Atualizado por"] || "" };
        const velho = o.checklist[cod];
        if (!velho || (novo.em && (!velho.em || novo.em > velho.em)) || (!velho.em && !novo.em)) { o.checklist[cod] = novo; nItens++; } }
    } catch (e) { UI.erro = `Não foi possível ler ${f.name}.`; }
  }
  D = { ...base, itens: [...cat.values()], em: new Date().toISOString() }; gravar("supt-dados", D);
  if (!UI.erro) toast(`${arquivos.length} arquivo(s) importado(s): ${Object.keys(D.obras).length} obra(s) no painel.`);
  render(); }
function toast(m) { const t = h("div", { class: "toast", role: "status", text: m }); document.body.append(t); setTimeout(() => t.remove(), 3200); }

/* ---------- telas ---------- */
function topo() {
  $("#fonte").textContent = CENTRAL.url && !TOKEN ? "Entre com o seu usuário" : D.fonte === "central" ? (D.eu && D.eu.nome ? D.eu.nome + " · " : "") + "Dados da central · " + (D.em ? new Date(D.em).toLocaleString("pt-BR") : "")
    : D.fonte === "arquivos" ? "Dados salvos neste navegador" : "Checklist de Pré-Instalação";
  pintarFila();
  const ac = [];
  if (CENTRAL.url && TOKEN) ac.push(h("button", { class: "acao", onclick: carregarCentral }, UI.carregando ? "Atualizando…" : "Atualizar"));
  if (CENTRAL.url && TOKEN) ac.push(h("button", { class: "acao", onclick: async () => { if (FILA.length) { toast("Salvando antes de sair…"); await enviarFila(); if (FILA.length) { toast("Sem conexão: as alterações ficam guardadas neste navegador e são enviadas quando você entrar de novo."); } } try { await api({ acao: "supSair" }); } catch (e) { } TOKEN = ""; ssSet("supt-token", ""); NOME = ""; gravar("supt-nome", ""); D = { obras: {}, itens: [], fonte: "" }; gravar("supt-dados", D); UI.obra = null; UI.form = null; render(); } }, "Sair"));
  $("#acoes").replaceChildren(...ac); }

function render() {
  topo();
  const m = $("#main");
  if (CENTRAL.url && !TOKEN) return telaSenha(m);
  const kids = [];
  if (UI.erro) kids.push(h("div", { class: "notice warn", text: UI.erro }));
  if (!CENTRAL.url) kids.push(blocoImportar());
  if (UI.form) { m.replaceChildren(...kids, telaForm(UI.form === "nova" ? null : D.obras[UI.form])); return; }
  if (UI.obra && D.obras[UI.obra]) { m.replaceChildren(...kids, telaObra(D.obras[UI.obra])); return; }
  const fp = faixaProblemas(); if (fp) kids.push(fp);
  const fx = faixaFaltas(); if (fx) kids.push(fx);
  if (!CENTRAL.url || TOKEN) kids.push(h("div", { class: "barra-nova" }, h("button", { class: "btn-nova", onclick: () => { UI.form = "nova"; UI.obra = null; render(); scrollTo(0, 0); } }, h("span", { class: "mais", text: "+" }), "Nova obra")));
  kids.push(kpis());
  const nNovos = faltas().filter(f => f.sit === "novo").length;
  kids.push(h("div", { class: "tabs", role: "tablist" }, [["obras", "Obras"], ["materiais", "Materiais" + (nNovos ? " " + nNovos : "")], ["pend", "Pendências" + (pendencias().length ? " " + pendencias().length : "")], ["mes", "Mês a mês"], ["tec", "Técnicos"], ["itens", "Itens"], ...(CENTRAL.url ? [["acesso", "Acesso"]] : [])].map(([k, t]) =>
    h("button", { role: "tab", "aria-selected": String(UI.aba === k), onclick: () => { UI.aba = k; render(); } }, t))));
  kids.push(UI.aba === "materiais" ? telaMateriais() : UI.aba === "mes" ? telaMes() : UI.aba === "tec" ? telaTecnicos() : UI.aba === "itens" ? telaItens() : UI.aba === "pend" ? telaPendencias() : UI.aba === "acesso" ? telaAcesso() : telaObras());
  m.replaceChildren(...kids); }

function telaSenha(m) {
  const msg = h("p", { class: "meta", text: UI.erro });
  if (UI.primeiro === undefined) { UI.primeiro = null; fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "supEstado" }) })
    .then(r => r.json()).then(j => { UI.primeiro = !!j.primeiroAcesso; if (!TOKEN) render(); }).catch(() => { UI.primeiro = false; }); }
  const entrar = j => { TOKEN = j.token; ssSet("supt-token", TOKEN); NOME = j.nome; gravar("supt-nome", NOME); UI.erro = ""; UI.primeiro = false; UI.aba = "obras"; carregarCentral(); };
  const post = corpo => fetch(CENTRAL.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(corpo) }).then(r => r.json());
  if (UI.primeiro) {
    return m.replaceChildren(h("form", { class: "card ent", onsubmit: async e => { e.preventDefault();
        const v = id => $(id).value.trim();
        if ($("#p-senha").value.length < 8) { msg.textContent = "A sua senha precisa ter pelo menos 8 caracteres."; return; }
        if ($("#p-senha").value !== $("#p-senha2").value) { msg.textContent = "As duas senhas não são iguais."; return; }
        msg.textContent = "Conferindo…";
        try { const j = await post({ acao: "supPrimeiroAcesso", senhaDiario: $("#p-diario").value, nome: v("#p-nome"), login: v("#p-login").toLowerCase(), email: v("#p-email"), senha: $("#p-senha").value });
          if (!j.ok) { msg.textContent = j.erro; return; } toast("Conta de gerente criada"); entrar(j); }
        catch (err) { msg.textContent = "Sem conexão com a central."; } } },
      h("h2", { text: "Primeiro acesso: criar o gerente" }),
      h("p", { class: "meta", text: "Ainda não há gerente cadastrado. Confirme com a senha do Painel do Diário e crie o seu usuário. Depois disso, cada supervisor entra com o usuário e a senha que você gerar em Acesso." }),
      h("label", { class: "f" }, "Senha do Painel do Diário", h("input", { id: "p-diario", type: "password", required: true, autocomplete: "off" })),
      h("label", { class: "f" }, "Seu nome", h("input", { id: "p-nome", required: true, autocomplete: "name" })),
      h("label", { class: "f" }, "Usuário (sem espaço, ex.: gabriel.monteiro)", h("input", { id: "p-login", required: true, autocomplete: "username", pattern: "[a-zA-Z0-9._-]{3,30}" })),
      h("label", { class: "f" }, "E-mail (recebe os avisos e o PDF do checklist completo)", h("input", { id: "p-email", type: "email", autocomplete: "email" })),
      h("label", { class: "f" }, "Sua senha (mínimo 8)", h("input", { id: "p-senha", type: "password", required: true, minlength: "8", autocomplete: "new-password" })),
      h("label", { class: "f" }, "Repita a senha", h("input", { id: "p-senha2", type: "password", required: true, autocomplete: "new-password" })),
      h("button", { class: "btn", type: "submit" }, "Criar e entrar"), msg)); }
  m.replaceChildren(h("form", { class: "card ent", onsubmit: async e => { e.preventDefault(); msg.textContent = "Conferindo…";
      try { const j = await post({ acao: "supLogin", login: $("#s-login").value.trim().toLowerCase(), senha: $("#s-senha").value });
        if (!j.ok) { msg.textContent = j.erro; $("#s-senha").value = ""; return; } entrar(j); }
      catch (err) { msg.textContent = "Sem conexão com a central."; } } },
    h("h2", { text: "Acesso do supervisor" }), h("p", { class: "meta", text: "Entre com o usuário e a senha que o gerente gerou para você. Esqueceu a senha? Peça ao gerente uma nova." }),
    h("label", { class: "f" }, "Usuário", h("input", { id: "s-login", required: true, autocomplete: "username", autocapitalize: "none", value: ler("supt-login", "") })),
    h("label", { class: "f" }, "Senha", h("input", { id: "s-senha", type: "password", required: true, autocomplete: "current-password" })),
    h("button", { class: "btn", type: "submit", onclick: () => gravar("supt-login", ($("#s-login").value || "").trim().toLowerCase()) }, "Entrar"), msg)); }

function blocoImportar() {
  const inp = h("input", { type: "file", id: "imp", accept: ".xlsx", multiple: true, hidden: true, onchange: e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) importar(f); } });
  const box = h("label", { class: "drop", for: "imp" }, h("b", { text: "Importar Excel da equipe" }), h("br"),
    h("span", { class: "meta", text: "Arraste aqui ou clique para escolher. Pode importar vários arquivos de uma vez; vale a atualização mais recente de cada item." }), inp);
  box.addEventListener("dragover", e => { e.preventDefault(); box.classList.add("on"); });
  box.addEventListener("dragleave", () => box.classList.remove("on"));
  box.addEventListener("drop", e => { e.preventDefault(); box.classList.remove("on"); const f = [...e.dataTransfer.files].filter(x => /\.xlsx$/i.test(x.name)); if (f.length) importar(f); });
  return h("div", { style: "display:flex;flex-direction:column;gap:6px" }, box,
    D.fonte === "arquivos" ? h("button", { class: "more", style: "align-self:flex-end", onclick: () => { D = { obras: {}, itens: [], fonte: "" }; gravar("supt-dados", D); render(); } }, "Limpar dados importados") : null); }

function kpis() {
  const lista = obras().filter(o => !encerrada(o)), rs = lista.map(resumo);
  const c = (n, t, cls) => h("div", { class: "kpi " + (cls || "") }, h("b", { text: n }), h("span", { text: t }));
  return h("div", { class: "kpis" },
    c(lista.length, "Obras ativas"), c(rs.filter(r => r.lib.t === "NÃO LIBERADA").length, "Não liberadas", "bad"),
    c(rs.filter(r => r.lib.t === "LIBERADA").length, "Liberadas, aguardando", "ok"), c(rs.filter(r => r.lib.t === "MOBILIZADA").length, "Mobilizadas", "mob"),
    c(lista.filter(o => statusCampo(o).k === "analisar").length, "Checklists para analisar", "mob"),
    c(lista.filter(o => !planejamento(o).liberada).length, "Aguardando autorização ao campo", "warn"),
    (() => { const ab = abertas(); const el = c(ab.length, `Material faltando · ${new Set(ab.map(f => f.o.id)).size} obra(s)`, ab.length ? "bad kpi-falta" : "");
      el.style.cursor = "pointer"; el.title = "Abrir a aba Materiais"; el.onclick = () => { UI.aba = "materiais"; UI.mfiltro = ab.some(f => f.sit === "novo") ? "novo" : "todos"; render(); }; return el; })(),
    c(pendencias().filter(p => p.venc).length, "Pendências vencidas", "bad"),
    c(lista.filter(o => !o.dataRealMob && o.previsaoMob && dias(o.previsaoMob, hoje()) >= 0 && dias(o.previsaoMob, hoje()) <= 7 && resumo(o).pendMob > 0).length, "Mobilizam em 7 dias com pendência", "bad")); }

function telaObras() {
  if (!Object.keys(D.obras || {}).length) {
    return h("div", { class: "vazio" }, h("h2", { text: "Nenhuma obra cadastrada ainda" }),
      h("p", { text: "Toque em “+ Nova obra”. No cadastro você escolhe ou cadastra o responsável de campo, e a senha de acesso dele é gerada na hora." }),
      h("button", { class: "btn", style: "margin:10px auto 0", onclick: () => { UI.form = "nova"; render(); } }, "+ Nova obra"), blocoLixeira()); }
  const q = UI.busca.trim().toLowerCase();
  const lista = obras().map(o => ({ o, r: resumo(o) })).filter(({ o, r }) => {
      if (UI.filtro === "ativas") return !encerrada(o); if (UI.filtro === "naolib") return !encerrada(o) && r.lib.t === "NÃO LIBERADA";
      if (UI.filtro === "lib") return !encerrada(o) && r.lib.t === "LIBERADA"; if (UI.filtro === "mob") return r.lib.t === "MOBILIZADA";
      if (UI.filtro === "mat") return abertas().some(f => f.o.id === o.id);
      if (UI.filtro === "concl") return o.situacao === "Instalação concluída";
      if (UI.filtro === "atras") return r.atras > 0; if (UI.filtro === "analisar") return statusCampo(o).k === "analisar" || probSup(o).length > 0; return true; })
    .filter(({ o }) => !q || [o.id, o.nome, o.cliente, o.cidade, o.respEctas, o.tecnico].join(" ").toLowerCase().includes(q));
  const linhas = lista.map(({ o, r }) => { const falta = mobPrev(o) && !o.dataRealMob ? dias(mobPrev(o), hoje()) : null;
    return h("tr", { class: "click", tabindex: "0", onclick: () => { UI.obra = o.id; render(); scrollTo(0, 0); }, onkeydown: e => { if (e.key === "Enter") { UI.obra = o.id; render(); } } },
      h("td", {}, h("span", { class: "code", text: o.id })), h("td", {}, h("b", { text: o.nome || "" }), h("div", { class: "meta", text: [o.cliente, o.cidade].filter(Boolean).join(" · ") })),
      h("td", {}, o.tecnico ? o.tecnico : h("span", { class: "pill p-bad", text: "sem técnico" })), h("td", { class: "n", text: o.dataRealMob ? "✓ " + fmt(o.dataRealMob) : fmt(mobPrev(o)) + (!o.previsaoMob && mobPrev(o) ? " (Agenda)" : "") }),
      h("td", { class: "n", text: falta == null ? "" : (falta >= 0 ? falta + "d" : (-falta) + "d atrás"), style: falta != null && falta <= 7 && r.pendMob ? "color:var(--bad);font-weight:700" : "" }),
      (() => { const pl = planejamento(o); return h("td", {}, h("span", { class: "pill " + (pl.liberada ? "p-ok" : pl.completo ? "p-mob" : "p-warn"), text: pl.liberada ? "Autorizado ao campo" : pl.completo ? "Pronto p/ autorizar" : `Supervisor ${pl.ok}/${pl.total}` })); })(),
      (() => { const st = statusCampo(o), ps = probSup(o).length; return h("td", {}, st.k === "bloq" ? h("span", { class: "meta", text: "—" }) : h("span", { class: "pill " + st.c, text: st.t }),
        ps ? h("div", { style: "margin-top:4px" }, h("span", { class: "pill p-bad", text: `! ${ps} problema(s) a verificar` })) : null); })(),
      (() => { const fs = faltas().filter(f => f.o.id === o.id), nov = fs.filter(f => f.sit === "novo").length, and = fs.filter(f => ["reposicao", "enviado"].includes(f.sit)).length;
        const ls = (o.listas || []).filter(l => l.enviadaEm), conf = ls.some(l => l.conferidoEm);
        const ic = iconeMaterial(fs);
        const p = ic ? [ic.c, ic.t] : !ls.length ? ["p-na", "sem lista"] : !conf ? ["p-mob", "no campo"] : ["p-ok", "completo"];
        return h("td", {}, h("span", { class: "pill " + p[0], style: "cursor:pointer", onclick: e => { if (nov || and) { e.stopPropagation(); UI.aba = "materiais"; UI.mfiltro = nov ? "novo" : "todos"; render(); } }, text: p[1] })); })(),
      h("td", { class: "n" }, pct(r.pct), h("span", { class: "mini" }, h("i", { style: "width:" + pct(r.pct) }))),
      h("td", { class: "n", text: r.pendMob, style: r.pendMob ? "color:var(--bad);font-weight:700" : "" }),
      h("td", { class: "n", text: r.atras, style: r.atras ? "color:var(--warn);font-weight:700" : "" }),
      h("td", {}, h("span", { class: "pill " + r.lib.c, text: r.lib.t }))); });
  return h("div", { style: "display:flex;flex-direction:column;gap:10px" },
    h("div", { class: "bar" }, h("input", { class: "busca grow", id: "busca", type: "search", placeholder: "Buscar obra, cliente, cidade ou responsável", value: UI.busca, style: "max-width:420px",
        oninput: e => { UI.busca = e.target.value; const pos = e.target.selectionStart; render(); const b = $("#busca"); b.focus(); b.setSelectionRange(pos, pos); } }),
      h("div", { class: "chips" }, [["ativas", "Ativas"], ["mat", "Com material faltando " + new Set(abertas().map(f => f.o.id)).size], ["analisar", "Para analisar"], ["naolib", "Não liberadas"], ["lib", "Liberadas"], ["mob", "Mobilizadas"], ["atras", "Com atraso"], ["concl", "Concluídas " + obras().filter(o => o.situacao === "Instalação concluída").length], ["todas", "Todas"]].map(([k, t]) =>
        h("button", { class: "chip", "aria-pressed": String(UI.filtro === k), onclick: () => { UI.filtro = k; render(); } }, t)))),
    lista.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["ID", "Obra", "Técnico (campo)", "Mobilização", "Faltam", "Supervisor", "Checklist do campo", "Material", "Conferido", "Pend. mobil.", "Atrasados", "Liberação"].map((t, i) => h("th", { class: (i >= 3 && i <= 4) || (i >= 8 && i <= 10) ? "n" : "", text: t })))),
      h("tbody", {}, linhas))) : h("p", { class: "vazio", text: "Nenhuma obra neste filtro." }), blocoLixeira()); }

// lixeira: obras excluídas nos últimos 30 dias (só o gerente restaura)
function blocoLixeira() {
  const lx = (D.lixeira || []).slice().sort((a, b) => String(b.excluidaEm).localeCompare(String(a.excluidaEm)));
  if (!lx.length) return null;
  const aberta = UI.lixeiraAberta, ger = !!(D.eu || {}).gerente;
  const restaM = o => { const d = 30 - Math.floor((Date.now() - new Date(o.excluidaEm).getTime()) / 864e5); return d > 0 ? d : 0; };
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;background:#F7F9FB" },
    h("button", { class: "more", style: "align-self:flex-start;font-size:14px", onclick: () => { UI.lixeiraAberta = !aberta; render(); } }, `🗑 Lixeira · ${lx.length} obra(s) ${aberta ? "▴" : "▾"}`),
    aberta ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["ID", "Obra", "Excluída em", "Por", "Apagada de vez em", ""].map(t => h("th", { text: t })))),
      h("tbody", {}, lx.map(o => h("tr", {}, h("td", {}, h("span", { class: "code", text: o.id })), h("td", { text: [o.nome, o.cliente].filter(Boolean).join(" · ") }),
        h("td", { text: o.excluidaEm ? new Date(o.excluidaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "" }),
        h("td", { text: o.excluidaPor || "" }), h("td", { text: restaM(o) + " dia(s)" }),
        h("td", {}, ger ? (UI.excDef === o.id ? excluirDefinitivo(o, true) : h("div", { class: "row", style: "gap:6px;flex-wrap:nowrap" }, h("button", { class: "btn sec", style: "padding:6px 12px;font-size:12px", onclick: async e => { e.target.disabled = true;
          try { await api({ acao: "supRestaurarObra", id: o.id }); toast("Obra " + o.id + " restaurada"); await carregarCentral(); } catch (err) { toast(err.message); e.target.disabled = false; } } }, "Restaurar"),
          h("button", { class: "more", style: "color:var(--bad)", onclick: () => { UI.excDef = o.id; render(); } }, "Excluir agora"))) : null)))))) : null); }

// linha do tempo da obra: tudo o que aconteceu, do cadastro à conclusão (também para obras concluídas)
function blocoHistorico(o) {
  const ev = [], add = (em, t, quem, tipo) => { if (em) ev.push({ em: String(em), t, quem: quem || "", tipo: tipo || "" }); };
  add(o.liberadoCampo, "Autorização enviada ao campo" + (o.liberadoComPend ? " com pendência do cliente (" + o.liberadoComPend + ")" : ""), o.liberadoPor, "sup");
  for (const r of (Array.isArray(o.relatorio) ? o.relatorio : [])) add(r.em, `Relatório do técnico: conferiu ${(r.itens || []).length} pendência(s) concluída(s)`, r.por, "campo");
  for (const [cod, g] of Object.entries(o.checklist || {})) if (g && g.envSup) add(g.envSup, `Problema ${cod} enviado ao supervisor` + (g.rev === "aceito" ? " · aceito" : g.rev === "corrigir" ? " · correção pedida" : ""), g.por, "campo");
  for (const l of (o.listas || [])) { const nm = l.titulo || l.arquivo || "Lista";
    add(l.enviadaEm, `Lista enviada ao campo: ${nm}` + (l.revisao ? " (rev. " + l.revisao + ")" : ""), l.por, "mat");
    for (const e of (l.envios || [])) add(e.em, `Conferência de material: ${nm} · ${e.falta} faltando` + (e.obs ? ` (“${e.obs}”)` : ""), e.por, "tec");
    if ((l.mudancas || {}).rev) add(l.mudancas.em, `Revisão ${l.mudancas.rev} da lista ${nm}`, l.mudancas.por, "mat");
    if (l.revConferidaEm) add(l.revConferidaEm, `Revisão da lista ${nm} conferida pelo técnico`, "", "tec");
    for (const [n, d] of Object.entries(l.analise || {})) if (d && d.em) add(d.em, `Material item ${n}: ` + ({ reposicao: "reposição pedida", enviado: "enviado à obra", aceito: "aceito sem reposição", local: "compra local", realizada: "reposição realizada" }[d.d] || d.d) + (d.sr ? " · " + d.sr : ""), d.por, "mat"); }
  for (const [cod, g] of Object.entries(o.checklist || {})) {
    if (g.campo && g.campo.em) add(g.campo.em, `${cod}: na chegada, cliente ${g.campo.s === "sim" ? "cumpriu" : "ainda não cumpriu"}`, g.campo.por, "tec");
    if (g.resol && g.resol.em) add(g.resol.em, `${cod}: baixa da pendência enviada` + (g.resol.obs ? ` (“${g.resol.obs}”)` : ""), g.resol.por, "tec");
    if (g.resol && g.resol.valEm) add(g.resol.valEm, `${cod}: resolução ${g.resol.s === "aceita" ? "aceita" : "devolvida"}`, g.resol.valPor, "sup");
    if (Array.isArray(g.cob)) for (const c of g.cob) add(c.em, `${cod}: cliente cobrado pelo WhatsApp`, c.por, "sup"); }
  add(o.enviadoCampo, "Verificação concluída pelo técnico", o.enviadoPor, "tec");
  add(o.analiseEm, o.analise === "Aprovado" ? "Checklist completo" + (o.ressalva ? " com ressalva" : "") : o.analise === "Devolvido" ? "Checklist devolvido ao técnico" : "Análise", o.analisePor, "sup");
  if (o.dataRealMob) add(o.dataRealMob + "T12:00:00", "Mobilização registrada", "", "sup");
  add(o.concluidaEm, "Instalação concluída", o.concluidaPor, "ok");
  if (!ev.length) return null;
  ev.forEach(e => { e.t0 = new Date(e.em).getTime() || 0; }); ev.sort((a, b) => b.t0 - a.t0 || (b.tipo === "ok") - (a.tipo === "ok"));
  const chave = "hist|" + o.id, aberto = UI.histAberto === chave, mostrar = aberto ? ev : ev.slice(0, 6);
  const cor = { sup: "var(--azul)", tec: "var(--teal,#2BB3A8)", mat: "#E0A800", ok: "var(--ok)" };
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px" },
    h("div", { class: "row" }, h("b", { text: "Histórico da obra" }), h("span", { class: "meta", text: `${ev.length} registro(s)` }), h("span", { class: "grow" }),
      ev.length > 6 ? h("button", { class: "more", onclick: () => { UI.histAberto = aberto ? null : chave; render(); } }, aberto ? "Mostrar menos" : "Ver tudo") : null),
    h("div", { class: "hist" }, mostrar.map(e => h("div", { class: "hist-l" }, h("i", { style: `background:${cor[e.tipo] || "var(--muted)"}` }),
      h("span", { class: "meta", style: "min-width:118px", text: dataHora(e.em) }), h("span", { class: "grow", text: e.t }), e.quem ? h("span", { class: "meta", text: e.quem }) : null)))); }
function telaObra(o) {
  const r = resumo(o); const cats = [...new Set(camposDoCampo().map(i => i.categoria))];
  const info = [["Técnico responsável (campo)", o.tecnico || "não definido"], ["Cliente", o.cliente], ["Cidade/UF", o.cidade], ["Modelo", o.modelo], ["Responsável ECTAS", o.respEctas], ["Contato do cliente", [o.contato, o.telefone].filter(Boolean).join(" · ")],
    ["Data da verificação", fmt(o.dataVerificacao)], ["Previsão de mobilização", o.previsaoMob ? fmt(o.previsaoMob) : (o.agenda && o.agenda.ini ? fmt(o.agenda.ini) + " (Agenda)" : "")],
    ["Equipe na obra (Agenda)", o.agenda && o.agenda.fim ? `${fmt(o.agenda.ini)} a ${fmt(o.agenda.fim)} · ${(o.agenda.equipe || []).join(", ")}` : ""], ["Mobilização real", fmt(o.dataRealMob)], ["Situação", o.situacao], ["Observações", o.obs]].filter(x => x[1]);
  const corpo = [];
  const emAnalise = statusCampo(o).k === "analisar";
  for (const c of cats) { corpo.push(h("tr", {}, h("td", { colspan: "8", style: "background:var(--surface2);font-weight:800;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)", text: c })));
    for (const it of camposDoCampo().filter(i => i.categoria === c)) { const g = reg(o, it.codigo), s = g.status || "Pendente", sp = situacaoPrazo(g);
      const cls = { "Concluído": "p-ok", "Em andamento": "p-bad", "Pendente": "p-bad", "Não aplicável": "p-na" }[g.status || ""] || "p-warn";
      const fotos = (g.fotos || []).filter(f => String(f).startsWith("d:"));
      const thumbs = fotos.length && D.fonte === "central" ? h("div", { class: "thumbs" }, fotos.map(f => { const ph = h("div", { class: "ph", text: "foto" }); carregarFoto(f.slice(2), ph); return ph; })) : null;
      corpo.push(h("tr", {}, h("td", {}, h("span", { class: "code", text: it.codigo })), h("td", {}, it.item, h("div", { class: "meta", text: "Até " + it.etapa })),
        h("td", {}, h("span", { class: "pill " + cls, text: ROTULO[g.status || ""] || g.status })), h("td", { text: [g.parte, g.resp].filter(Boolean).join(" · ") }),
        h("td", { class: "n", text: g.prev ? fmt(g.prev) : "" }, h("div", { class: "meta", text: sp === "Atrasado" ? "Atrasado " + dias(hoje(), g.prev) + "d" : sp === "Concluído com atraso" ? "com atraso" : "" })),
        h("td", { class: "n", text: fmt(g.concl) }),
        h("td", {}, g.obs || "", g.link ? h("div", {}, h("a", { href: g.link, target: "_blank", rel: "noopener", text: "evidência" })) : null, thumbs,
          g.por ? h("div", { class: "meta", text: "por " + g.por + (g.em ? " em " + new Date(g.em).toLocaleDateString("pt-BR") : "") }) : null),
        h("td", {}, emAnalise ? h("button", { class: "btn sec", style: "padding:6px 10px;font-size:12px" + (g.rev === "corrigir" ? ";background:var(--bad);color:#fff;border-color:var(--bad)" : ""),
            onclick: () => salvarResposta(o, it.codigo, { rev: g.rev === "corrigir" ? "" : "corrigir", revObs: g.rev === "corrigir" ? "" : g.revObs || "" }) }, g.rev === "corrigir" ? "Corrigir ✓" : "Corrigir")
          : g.rev ? h("span", { class: "pill " + (g.rev === "aceito" || g.rev === "corrigido" ? "p-ok" : "p-bad"), text: { aceito: "Aceito", corrigir: "Corrigir", corrigido: "Corrigido" }[g.rev] }) : null))); } }
  return h("div", { style: "display:flex;flex-direction:column;gap:14px" },
    h("button", { class: "more", style: "align-self:flex-start", onclick: () => { UI.obra = null; UI.link = null; render(); } }, "‹ Voltar para as obras"),
    h("div", { class: "row" },
      h("button", { class: "btn sec", onclick: () => { UI.form = o.id; render(); scrollTo(0, 0); } }, "Editar dados da obra"),
      o.dataRealMob ? null : h("button", { class: "btn sec", onclick: () => salvarObra({ id: o.id, dataRealMob: hoje(), situacao: "Mobilizada" }, "Mobilização registrada") }, "Registrar mobilização hoje")),
    o.situacao === "Instalação concluída" ? h("div", { class: "notice ok", text: "✓ Instalação concluída" + (o.concluidaEm ? " em " + dataHora(o.concluidaEm) : "") + (o.concluidaPor ? " · " + o.concluidaPor : "") + ". Todo o histórico da obra continua aqui embaixo." }) : null,
    blocoRelatorioTec(o),
    blocoAnalise(o),   // análise do checklist do campo vem antes do planejamento
    blocoPlanejamento(o),
    blocoLink(o),
    blocoMateriais(o),
    blocoHistorico(o),
    h("div", { class: "card", style: "display:flex;flex-direction:column;gap:12px" },
      h("div", { class: "row" }, h("span", { class: "code", text: o.id }), h("span", { class: "pill " + r.lib.c, text: r.lib.t })),
      h("h2", { style: "margin:0;font-size:20px", text: o.nome || "" }),
      h("div", { class: "prog" }, h("i", { style: "width:" + pct(r.pct) })),
      h("div", { class: "stats" }, [[pct(r.pct), "Conferido"], [r.conc + "/" + r.apl, "Itens"], [r.pendMob, "P/ mobilizar"], [r.atras, "Atrasados"]].map(([v, t]) => h("div", { class: "stat" }, h("b", { text: v }), h("span", { text: t })))),
      h("dl", { class: "det" }, info.map(([k, v]) => h("div", {}, h("dt", { text: k }), h("dd", { text: v }))))),
    h("b", { text: (planejamento(o).liberada ? "Checklist do campo (conferido pelo técnico)" : "Checklist do campo (bloqueado até a autorização do supervisor)") + ` · ${camposDoCampo().length} itens` }),
    h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Cód.", "Item", "Status", "Quem resolve", "Prazo", "Conclusão", "Observações / evidências", "Análise"].map((t, i) => h("th", { class: i === 4 || i === 5 ? "n" : "", text: t })))), h("tbody", {}, corpo)))); }

const cacheFoto = {};
async function carregarFoto(id, ph) {
  try { if (!cacheFoto[id]) cacheFoto[id] = api({ acao: "supFoto", id }).then(r => "data:image/jpeg;base64," + r.b64);
    const src = await cacheFoto[id]; const img = h("img", { src, alt: "Foto" }); ph.replaceChildren(img);
    ph.onclick = () => { const lb = h("div", { class: "lightbox", onclick: () => lb.remove() }, h("img", { src, alt: "Foto" })); document.body.append(lb); };
  } catch (e) { ph.textContent = "indisponível"; } }


/* ---------- cadastro de obras (supervisor) ---------- */
function telaForm(o) {
  const v = o || { situacao: "Em pré-instalação", dataVerificacao: hoje() };
  const f = (k, lbl, type = "text", x = {}) => h("label", { class: "f" + (x.full ? " full" : "") }, lbl,
    h("input", { id: "o-" + k, name: k, type, value: v[k] || "", required: x.req || null, placeholder: x.ph || "", readonly: x.ro || null }));
  const msg = h("div", { class: "full meta" });
  return h("div", { style: "display:flex;flex-direction:column;gap:12px;max-width:760px" },
    h("button", { class: "more", style: "align-self:flex-start", onclick: () => { UI.form = null; render(); } }, "‹ Cancelar"),
    h("h2", { style: "margin:0", text: o ? "Dados da obra " + o.id : "Nova obra" }),
    h("form", { class: "card form", onsubmit: async e => { e.preventDefault();
        const d = {}; for (const [k, val] of new FormData(e.target).entries()) d[k] = String(val).trim();
        if (!o) { d.id = d.id.toUpperCase().replace(/\s+/g, "-"); if (!/^[A-Z0-9-]+$/.test(d.id)) { msg.textContent = "Use só letras, números e hífen no ID (ex.: OBRA-014)."; return; }
          if (D.obras[d.id]) { msg.textContent = "Já existe uma obra com o ID " + d.id + "."; return; }
          if ((D.lixeira || []).some(x => x.id === d.id)) { msg.textContent = "A obra " + d.id + " está na lixeira. Restaure-a no fim da lista de obras."; return; } }
        else d.id = o.id;
        const u = (D.usuarios || []).find(x => x.login === d.tecnicoLogin);
        if (!u) { msg.textContent = "Escolha o responsável de campo."; return; }
        d.tecnico = u.nome;
        msg.textContent = "Salvando…";
        const trocouTecnico = !o || (o.tecnicoLogin || "") !== d.tecnicoLogin;
        const ok = await salvarObra(d, o ? "Dados salvos" : "Obra cadastrada");
        if (ok && trocouTecnico) { UI.form = null; UI.obra = d.id; UI.link = d.id; render(); scrollTo(0, 0); return; }
        if (ok) { UI.form = null; UI.obra = d.id; UI.link = o ? null : d.id; render(); scrollTo(0, 0); } else msg.textContent = UI.erro || "Não foi possível salvar."; } },
      campoIdObra(o),
      h("label", { class: "f" }, "Situação", h("select", { id: "o-situacao", name: "situacao" }, SITUACOES.map(s => h("option", { value: s, selected: s === v.situacao || null }, s)))),
      f("nome", "Obra / empreendimento", "text", { req: true, full: true }), f("cliente", "Cliente"), f("cidade", "Cidade/UF", "text", { ph: "Joinville/SC" }),
      f("modelo", "Modelo / tipo de ETE", "text", { full: true }), f("respEctas", "Responsável ECTAS"),
      blocoResponsavel(v),
      f("contato", "Contato do cliente"),
      f("telefone", "Telefone / e-mail", "text", { full: true }), f("dataVerificacao", "Data da verificação", "date"), f("previsaoMob", "Previsão de mobilização (vazio = usa a Agenda)", "date"),
      f("dataRealMob", "Data real de mobilização", "date"),
      h("label", { class: "f full" }, "Observações gerais", h("textarea", { id: "o-obs", name: "obs" }, v.obs || "")),
      h("div", { class: "full row" }, h("button", { class: "btn", type: "submit" }, o ? "Salvar alterações" : "Cadastrar obra")), msg),
    o && CENTRAL.url && (D.eu || {}).gerente ? h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;border-color:var(--bad)" }, h("b", { text: "Excluir obra" }),
      h("p", { class: "meta", style: "margin:0", text: "A obra vai para a lixeira: some do painel e do celular do técnico. Dá para restaurar por 30 dias, no fim da lista de obras. Depois disso ela é apagada de vez (as fotos continuam no Drive)." }),
      (() => { const bt = h("button", { class: "btn sec", type: "button", style: "align-self:flex-start;color:var(--bad);border-color:var(--bad)" }, "Mandar para a lixeira");
        bt.onclick = async () => { if (!bt.classList.contains("arm")) { bt.classList.add("arm"); bt.textContent = "Toque de novo para mandar " + o.id + " para a lixeira"; setTimeout(() => { if (bt.isConnected) { bt.classList.remove("arm"); bt.textContent = "Mandar para a lixeira"; } }, 4000); return; }
          try { await api({ acao: "supExcluirObra", id: o.id }); toast("Obra " + o.id + " foi para a lixeira"); UI.form = null; UI.obra = null; await carregarCentral(); } catch (e) { UI.erro = e.message; render(); } };
        return bt; })(),
      excluirDefinitivo(o)) : null); }
// exclusão permanente: só o gerente, digitando o ID da obra para confirmar (vale também para obra concluída ou na lixeira)
function excluirDefinitivo(o, compacto) {
  const msg = h("span", { class: "meta" });
  const inp = h("input", { class: "busca", placeholder: `Digite ${o.id} para confirmar`, autocomplete: "off", style: "max-width:220px;padding:7px 10px;font-size:13px", onclick: e => e.stopPropagation() });
  const bt = h("button", { class: "btn", type: "button", style: "background:var(--bad);padding:8px 14px;font-size:13px", disabled: true }, "Excluir permanentemente");
  inp.oninput = () => { bt.disabled = inp.value.trim().toUpperCase() !== String(o.id).toUpperCase(); };
  bt.onclick = async e => { e.stopPropagation(); bt.disabled = true; msg.textContent = "Excluindo…";
    try { await api({ acao: "supExcluirDefinitivo", id: o.id, confirma: inp.value.trim() }); toast("Obra " + o.id + " excluída permanentemente"); UI.form = null; UI.obra = null; UI.excDef = null; await carregarCentral(); }
    catch (err) { msg.textContent = err.message; bt.disabled = false; } };
  return h("div", { style: "display:flex;flex-direction:column;gap:6px;" + (compacto ? "" : "margin-top:6px;padding-top:10px;border-top:1px dashed var(--bad)"), onclick: e => e.stopPropagation() },
    compacto ? null : h("b", { style: "color:var(--bad);font-size:13.5px", text: "Excluir permanentemente" }),
    h("p", { class: "meta", style: "margin:0", text: "Apaga agora a obra, todas as respostas do checklist, as listas de materiais e o histórico. A pasta de fotos e PDFs vai para a lixeira do Google Drive. Não dá para desfazer pelo painel." }),
    h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, inp, bt, msg)); }

async function salvarObra(d, aviso) {
  UI.erro = "";
  if (CENTRAL.url) {
    try { await api({ acao: "supSalvarObra", obra: d }); toast(aviso); await carregarCentral(); return true; }
    catch (e) { UI.erro = e.senha ? e.message : e.message && e.message !== "erro" && !/fetch/i.test(e.message) ? e.message : "Sem conexão com a central. A obra não foi salva."; render(); return false; } }
  const atual = D.obras[d.id] || { id: d.id, checklist: {} };
  D.obras[d.id] = { ...atual, ...d, checklist: atual.checklist || {} };
  if (!D.fonte) D.fonte = "arquivos";
  if (!D.itens || !D.itens.length) D.itens = ITENS_BASE();
  gravar("supt-dados", D); toast(aviso); render(); return true; }

// lista de itens usada antes de importar o primeiro Excel (a mesma do app de campo)
function ITENS_BASE() { return (window.ITENS_CAMPO || []).map(r => ({ codigo: r[0], categoria: r[1], item: r[2], etapa: r[3], referencia: r[4], ativo: true })); }

/* ---------- planejamento: preenchido pelo supervisor, liberado ao campo por autorização ---------- */
const semAc = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const ehPlanejamento = it => semAc(it.categoria) === "planejamento";
const itensPlanejamento = () => itensAtivos().filter(ehPlanejamento);
// Quem confere: Supervisor (planejamento, itens do cliente para a mobilização e materiais) ou Campo (técnico)
const quemConfere = it => { const q = semAc(it.quem);
  if (q === "supervisor" || q === "cliente") return "Supervisor"; if (q === "campo" || q === "tecnico") return "Campo";
  return (ehPlanejamento(it) || semAc(it.etapa || "Mobilização") === "mobilizacao" || semAc(it.categoria) === "materiais") ? "Supervisor" : "Campo"; };
const ehDoCampo = it => quemConfere(it) === "Campo";
const itensCliente = () => itensAtivos().filter(it => !ehPlanejamento(it) && !ehDoCampo(it));   // confirmados pelo supervisor com o cliente
const ehMob = it => semAc(it.etapa || "Mobilização") === "mobilizacao";
const PLAN_OK = ["Concluído", "Não aplicável"];
// para autorizar a mobilização: planejamento + itens do cliente com etapa Mobilização, todos Sim ou N/A
function planejamento(o) { const its = [...itensPlanejamento(), ...itensCliente().filter(ehMob)]; const ok = its.filter(it => PLAN_OK.includes(reg(o, it.codigo).status)).length;
  return { total: its.length, ok, completo: ok === its.length, liberada: !!o.liberadoCampo }; }
async function salvarResposta(o, cod, patch) {
  const atual = reg(o, cod);
  if (patch.concl && !atual.status && !patch.status) patch.status = "Concluído";   // data executada preenchida = item feito
  const dados = { ...atual, ...patch, em: new Date().toISOString(), por: (D.eu && D.eu.nome) || "Supervisor" };
  for (const k of Object.keys(dados)) if (dados[k] === undefined) delete dados[k];
  const antes = planejamento(o).completo;
  o.checklist = { ...(o.checklist || {}), [cod]: dados }; D.obras[o.id] = o; gravar("supt-dados", D);
  const p = planejamento(o);
  if (p.completo && !antes && !p.liberada) toast("Planejamento e itens do cliente confirmados. Agora clique em “Enviar autorização para o campo”.");
  if (!p.completo && p.liberada && !o.liberadoComPend) toast("Atenção: a obra já está autorizada para o campo. Se algo mudou, cancele a autorização.");
  renderDepois();
  if (CENTRAL.url) enfileirar([{ obra: o.id, cod, dados }]); }
// itens do cliente ainda em Não
const pendsCliente = o => itensCliente().filter(it => ["Pendente", "Em andamento"].includes(reg(o, it.codigo).status));
// enviar ao campo com pendência do cliente: planejamento completo e cada Não do cliente com o que falta e prazo até a mobilização
function podeComPendencia(o, p) {
  if (p.completo || p.liberada) return null;
  const mob = mobPrev(o); if (!mob) return null;
  if (!itensPlanejamento().every(it => PLAN_OK.includes(reg(o, it.codigo).status))) return null;
  const falt = itensCliente().filter(ehMob).filter(it => !PLAN_OK.includes(reg(o, it.codigo).status));
  if (!falt.length) return null;
  const ok = falt.every(it => { const g = reg(o, it.codigo); return ["Pendente", "Em andamento"].includes(g.status) && String(g.obs || "").trim() && g.prev && g.prev >= hoje() && g.prev <= mob; });
  return ok ? falt : null; }
function botaoComPendencia(o, p) {
  const falt = podeComPendencia(o, p); if (!falt) return null;
  return h("div", { style: "flex-basis:100%;display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px" },
    h("span", { class: "meta", style: "color:var(--ok);font-weight:700", text: "Os prazos do cliente vencem antes da mobilização: dá para enviar com a pendência. O técnico confere na chegada, e o checklist só fica completo com tudo resolvido." }),
    h("button", { class: "btn", style: "background:var(--warn)", onclick: async () => {
      if (!confirm(`Enviar ao campo com ${falt.length} pendência(s) do cliente?\n\n` + falt.map(it => `• ${it.codigo} ${it.item}`).join("\n") + "\n\nO técnico vai conferir na chegada se o cliente cumpriu.")) return;
      const ok = await salvarObra({ id: o.id, liberadoCampo: new Date().toISOString(), liberadoComPend: falt.map(it => it.codigo).join(", ") }, "Autorização enviada com pendência do cliente");
      if (ok) { UI.link = o.id; render(); } } }, "Enviar ao campo com pendência do cliente")); }
async function autorizarCampo(o, sim) {
  const ok = await salvarObra({ id: o.id, liberadoCampo: sim ? new Date().toISOString() : "", ...(sim ? {} : { liberadoComPend: "" }) },
    sim ? "Autorização enviada: checklist liberado para " + (o.tecnico || "o técnico") : "Autorização cancelada: o campo voltou a ficar bloqueado");
  if (ok && sim) { UI.link = o.id; render(); }   // sem a central, o técnico recebe a obra pelo link
}
function blocoPlanejamento(o) {
  const its = itensPlanejamento(), cli = itensCliente(); if (!its.length && !cli.length) return null;
  const p = planejamento(o);
  const linha = (it, rotulos) => { const g = reg(o, it.codigo), s = g.status || "";
    const parteNao = semAc(it.categoria) === "materiais" || ehPlanejamento(it) ? "ECTAS" : "Cliente";
    const bt = (v, txt, cor) => h("button", { class: "ck-b", style: s === v ? `background:var(--${cor});border-color:var(--${cor});color:#fff` : "", "aria-pressed": String(s === v),
      onclick: () => salvarResposta(o, it.codigo, s === v ? { status: "" } : { status: v, concl: v === "Concluído" ? (g.concl || hoje()) : (v === "Não aplicável" ? "" : g.concl || ""), ...(v === "Pendente" && !g.parte ? { parte: parteNao } : {}) }) }, txt);
    const data = (k, lbl) => h("label", { class: "pl-data" }, h("span", { text: lbl }),
      h("input", { type: "date", value: g[k] || "", id: "pl-" + k + "-" + it.codigo, onchange: e => salvarResposta(o, it.codigo, { [k]: e.target.value }) }));
    const atras = s !== "Concluído" && s !== "Não aplicável" && g.prev && g.prev < hoje();
    return h("div", { class: "pl-linha" + (atras ? " pl-atras" : "") },
      h("div", { class: "ck-txt" }, h("span", { class: "ck-item" }, rotulos.cod ? h("b", { class: "ck-n", text: it.codigo + " " }) : null, it.item,
          rotulos.cod && !ehMob(it) ? h("span", { class: "meta", text: " · até " + it.etapa }) : null),
        h("input", { class: "busca", style: "padding:6px 10px;font-size:13px;margin-top:4px", placeholder: rotulos.obs, value: g.obs || "", onchange: e => salvarResposta(o, it.codigo, { obs: e.target.value }) })),
      data("prev", rotulos.prev), data("concl", rotulos.concl),
      h("div", { class: "pl-bts" }, bt("Concluído", "Sim", "ok"), bt("Pendente", "Não", "bad"), bt("Não aplicável", "N/A", "na"))); };
  const RP = { prev: "Data planejada", concl: "Data executada", obs: "Observação (opcional)" };
  const RC = { cod: true, prev: "Prazo", concl: "Confirmado em", obs: "Observação / quem confirmou / evidência" };
  const okDe = arr => arr.filter(it => PLAN_OK.includes(reg(o, it.codigo).status)).length;
  const secao = (titulo, sub, arr, rot) => arr.length ? [h("div", { class: "pl-sec" }, h("b", { text: titulo }), h("span", { class: "meta", text: sub }), h("span", { class: "grow" }), h("span", { class: "pill " + (okDe(arr) === arr.length ? "p-ok" : "p-warn"), text: `${okDe(arr)}/${arr.length}` })),
    ...[...new Set(arr.map(i => i.categoria))].flatMap(c => [rot.cod ? h("div", { class: "pl-cat", text: c }) : null, ...arr.filter(i => i.categoria === c).map(it => linha(it, rot))]).filter(Boolean)] : [];
  const linhasTodas = [...secao("Planejamento", "interno ECTAS", its, RP),
    ...(p.liberada ? (pendsCliente(o).length ? secaoBlocos(o, true) : []) : secaoBlocos(o))];   // obra liberada: a confirmação com o cliente sai da tela, menos as pendências que foram junto
  const rodape = p.liberada
    ? h("div", { class: "pl-rodape ok" }, h("b", { text: "✓ Autorização enviada ao campo em " + new Date(o.liberadoCampo).toLocaleString("pt-BR") + (o.liberadoComPend ? " com pendência do cliente" : "") }),
        pendsCliente(o).length ? h("span", { class: "meta", style: "color:var(--bad);font-weight:700", text: `${pendsCliente(o).length} item(ns) do cliente em aberto (${pendsCliente(o).map(i => i.codigo).join(", ")}): o técnico confere na chegada e o checklist só fica completo com todos resolvidos.` }) : null,
        h("span", { class: "meta", text: `${o.tecnico || "O técnico"} já pode preencher o checklist desta obra.` }),
        h("button", { class: "btn wa", onclick: () => compartilharLink(o) }, "Avisar o técnico"),
        h("button", { class: "more", onclick: () => autorizarCampo(o, false) }, "Cancelar autorização"))
    : h("div", { class: "pl-rodape" },
        p.completo ? h("span", { class: "meta", text: "Planejamento e itens do cliente para a mobilização confirmados. Envie a autorização para liberar a equipe." })
          : h("div", { class: "meta", style: "display:flex;flex-direction:column;gap:2px" }, h("b", { style: "color:var(--bad)", text: "Para liberar o envio falta:" }),
              ...faltasLiberacao(o).map(f => h("span", {}, "• " + f.t, f.ruim ? h("b", { style: "color:var(--bad)", text: " · depois da mobilização" }) : null))),
        h("button", { class: "btn wa", disabled: !p.completo || null, onclick: () => autorizarCampo(o, true) }, "Enviar autorização para o campo"),
        botaoComPendencia(o, p));
  return h("div", { class: "card ck", style: "border-color:" + (p.liberada ? "var(--ok)" : "var(--warn)") },
    h("div", { class: "row", style: "padding:10px 0" }, h("b", { text: "Supervisor: planejamento" }), h("span", { class: "grow" }),
      h("span", { class: "pill " + (p.liberada ? "p-ok" : p.completo ? "p-mob" : "p-warn"), text: p.liberada ? "Autorizado para o campo" : p.completo ? "Pronto para autorizar" : `${p.ok} de ${p.total} · campo bloqueado` })),
    linhasTodas, rodape); }

/* ---------- checklist enviado pelo técnico: análise do supervisor, item a item ---------- */
function campoResumo(o) { const its = itensAtivos().filter(ehDoCampo); let sim = 0, nao = 0, na = 0;
  for (const it of its) { const s = reg(o, it.codigo).status || ""; if (s === "Concluído") sim++; else if (s === "Não aplicável") na++; else if (s) nao++; }
  const total = its.length - na; return { sim, nao, na, total, vazio: total - sim - nao }; }
function statusCampo(o) {
  if (!planejamento(o).liberada) return { k: "bloq", t: "Aguardando autorização", c: "p-na" };
  if (o.enviadoCampo && o.analise === "Aprovado") return { k: "aprov", t: o.ressalva ? "Checklist completo com ressalva" : "Checklist completo", c: o.ressalva ? "p-warn" : "p-ok" };
  if (o.enviadoCampo) return { k: "analisar", t: "Concluído pelo técnico · analisar", c: "p-mob" };
  const q = campoResumo(o);
  if (o.analise === "Devolvido") return { k: "devol", t: `Devolvido ao técnico · ${q.sim + q.nao}/${q.total}`, c: "p-bad" };
  return { k: "preench", t: `Em preenchimento ${q.sim + q.nao}/${q.total}`, c: "p-warn" }; }
const dataHora = t => t ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const camposDoCampo = () => itensAtivos().filter(ehDoCampo);
const ehNaoSup = g => ["Pendente", "Em andamento"].includes(g.status);
const enviadosSup = o => camposDoCampo().filter(i => { const g = reg(o, i.codigo); return ehNaoSup(g) && g.envSup; });
const probSup = o => enviadosSup(o).filter(i => !["aceito", "corrigir"].includes(reg(o, i.codigo).rev || ""));
const marcadosCorrigir = o => camposDoCampo().filter(i => reg(o, i.codigo).rev === "corrigir");
async function analisar(o, decisao, obs, ressalva) {
  const d = { id: o.id, analise: decisao, analiseEm: decisao ? new Date().toISOString() : "", analiseObs: obs || "", ressalva: decisao === "Aprovado" ? (ressalva || "") : "" };
  if (!decisao) d.termo = "";
  if (decisao === "Devolvido") d.enviadoCampo = "";   // volta a ficar editável no app do técnico
  const ok = await salvarObra(d, decisao === "Aprovado" ? "Checklist completo" : decisao === "Devolvido" ? "Checklist devolvido automaticamente ao técnico com os itens para corrigir" : "Checklist reaberto: voltou para análise");
  if (ok && decisao === "Devolvido" && !CENTRAL.url) { UI.link = o.id; render(); }
}
function revControle(o, it) {   // Aceitar / Corrigir um item durante a análise
  const g = reg(o, it.codigo), rv = g.rev || "";
  const bt = (v, txt, cor) => h("button", { class: "ck-b rev-b", style: rv === v ? `background:var(--${cor});border-color:var(--${cor});color:#fff` : "",
    onclick: () => salvarResposta(o, it.codigo, { rev: rv === v ? "" : v, revObs: rv === v ? "" : (v === "corrigir" ? g.revObs || "" : "") }) }, txt);
  return h("div", { class: "rev-ctl" }, h("div", { class: "rev-bts" }, bt("aceito", "Aceitar", "ok"), bt("corrigir", "Corrigir", "bad")),
    rv === "corrigir" ? h("input", { class: "busca", style: "padding:7px 10px;font-size:13px", placeholder: "O que o técnico deve corrigir", value: g.revObs || "",
      onchange: e => salvarResposta(o, it.codigo, { rev: "corrigir", revObs: e.target.value }) }) : null); }
function miniFotos(g) { const fotos = (g.fotos || []).filter(f => String(f).startsWith("d:"));
  return fotos.length && D.fonte === "central" ? h("div", { class: "thumbs" }, fotos.map(f => { const ph = h("div", { class: "ph", text: "foto" }); carregarFoto(f.slice(2), ph); return ph; })) : null; }
// relatório do técnico: ele conferiu no celular as pendências que o supervisor concluiu
function blocoRelatorioTec(o) {
  const rel = Array.isArray(o.relatorio) ? o.relatorio : []; if (!rel.length) return null;
  const u = rel[rel.length - 1], ab = UI.relAberto === o.id;
  return h("div", { class: "notice ok", style: "display:flex;flex-direction:column;gap:4px" },
    h("div", { class: "row" }, h("b", { class: "grow", text: `✓ Relatório do técnico: ${u.por || "técnico"} conferiu ${(u.itens || []).length} pendência(s) concluída(s) em ${dataHora(u.em)}` + (rel.length > 1 ? ` · ${rel.length} relatórios` : "") }),
      h("button", { class: "more", onclick: () => { UI.relAberto = ab ? null : o.id; render(); } }, ab ? "Fechar" : "Ver itens")),
    ab ? h("div", { style: "display:flex;flex-direction:column;gap:2px" }, ...rel.slice().reverse().flatMap(r => [h("b", { style: "margin-top:4px", text: dataHora(r.em) + " · " + (r.por || "") }), ...(r.itens || []).map(x => h("span", { text: "✓ " + (x.t || x.k) }))])) : null); }
function blocoAnalise(o) {
  const st = statusCampo(o); if (st.k === "bloq") return null;
  const q = campoResumo(o), naos = camposDoCampo().filter(i => ["Pendente", "Em andamento"].includes(reg(o, i.codigo).status));
  const corrigidos = camposDoCampo().filter(i => reg(o, i.codigo).rev === "corrigido"), marcados = marcadosCorrigir(o);
  const cor = { analisar: "var(--azul)", aprov: "var(--ok)", devol: "var(--bad)", preench: "var(--warn)" }[st.k];
  const kids = [h("div", { class: "row" }, h("b", { text: "Checklist do campo" }), h("span", { class: "grow" }), h("span", { class: "pill " + st.c, text: st.t })),
    h("div", { class: "stats", style: "grid-template-columns:repeat(4,1fr)" }, [[q.sim, "Sim", "var(--ok)"], [q.nao, "Não", q.nao ? "var(--bad)" : ""], [q.vazio, "Sem resposta", q.vazio ? "var(--warn)" : ""], [q.na, "Não se aplica", ""]]
      .map(([v, t, c]) => h("div", { class: "stat" }, h("b", { text: v, style: c ? "color:" + c : "" }), h("span", { text: t }))))];
  if (st.k === "preench" || st.k === "devol") {
    kids.push(h("p", { class: "meta", style: "margin:0", text: (st.k === "devol" ? `Devolvido por ${o.analisePor || "supervisor"} em ${dataHora(o.analiseEm)}${o.analiseObs ? ": “" + o.analiseObs + "”" : ""}. ` : "")
      + `${o.tecnico || "O técnico"} está preenchendo. Quando ele tocar em “Enviar” no app, o checklist aparece aqui como preenchido para você analisar.` }));
    if (st.k === "devol" && marcados.length) kids.push(h("p", { class: "meta", style: "margin:0", text: "Itens devolvidos para corrigir: " + marcados.map(i => i.codigo).join(", ") }));
    const env = enviadosSup(o), ps = probSup(o);
    if (env.length) kids.push(h("div", { class: "rev-box sup" }, h("b", { text: ps.length ? `${ps.length} problema(s) enviado(s) pelo técnico para você verificar` : `Problemas enviados pelo técnico: todos verificados (${env.length})` }),
      h("p", { class: "meta", style: "margin:0", text: "O item fica travado no celular até você decidir. Aceitar: o problema segue como pendência (quem resolve e prazo). Corrigir: volta para o técnico ajustar e reenviar." }),
      env.map(it => { const g = reg(o, it.codigo);
        return h("div", { class: "rev-linha" },
          h("div", {}, h("b", { text: it.codigo + " " }), it.item,
            h("div", { class: "meta", text: [g.parte ? "Quem resolve: " + g.parte : "", g.prev ? "Prazo: " + fmt(g.prev) : "", g.obs].filter(Boolean).join(" · ") || "Sem observação" }),
            h("div", { class: "meta", text: "Enviado por " + (g.por || o.tecnico || "técnico") + " em " + dataHora(g.envSup) + (g.rev === "corrigido" ? " · reenviado depois da correção" : "") }), miniFotos(g)),
          revControle(o, it)); }))); }
  else {
    kids.push(h("p", { class: "meta", style: "margin:0", text: `Verificação concluída por ${o.enviadoPor || o.tecnico || "técnico"} em ${dataHora(o.enviadoCampo)}.` + (st.k === "aprov" ? ` Encerrado por ${o.analisePor || "supervisor"} em ${dataHora(o.analiseEm)}.` : "") }));
    const linhaRev = it => { const g = reg(o, it.codigo);
      return h("div", { class: "rev-linha" },
        h("div", {}, h("b", { text: it.codigo + " " }), it.item,
          h("div", { class: "meta", text: [g.parte ? "Quem resolve: " + g.parte : "", g.prev ? "Prazo: " + fmt(g.prev) : "", g.obs].filter(Boolean).join(" · ") || "Sem observação" }), miniFotos(g)),
        st.k === "analisar" ? revControle(o, it) : (g.rev ? h("span", { class: "pill " + (g.rev === "aceito" ? "p-ok" : "p-bad"), text: g.rev === "aceito" ? "Aceito" : g.rev === "corrigido" ? "Corrigido" : "Corrigir" }) : null)); };
    if (corrigidos.length) kids.push(h("div", { class: "rev-box ok" }, h("b", { text: `${corrigidos.length} item(ns) corrigidos pelo técnico depois da devolução` }), corrigidos.map(linhaRev)));
    if (naos.length) kids.push(h("div", { class: "rev-box" }, h("b", { text: `${naos.length} item(ns) marcados como Não` }), naos.filter(i => !corrigidos.includes(i)).map(linhaRev)));
    if (st.k === "analisar") kids.push(...blocoEncerrar(o, naos, corrigidos, marcados));
    else { if (o.analiseObs) kids.push(h("p", { class: "meta", style: "margin:0", text: "Comentário: " + o.analiseObs }));
      if (o.ressalva) kids.push(h("div", { class: "notice warn", text: "Encerrado com ressalva: " + o.ressalva }));
      kids.push(h("div", { class: "row" }, h("button", { class: "btn", onclick: () => pdfLiberacao(o) }, "Baixar PDF do checklist completo"),
        o.termo ? h("a", { class: "more", href: "https://drive.google.com/file/d/" + o.termo + "/view", target: "_blank", rel: "noopener" }, "PDF salvo no Drive") : null,
        h("button", { class: "more", onclick: () => { if (confirm("Reabrir o checklist? Ele volta para análise e o PDF do checklist completo deixa de valer.")) analisar(o, "", ""); } }, "Reabrir checklist"))); } }
  if (st.k !== "aprov") kids.push(h("button", { class: "more", style: "align-self:flex-start", onclick: () => pdfLiberacao(o) }, "Baixar PDF do checklist (prévia)"));
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:10px;border-width:2px;border-color:" + cor }, ...kids); }

/* ---------- etapa 2 da conclusão: o supervisor encerra o checklist e libera a mobilização ---------- */
function condicoesEncerrar(o, naos, corrigidos) {
  const avaliar = [...new Set([...naos, ...corrigidos])], semAval = avaliar.filter(i => !["aceito", "corrigir"].includes(reg(o, i.codigo).rev || ""));
  const mob = mobPrev(o), pl = planejamento(o), fo = faltas().filter(f => f.o.id === o.id);
  const novos = fo.filter(f => f.sit === "novo"), repFora = fo.filter(f => f.sit === "reposicao" && (!f.d.prev || (mob && f.d.prev > mob)));
  const aceitos = naos.filter(i => reg(o, i.codigo).rev === "aceito"), pendFora = aceitos.filter(i => { const g = reg(o, i.codigo); return !g.parte || !g.prev || (mob && g.prev > mob); });
  return [
    { ok: !semAval.length, duro: true, t: "Todo item com Não avaliado (Aceitar ou Corrigir)", d: semAval.length ? "Falta avaliar: " + semAval.map(i => i.codigo).join(", ") : "" },
    { ok: pl.completo, duro: true, t: "Planejamento e itens do cliente confirmados (pendências do cliente resolvidas)", d: pl.completo ? "" : `${pl.ok} de ${pl.total} confirmados` + (pendsCliente(o).length ? " · pendências do cliente: " + pendsCliente(o).map(i => i.codigo).join(", ") : "") },
    { ok: !novos.length, t: "Nenhum material “A resolver”", d: novos.length ? `${novos.length} item(ns) sem decisão na aba Materiais` : "", ir: novos.length ? "materiais" : "" },
    { ok: !repFora.length, t: "Reposições com prazo até a mobilização" + (mob ? ` (${fmt(mob)})` : ""), d: repFora.length ? `${repFora.length} reposição(ões) sem prazo ou depois da mobilização` : "" },
    { ok: !pendFora.length, t: "Pendências aceitas com quem resolve e prazo até a mobilização", d: pendFora.length ? "Ver: " + pendFora.map(i => i.codigo).join(", ") : "" },
    ...condRevisao(o)]; }
function condRevisao(o) {
  const ls = o.listas || [], comRev = ls.filter(l => (l.mudancas || {}).rev), out = [];
  if (comRev.length) { const p = comRev.filter(l => (l.revPend || []).length);
    out.push({ ok: !p.length, t: "Listas revisadas conferidas pelo técnico", d: p.map(l => `${(l.titulo || l.arquivo)} R${l.revisao}: ${l.revPend.length} item(ns) a conferir`).join("; ") }); }
  const sob = ls.flatMap(l => Object.entries(l.sobras || {}).map(([k, x]) => ({ k, x })));
  if (sob.length) { const sem = sob.filter(s => !s.x.dest);
    out.push({ ok: !sem.length, t: "Sobras guardadas", d: sem.length ? `${sem.length} item(ns): ` + sem.map(s => `${s.k.replace(/^R/, "")} (${fmtN(s.x.q)} ${s.x.un || ""})`).join(", ") : "" }); }
  return out; }
function blocoEncerrar(o, naos, corrigidos, marcados) {
  const out = [h("p", { class: "meta", style: "margin:0", text: "Avalie cada item com Não: Aceitar ou Corrigir. Para pedir correção de um item com Sim ou N/A, use o botão Corrigir na tabela da obra, mais abaixo." })];
  const obs = h("textarea", { placeholder: marcados.length ? "Comentário geral para o técnico (opcional)" : "Comentário (opcional, vai no PDF)", style: "min-height:52px" });
  if (marcados.length) {
    out.push(h("div", { class: "resumo-aval" }, h("b", { text: `${marcados.length} item(ns) para corrigir: ${marcados.map(i => i.codigo).join(", ")}` }), h("label", { class: "f" }, "Comentário", obs),
      h("button", { class: "btn", style: "background:var(--bad);align-self:flex-start", onclick: e => { e.target.disabled = true; analisar(o, "Devolvido", obs.value.trim()); } }, "Devolver ao técnico para corrigir")));
    return out; }
  const cond = condicoesEncerrar(o, naos, corrigidos), duro = cond.some(c => !c.ok && c.duro), falhas = cond.filter(c => !c.ok), tudoOk = !falhas.length;
  const ress = h("textarea", { placeholder: "Por que completar mesmo assim? (vai no PDF e nos indicadores)", style: "min-height:52px" });
  const bt = h("button", { class: "btn" + (tudoOk ? " wa" : ""), disabled: duro || null, style: tudoOk ? "" : "background:var(--warn)" }, tudoOk ? "Checklist completo" : "Checklist completo com ressalva");
  bt.onclick = async () => { if (!tudoOk && !ress.value.trim()) { toast("Escreva o motivo da ressalva."); ress.focus(); return; }
    bt.disabled = true; bt.textContent = "Salvando…"; await encerrarChecklist(o, obs.value.trim(), tudoOk ? "" : ress.value.trim()); };
  out.push(h("div", { class: "resumo-aval" }, h("b", { text: "Condições para o checklist completo" }),
    h("ul", { class: "cond-lista" }, cond.map(c => h("li", { class: c.ok ? "ok" : c.duro ? "bad" : "warn" }, h("span", { class: "cond-ic", text: c.ok ? "✓" : "✗" }),
      h("span", {}, c.t, c.d ? h("span", { class: "meta", text: " · " + c.d }) : null, c.ir ? h("button", { class: "more", style: "margin-left:6px", onclick: () => { UI.obra = null; UI.aba = "materiais"; UI.mfiltro = "novo"; render(); scrollTo(0, 0); } }, "resolver") : null)))),
    h("label", { class: "f" }, "Comentário", obs),
    !tudoOk && !duro ? h("label", { class: "f" }, "Motivo da ressalva", ress) : null,
    duro ? h("p", { class: "meta", style: "margin:0", text: "Resolva as condições obrigatórias (avaliar os itens com Não e resolver as pendências do cliente) para completar o checklist." }) : null, bt));
  return out; }
async function encerrarChecklist(o, obs, ressalva) {
  await analisar(o, "Aprovado", obs, ressalva);
  const ob = D.obras[o.id]; if (!ob || ob.analise !== "Aprovado") return;
  try { const b64 = await pdfLiberacao(ob, { salvar: true }); toast("Salvando o PDF no Drive…");
    const r = await api({ acao: "supSalvarTermo", obra: ob.id, b64 }); ob.termo = r.id; gravar("supt-dados", D);
    toast(r.email ? "PDF salvo no Drive e enviado para " + r.email : "PDF salvo no Drive"); render(); }
  catch (e) { toast("Checklist completo, mas o PDF não foi salvo: " + e.message + ". Use “Baixar PDF do checklist completo”."); } }

/* ---------- pendências: todos os "Não" das obras ativas ---------- */
function pendencias() { const out = [];
  for (const o of obras()) { if (encerrada(o)) continue;
    for (const it of itensAtivos()) { const g = reg(o, it.codigo); if (g.status !== "Pendente" && g.status !== "Em andamento") continue;
      if (ehDoCampo(it) && !planejamento(o).liberada) continue;
      out.push({ o, it, g, venc: !!(g.prev && g.prev < hoje()) }); } }
  out.push(...pendenciasMateriais());
  return out.sort((a, b) => (a.g.prev || "9999").localeCompare(b.g.prev || "9999")); }
// baixa da pendência na aba Pendências: resolvida (técnico com foto, ou supervisor) → aceitar ou devolver
function celBaixa(p) {
  if (p.mat) return h("td", { class: "meta", text: "na aba Materiais" });
  const res = p.g.resol || null, k = p.o.id + "|" + p.it.codigo, aberto = UI.baixa === k, parar = e => e.stopPropagation();
  const enviar = async (passo, obs) => { try { await api({ acao: "supBaixaPendencia", passo, obra: p.o.id, cod: p.it.codigo, obs }); UI.baixa = null;
    toast(passo === "aceitar" ? "Resolução aceita: pendência fechada" : passo === "devolver" ? "Devolvida ao responsável" : "Marcada como resolvida"); await carregarCentral(); } catch (e) { toast(e.message); } };
  const campoObs = (ph, passo, rot, cor) => { const i = h("input", { class: "busca", placeholder: ph, style: "padding:5px 8px;font-size:12.5px;min-width:180px", onclick: parar });
    return h("div", { style: "display:flex;gap:6px;flex-wrap:wrap;margin-top:4px", onclick: parar }, i,
      h("button", { class: "btn", style: `padding:5px 10px;font-size:12px;background:var(--${cor})`, onclick: () => { if (!i.value.trim()) { toast("Escreva a observação."); i.focus(); return; } enviar(passo, i.value.trim()); } }, rot),
      h("button", { class: "more", onclick: () => { UI.baixa = null; render(); } }, "cancelar")); };
  if (res && res.s === "resolvido") return h("td", { onclick: parar },
    h("span", { class: "pill p-mob", text: "Resolvida · validar" }),
    h("div", { class: "meta", text: `${res.por || ""} · ${dataHora(res.em)}` + (res.obs ? ` · ${res.obs}` : "") + (res.fotos && res.fotos.length ? ` · ${res.fotos.length} foto(s)` : "") }),
    res.fotos && res.fotos.length ? miniFotos({ fotos: res.fotos.map(f => "d:" + f) }) : null,
    aberto ? campoObs("O que falta para aceitar?", "devolver", "Devolver", "bad")
      : h("div", { style: "display:flex;gap:6px;margin-top:4px" }, h("button", { class: "btn wa", style: "padding:5px 10px;font-size:12px", onclick: () => enviar("aceitar", "") }, "Aceitar resolução"),
          h("button", { class: "btn sec", style: "padding:5px 10px;font-size:12px", onclick: () => { UI.baixa = k; render(); } }, "Devolver")));
  return h("td", { onclick: parar },
    res && res.s === "devolvida" ? h("div", {}, h("span", { class: "pill p-bad", text: "Devolvida" }), h("div", { class: "meta", text: `${res.valPor || ""}: ${res.valObs || ""}` })) : h("span", { class: "pill p-warn", text: "Aberta" }),
    aberto ? campoObs("Como foi resolvido? (ex.: cliente concluiu, foto no WhatsApp)", "resolver", "Marcar resolvida", "ok")
      : h("button", { class: "more", style: "display:block;margin-top:4px", onclick: () => { UI.baixa = k; render(); } }, "Marcar resolvida")); }
function telaPendencias() {
  const todas = pendencias(), f = UI.pend || (UI.pend = { parte: "todas", venc: false, q: "" });
  const lista = todas.filter(p => (f.parte === "todas" || (f.parte === "sem" ? !p.g.parte : p.g.parte === f.parte)) && (!f.venc || p.venc)
    && (!f.q || [p.o.id, p.o.nome, p.o.cliente, p.it.item, p.g.obs, p.o.tecnico].join(" ").toLowerCase().includes(f.q.toLowerCase())));
  const cnt = k => todas.filter(p => k === "sem" ? !p.g.parte : p.g.parte === k).length;
  const c = (n, t, cls) => h("div", { class: "kpi " + (cls || "") }, h("b", { text: n }), h("span", { text: t }));
  const exportarP = () => { const A = [["ID Obra", "Obra", "Cliente", "Técnico", "Código", "Categoria", "Item", "Quem resolve", "Prazo", "Vencida", "O que falta", "Fotos"]];
    for (const p of lista) A.push([p.o.id, p.o.nome || "", p.o.cliente || "", p.o.tecnico || "", p.it.codigo, p.it.categoria, p.it.item, p.g.parte || "", p.g.prev ? new Date(p.g.prev + "T12:00:00") : "", p.venc ? "Sim" : "Não", p.g.obs || "", (p.g.fotos || []).length]);
    const wb = XLSX.utils.book_new(), w = XLSX.utils.aoa_to_sheet(A, { cellDates: true, dateNF: "dd/mm/yyyy" }); w["!cols"] = [12, 28, 22, 18, 9, 13, 48, 13, 11, 8, 48, 6].map(x => ({ wch: x }));
    XLSX.utils.book_append_sheet(wb, w, "PENDENCIAS"); XLSX.writeFile(wb, `Pendencias_ECTAS_${hoje()}.xlsx`, { cellDates: true }); };
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("div", { class: "kpis" }, c(todas.length, "Pendências abertas"), c(todas.filter(p => (p.g.resol || {}).s === "resolvido").length, "Resolvidas · validar", "mob"), c(todas.filter(p => p.venc).length, "Com prazo vencido", "bad"), c(cnt("Cliente"), "Do cliente", "warn"), c(cnt("ECTAS"), "Da ECTAS", "mob"), c(cnt("Terceiro"), "De terceiros"), c(cnt("sem"), "Sem responsável", "bad")),
    h("div", { class: "bar" },
      h("input", { class: "busca grow", id: "busca-pend", type: "search", placeholder: "Buscar obra, item, cliente ou técnico", value: f.q, style: "max-width:380px",
        oninput: e => { f.q = e.target.value; const pos = e.target.selectionStart; render(); const b = $("#busca-pend"); b.focus(); b.setSelectionRange(pos, pos); } }),
      h("div", { class: "chips" }, [["todas", "Todas"], ["Cliente", "Cliente"], ["ECTAS", "ECTAS"], ["Terceiro", "Terceiro"], ["sem", "Sem responsável"]].map(([k, t]) =>
        h("button", { class: "chip", "aria-pressed": String(f.parte === k), onclick: () => { f.parte = k; render(); } }, t)),
        h("button", { class: "chip", "aria-pressed": String(f.venc), onclick: () => { f.venc = !f.venc; render(); } }, "Só vencidas")),
      h("button", { class: "btn sec", style: "padding:8px 12px;font-size:13px", onclick: exportarP }, "Exportar (Excel)")),
    lista.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Obra", "Item", "Quem resolve", "Prazo", "O que falta", "Fotos", "Técnico", "Baixa"].map((t, i) => h("th", { class: i === 3 || i === 5 ? "n" : "", text: t })))),
      h("tbody", {}, lista.map(p => h("tr", { class: "click", onclick: () => { UI.obra = p.o.id; render(); scrollTo(0, 0); } },
        h("td", {}, h("span", { class: "code", text: p.o.id }), h("div", { class: "meta", text: [p.o.nome, p.o.cliente].filter(Boolean).join(" · ") })),
        h("td", {}, h("b", { text: p.it.codigo + " " }), p.it.item, h("div", { class: "meta", text: p.it.categoria })),
        h("td", {}, p.g.parte ? h("span", { class: "pill " + (p.g.parte === "Cliente" ? "p-warn" : p.g.parte === "ECTAS" ? "p-mob" : "p-na"), text: p.g.parte })
          : p.mat ? h("span", { class: "pill p-bad", text: "sem responsável" })
          : h("select", { style: "border:2px solid var(--bad);border-radius:8px;padding:4px 6px;font:inherit;font-size:12.5px", onclick: e => e.stopPropagation(), onchange: e => { if (e.target.value) salvarResposta(p.o, p.it.codigo, { parte: e.target.value }); } },
              h("option", { value: "" }, "Quem resolve?"), ["Cliente", "ECTAS", "Terceiro"].map(x => h("option", { value: x }, x)))),
        h("td", { class: "n", style: p.venc ? "color:var(--bad);font-weight:700" : "" }, p.g.prev ? fmt(p.g.prev) + (p.venc ? ` (${dias(hoje(), p.g.prev)}d)` : "")
          : p.mat ? "—" : h("input", { type: "date", title: "Prazo", style: "border:2px solid var(--bad);border-radius:8px;padding:3px 6px;font:inherit;font-size:12.5px", onclick: e => e.stopPropagation(), onchange: e => { if (e.target.value) salvarResposta(p.o, p.it.codigo, { prev: e.target.value }); } })),
        h("td", { text: p.g.obs || "" }), h("td", { class: "n", text: (p.g.fotos || []).length || "" }), h("td", { text: p.o.tecnico || "" }), celBaixa(p))))))
      : h("p", { class: "vazio", text: todas.length ? "Nenhuma pendência neste filtro." : "Nenhuma pendência aberta. Os itens marcados como Não pelo técnico aparecem aqui." })); }

/* campo para o supervisor digitar uma senha (de técnico ou de supervisor) */
function definirSenha(chave, min, max, salvar) {
  if (UI.editSenha !== chave) return h("button", { class: "btn sec", style: "padding:7px 10px;font-size:12px", onclick: () => { UI.editSenha = chave; render(); setTimeout(() => { const i = $("#ds-inp"); if (i) i.focus(); }, 30); } }, "Definir senha");
  const msg = h("span", { class: "meta", style: "color:var(--bad)" });
  const inp = h("input", { id: "ds-inp", class: "busca", style: "padding:6px 8px;font-size:13px;width:130px", autocomplete: "off", placeholder: max ? `${min} a ${max} números` : `mín. ${min} caracteres`,
    inputmode: max ? "numeric" : "text", maxlength: max ? String(max) : null });
  const ok = async () => { const v = inp.value.trim();
    if (max ? !new RegExp(`^\\d{${min},${max}}$`).test(v) : v.length < min) { msg.textContent = max ? `Use de ${min} a ${max} números.` : `Mínimo de ${min} caracteres.`; return; }
    UI.editSenha = null; await salvar(v); };
  inp.onkeydown = e => { if (e.key === "Enter") ok(); if (e.key === "Escape") { UI.editSenha = null; render(); } };
  return h("span", { class: "row", style: "gap:6px" }, inp, h("button", { class: "btn", style: "padding:7px 10px;font-size:12px", onclick: ok }, "Salvar"),
    h("button", { class: "more", onclick: () => { UI.editSenha = null; render(); } }, "Cancelar"), msg); }
/* ---------- acesso: minha senha, supervisores e avisos por e-mail ---------- */
/* ---------- PDF do checklist completo ---------- */
let logoSup = null;
const imgDims = src => new Promise(ok => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok(null); i.src = src; });
async function pdfLiberacao(o, opc) {
  opc = opc || {};
  if (!window.jspdf) { toast("Aguarde o painel terminar de carregar."); return; }
  toast("Gerando o PDF…");
  if (!logoSup) { const b = await (await fetch("../logo.png")).blob(); logoSup = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); }
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, M = 12, NAVY = [0, 43, 73], AZUL = [0, 115, 168], CINZA = [96, 96, 96], TXT = [29, 29, 27];
  const aprovado = o.enviadoCampo && o.analise === "Aprovado", q = campoResumo(o), pl = planejamento(o);
  let y = 0;
  const cab = () => { doc.addImage(logoSup, "PNG", M, 8, 34, 9); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...NAVY);
    doc.text(aprovado ? "CHECKLIST DE INSTALAÇÃO COMPLETO" : "CHECKLIST DE INSTALAÇÃO", W - M, 12, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA); doc.text(o.id + " · " + (o.nome || ""), W - M, 16.5, { align: "right" });
    doc.setDrawColor(102, 211, 205); doc.setLineWidth(0.8); doc.line(M, 20, W - M, 20); y = 26; doc.setTextColor(...TXT); };
  const quebra = alt => { if (y + alt > 284) { doc.addPage(); cab(); return true; } return false; };
  const titulo = t => { quebra(12); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...AZUL); doc.text(t.toUpperCase(), M, y); y += 2; doc.setDrawColor(...AZUL); doc.setLineWidth(0.3); doc.line(M, y, W - M, y); y += 5; doc.setTextColor(...TXT); };
  const tabela = (cols, linhas, corCol) => {
    const cabT = () => { doc.setFillColor(...NAVY); doc.rect(M, y - 4, W - 2 * M, 6, "F"); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5);
      let x = M; cols.forEach(c => { doc.text(c[0], x + 1, y); x += c[1]; }); y += 4; doc.setTextColor(...TXT); doc.setFont("helvetica", "normal"); };
    cabT();
    for (const l of linhas) { doc.setFontSize(8); const q2 = l.map((t, i) => doc.splitTextToSize(String(t == null ? "" : t), cols[i][1] - 2)); const alt = Math.max(...q2.map(z => z.length)) * 3.3 + 2;
      if (quebra(alt + 6)) cabT();
      let x = M; q2.forEach((z, i) => { if (corCol && corCol[0] === i) { const c2 = corCol[1](l[i]); doc.setTextColor(...c2); doc.setFont("helvetica", "bold"); } doc.text(z, x + 1, y + 2.4); doc.setTextColor(...TXT); doc.setFont("helvetica", "normal"); x += cols[i][1]; });
      y += alt; doc.setDrawColor(213, 222, 229); doc.setLineWidth(0.2); doc.line(M, y - 1, W - M, y - 1); } y += 3; };
  const rot = s => s === "Concluído" ? "Sim" : s === "Não aplicável" ? "N/A" : s ? "Não" : "—";
  const corResp = t => t === "Sim" ? [30, 123, 74] : t === "Não" ? [163, 18, 42] : [96, 96, 96];
  // data em que o item foi concluído; pendência ainda aberta aparece como "em aberto"
  const concluidoEm = g => g.status === "Concluído" ? fmt(g.concl || (g.resol && String(g.resol.em || "").slice(0, 10)) || "") : g.status === "Pendente" || g.status === "Em andamento" ? "em aberto" : "";
  cab();
  // situação
  const comRess = aprovado && o.ressalva;
  doc.setFillColor(...(aprovado && !comRess ? [221, 243, 230] : [255, 240, 199])); doc.roundedRect(M, y - 4, W - 2 * M, 12, 2, 2, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...(aprovado && !comRess ? [30, 123, 74] : [138, 90, 0]));
  doc.text(comRess ? "CHECKLIST COMPLETO COM RESSALVA" : aprovado ? "CHECKLIST COMPLETO" : "DOCUMENTO DE CONFERÊNCIA · CHECKLIST AINDA NÃO COMPLETO", M + 4, y + 3.5); y += 14; doc.setTextColor(...TXT);
  doc.setFontSize(9);
  const info = [["Obra", (o.id + " · " + (o.nome || ""))], ["Cliente", o.cliente], ["Cidade/UF", o.cidade], ["Modelo / tipo de ETE", o.modelo], ["Responsável ECTAS", o.respEctas], ["Contato do cliente", [o.contato, o.telefone].filter(Boolean).join(" · ")],
    ["Técnico de campo", o.tecnico], ["Previsão de mobilização", fmt(o.previsaoMob)], ["Autorizado ao campo", o.liberadoCampo ? dataHora(o.liberadoCampo) + (o.liberadoPor ? " por " + o.liberadoPor : "") : ""],
    ["Verificação concluída", o.enviadoCampo ? dataHora(o.enviadoCampo) + (o.enviadoPor ? " por " + o.enviadoPor : "") : "ainda não concluída"],
    ["Encerramento", o.analise ? (o.analise === "Aprovado" ? "Encerrado" : o.analise) + " em " + dataHora(o.analiseEm) + (o.analisePor ? " por " + o.analisePor : "") : "pendente"], ["Comentário", o.analiseObs], ["RESSALVA", aprovado ? o.ressalva : ""],
    ["Resultado", `Campo: ${q.sim} Sim · ${q.nao} Não · ${q.na} N/A · ${q.vazio} sem resposta · Supervisor (planejamento e cliente p/ mobilização): ${pl.ok}/${pl.total}`]];
  for (const [k, v] of info) { if (!v) continue; doc.setFont("helvetica", "bold"); doc.text(k + ":", M, y); doc.setFont("helvetica", "normal"); const t = doc.splitTextToSize(String(v), W - 2 * M - 46); quebra(t.length * 4.4); doc.text(t, M + 46, y); y += 4.4 * t.length; }
  y += 3;
  const pend = pendencias().filter(p => p.o.id === o.id);
  if (pend.length) { titulo(`Pendências (${pend.length})`);
    tabela([["Cód.", 15], ["Item", 62], ["Quem resolve", 24], ["Prazo", 18], ["O que falta", W - 2 * M - 119]], pend.map(p => [p.it.codigo, p.it.item, p.g.parte || "—", p.g.prev ? fmt(p.g.prev) + (p.venc ? " (vencido)" : "") : "—", p.g.obs || ""])); }
  const plan = itensPlanejamento();
  if (plan.length) { titulo("Planejamento (supervisor)");
    tabela([["Cód.", 15], ["Item", 80], ["Resp.", 13], ["Prazo", 17], ["Concluído em", 20], ["Observação", W - 2 * M - 145]], plan.map(it => { const g = reg(o, it.codigo); return [it.codigo, it.item, rot(g.status), fmt(g.prev), concluidoEm(g), [g.parte ? "Resolve: " + g.parte : "", g.obs].filter(Boolean).join(" · ")]; }), [2, corResp]); }
  const cliPdf = itensCliente();
  if (cliPdf.length) { titulo("Confirmação com o cliente (supervisor)");
    tabela([["Cód.", 15], ["Item", 80], ["Resp.", 13], ["Prazo", 17], ["Concluído em", 20], ["Observação", W - 2 * M - 145]], cliPdf.map(it => { const g = reg(o, it.codigo); return [it.codigo, it.item, rot(g.status), fmt(g.prev), concluidoEm(g), [g.parte ? "Resolve: " + g.parte : "", g.obs].filter(Boolean).join(" · ")]; }), [2, corResp]); }
  titulo("Checklist do campo (técnico)");
  const cats = [...new Set(camposDoCampo().map(i => i.categoria))];
  for (const c of cats) { quebra(14); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...NAVY); doc.text(c, M, y); y += 4.5; doc.setTextColor(...TXT);
    // item que teve pendência (Não): prazo e data em que foi concluído (ou "em aberto")
    tabela([["Cód.", 15], ["Item", 80], ["Resp.", 13], ["Prazo", 17], ["Concluído em", 20], ["Observação", W - 2 * M - 145]], camposDoCampo().filter(i => i.categoria === c).map(it => { const g = reg(o, it.codigo);
      const teveP = g.status === "Pendente" || g.status === "Em andamento" || !!g.parte || !!g.prev || !!(g.resol && g.resol.s) || /Resolvido/.test(g.obs || "");
      return [it.codigo, it.item, rot(g.status), teveP ? fmt(g.prev) : "", teveP ? (g.status === "Concluído" ? fmt(g.concl || (g.resol && String(g.resol.em || "").slice(0, 10)) || String(g.em || "").slice(0, 10)) : g.status === "Não aplicável" ? "" : "em aberto") : "",
        [g.parte ? "Resolve: " + g.parte : "", g.obs].filter(Boolean).join(" · ")]; }), [2, corResp]); }
  const lsPdf = (o.listas || []).filter(l => l.enviadaEm);
  if (lsPdf.length) { titulo("Listas de materiais (conferência do campo)");
    const DEC = { reposicao: "Reposição pedida", enviado: "Enviado à obra", aceito: "Aceito sem reposição", realizada: "Reposição realizada", local: "Compra local" };
    const corSit = t => /^Chegou/.test(t) ? [30, 123, 74] : /realizada|Aceito|Compra local/.test(t) ? [0, 115, 168] : /Sem conferir/.test(t) ? [96, 96, 96] : [163, 18, 42];
    for (const l of lsPdf) { const vale = (l.itens || []).filter(i => i.cor !== "excluido" && i.cor !== "definir"), c = l.conferencia || {}, an = l.analise || {};
      const nOk = vale.filter(i => (c[i.n] || {}).s === "ok").length;
      quebra(16); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...NAVY); doc.text((l.titulo || l.arquivo) + (l.revisao ? " · rev. " + l.revisao : ""), M, y);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
      doc.text(`${vale.length} itens · ${nOk} chegaram · ${vale.length - nOk} faltando` + (l.conferidoEm ? ` · conferida em ${dataHora(l.conferidoEm)} por ${l.conferidoPor || "técnico"}` : " · não conferida"), W - M, y, { align: "right" }); y += 4.5; doc.setTextColor(...TXT);
      tabela([["Nº", 9], ["Descrição", 80], ["Un", 10], ["Previsto", 15], ["Chegou", 14], ["Falta", 13], ["Situação", W - 2 * M - 141]], vale.map(i => { const x = c[i.n] || {}, d = an[i.n] || {}, prev = numQ(i.qtd);
        const rec = x.s === "ok" ? prev : x.s === "parcial" ? numQ(x.rec) : 0, falta = Math.max(0, prev - rec);
        const sit = d.d === "local" ? "Compra local" + (d.real ? " · " + fmt(d.real) : "") : x.s === "ok" ? "Chegou" + (d.d ? " (" + (DEC[d.d] || d.d).toLowerCase() + ")" : "") : !x.s ? "Sem conferir" : (DEC[d.d] || "Faltou · aguardando supervisor") + (d.d === "reposicao" && d.prev ? " até " + fmt(d.prev) : "") + (d.sr ? " · " + d.sr : "");
        return [i.n, i.desc + (d.obs && x.s !== "ok" ? " · Obs.: " + d.obs : ""), i.un || "", fmtN(prev), x.s ? fmtN(rec) : "—", x.s ? (falta ? fmtN(falta) : "0") : "—", sit]; }), [6, corSit]); } }
  // fotos das pendências
  const fotos = []; for (const p of pend.filter(p => !p.mat)) for (const f of (p.g.fotos || []).filter(x => String(x).startsWith("d:"))) fotos.push({ id: f.slice(2), leg: p.it.codigo + " · " + p.it.item });
  if (fotos.length && D.fonte === "central") { titulo("Fotos das pendências");
    const larg = (W - 2 * M - 6) / 2; let col = 0, altLinha = 0;
    for (const f of fotos.slice(0, 16)) {
      try { if (!cacheFoto[f.id]) cacheFoto[f.id] = api({ acao: "supFoto", id: f.id }).then(r => "data:image/jpeg;base64," + r.b64);
        const src = await cacheFoto[f.id], d = await imgDims(src); if (!d) continue;
        const alt = Math.min(larg * d.h / d.w, 80);
        if (col === 0 && quebra(alt + 8)) { }
        const x = M + col * (larg + 6), w2 = alt * d.w / d.h;
        doc.addImage(src, "JPEG", x, y, w2, alt); doc.setFontSize(7); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(f.leg, larg)[0], x, y + alt + 3.5); doc.setTextColor(...TXT);
        altLinha = Math.max(altLinha, alt + 7); col++;
        if (col === 2) { col = 0; y += altLinha; altLinha = 0; }
      } catch (e) { } }
    if (col) y += altLinha; }
  // assinaturas: técnico (no celular, opcional) e supervisor que encerrou
  let assin = null;
  if (o.assinatura && D.fonte === "central") { try { if (!cacheFoto[o.assinatura]) cacheFoto[o.assinatura] = api({ acao: "supFoto", id: o.assinatura }).then(r => "data:image/png;base64," + r.b64); assin = await cacheFoto[o.assinatura]; } catch (e) { } }
  if (aprovado || assin) { quebra(36); y += 6;
    if (assin) { try { doc.addImage(assin, "PNG", M + 5, y, 60, 18); } catch (e) { } }
    y += 20; doc.setDrawColor(...CINZA); doc.setFontSize(8);
    if (assin) { doc.line(M, y, M + 80, y); doc.text((o.enviadoPor || o.tecnico || "Técnico") + " · técnico de campo", M, y + 4); doc.text("Verificação concluída em " + dataHora(o.enviadoCampo), M, y + 8); }
    if (aprovado) { doc.line(W - M - 80, y, W - M, y); doc.text((o.analisePor || "Supervisor") + " · ECTAS Saneamento", W - M - 80, y + 4); doc.text("Encerrado em " + dataHora(o.analiseEm), W - M - 80, y + 8); }
    y += 12; }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7); doc.setTextColor(...CINZA);
    doc.text("Gerado em " + new Date().toLocaleString("pt-BR") + ((D.eu && D.eu.nome) ? " por " + D.eu.nome : "") + " · ECTAS Saneamento", M, 292); doc.text(i + "/" + n, W - M, 292, { align: "right" }); }
  doc.save(`${aprovado ? "Checklist completo" : "Checklist"} ${o.id} ${hoje()}.pdf`);
  if (opc.salvar) return doc.output("datauristring").split(",")[1]; }

/* ---------- itens do checklist (carregados da planilha) ---------- */
const ETAPAS = ["Mobilização", "Montagem", "Testes", "Start-up"];
function lerItensDaPlanilha(wb) {
  const nomes = wb.SheetNames;
  const aba = nomes.find(n => /^itens$/i.test(n.trim())) || nomes.find(n => /iten/i.test(n)) || nomes[0];
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, defval: "" });
  const sem = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  let cab = -1, col = {};
  for (let i = 0; i < Math.min(linhas.length, 15) && cab < 0; i++) {
    const r = linhas[i].map(sem);
    const iItem = r.findIndex(c => /^item/.test(c) || /verifica/.test(c));
    if (iItem >= 0 && r.some(c => /^cod/.test(c) || /^categ/.test(c))) {
      cab = i; col = { item: iItem, codigo: r.findIndex(c => /^cod/.test(c)), categoria: r.findIndex(c => /^categ/.test(c)),
        etapa: r.findIndex(c => /etapa/.test(c)), referencia: r.findIndex(c => /refer/.test(c)), ativo: r.findIndex(c => /^ativo/.test(c)), quem: r.findIndex(c => /quem|confere/.test(c)) }; } }
  if (cab < 0) throw new Error(`Não achei o cabeçalho na aba "${aba}". A aba precisa ter as colunas Código, Categoria e Item de verificação.`);
  const pega = (r, k) => col[k] >= 0 ? String(r[col[k]] ?? "").trim() : "";
  const lista = [], vistos = new Set(); let n = 0;
  for (const r of linhas.slice(cab + 1)) {
    const item = pega(r, "item"); if (!item) continue;
    let codigo = pega(r, "codigo").toUpperCase().replace(/\s+/g, "-"); if (!codigo || vistos.has(codigo)) codigo = "IT-" + String(++n).padStart(2, "0");
    vistos.add(codigo);
    const etapa = ETAPAS.find(e => sem(e) === sem(pega(r, "etapa"))) || "Mobilização";
    lista.push({ codigo, categoria: pega(r, "categoria") || "Geral", item, etapa, referencia: pega(r, "referencia"), ativo: !/^n(ã|a)o$/i.test(pega(r, "ativo")), quem: pega(r, "quem") }); }
  if (!lista.length) throw new Error(`A aba "${aba}" não tem itens abaixo do cabeçalho.`);
  return { aba, lista }; }
async function importarItens(f) {
  UI.erro = "";
  try {
    const { aba, lista } = lerItensDaPlanilha(XLSX.read(await f.arrayBuffer()));
    const ativos = lista.filter(i => i.ativo !== false).length;
    if (CENTRAL.url) { await api({ acao: "supSalvarItens", itens: lista }); await carregarCentral(); }
    else { D.itens = lista; D.itensOrigem = `${f.name} (aba ${aba}) em ${new Date().toLocaleString("pt-BR")}`; if (!D.fonte) D.fonte = "arquivos"; gravar("supt-dados", D); }
    toast(`${ativos} itens carregados da planilha.`); render();
  } catch (e) { UI.erro = e.senha ? e.message : (e.message || "Não foi possível ler a planilha."); render(); } }
async function trocarQuem(it) {
  const novo = quemConfere(it) === "Campo" ? "Supervisor" : "Campo";
  const lista = (D.itens && D.itens.length ? D.itens : ITENS_BASE()).map(i => ({ ...i, quem: i.codigo === it.codigo ? novo : quemConfere(i) }));
  if (CENTRAL.url) { try { await api({ acao: "supSalvarItens", itens: lista }); toast(`${it.codigo} agora é conferido ${novo === "Campo" ? "pelo técnico em campo" : "pelo supervisor com o cliente"}`); await carregarCentral(); }
    catch (e) { UI.erro = e.senha ? e.message : "Sem conexão com a central."; render(); } }
  else { D.itens = lista; gravar("supt-dados", D); render(); } }
function telaItens() {
  const its = itensAtivos(), cats = [...new Set(its.map(i => i.categoria))];
  const inp = h("input", { type: "file", id: "imp-itens", accept: ".xlsx,.xls", hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ""; if (f) importarItens(f); } });
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px" },
      h("b", { text: "Itens da lista de checagem" }),
      h("p", { class: "meta", style: "margin:0", text: "Cada item é conferido pelo supervisor (planejamento e confirmação com o cliente) ou pelo técnico em campo. Regra padrão: Planejamento, itens com etapa Mobilização e Materiais ficam com o supervisor; os demais (prazo na montagem, testes ou start-up) ficam com o técnico. Use o botão da coluna “Quem confere” para trocar um item." }),
      h("p", { class: "meta", style: "margin:0", text: "Para mudar os itens, edite a aba ITENS da planilha de controle (Código, Categoria, Item de verificação, Etapa limite e, se quiser, Ativo e Quem confere) e carregue a planilha aqui." }),
      h("div", { class: "row" }, h("span", { class: "pill p-mob", text: `Supervisor: ${its.filter(i => !ehDoCampo(i)).length} itens` }), h("span", { class: "pill p-ok", text: `Técnico em campo: ${its.filter(ehDoCampo).length} itens` })),
      h("p", { class: "meta", style: "margin:0", text: CENTRAL.url ? "Com a central ligada, a lista vai para todas as obras automaticamente." : "Os links das obras enviados a partir de agora levam esta lista. Obras já enviadas mantêm a lista antiga até você reenviar o link." }),
      D.itensOrigem ? h("p", { class: "meta", style: "margin:0", text: "Última carga: " + D.itensOrigem }) : null,
      h("label", { class: "btn", for: "imp-itens", style: "align-self:flex-start;cursor:pointer" }, "Carregar itens da planilha (Excel)"), inp),
    h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nº", "Código", "Item de verificação", "Etapa limite", "Quem confere"].map(t => h("th", { text: t })))),
      h("tbody", {}, (() => { let n = 0; return cats.flatMap(c => [h("tr", {}, h("td", { colspan: "5", style: "background:var(--surface2);font-weight:800;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)", text: c + " · " + its.filter(i => i.categoria === c).length })),
        ...its.filter(i => i.categoria === c).map(i => h("tr", {}, h("td", { class: "n", text: ++n }), h("td", {}, h("span", { class: "code", text: i.codigo })), h("td", { text: i.item }), h("td", { text: i.etapa }),
          h("td", {}, ehPlanejamento(i) ? h("span", { class: "pill p-mob", text: "Supervisor" })
            : h("button", { class: "btn sec", style: "padding:5px 10px;font-size:12px;" + (ehDoCampo(i) ? "color:var(--ok);border-color:var(--ok)" : "color:var(--mob);border-color:var(--mob)"), title: "Trocar quem confere",
                onclick: () => trocarQuem(i) }, ehDoCampo(i) ? "Técnico em campo ⇄" : "Supervisor ⇄"))))]); })())))); }

/* ---------- técnicos ---------- */
const tecnicos = () => (D.tecnicos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
const tecnicoDe = nome => (D.tecnicos || []).find(t => t.nome === nome) || null;
const novoCodigo = () => { const usados = new Set((D.tecnicos || []).map(t => t.codigo)); let c; do { c = String(100000 + Math.floor(Math.random() * 900000)); } while (usados.has(c)); return c; };
async function salvarTecnico(t, aviso) {
  UI.erro = "";
  if (CENTRAL.url) {
    try { await api({ acao: "supSalvarTecnico", tecnico: t }); toast(aviso); await carregarCentral(); return true; }
    catch (e) { UI.erro = e.senha ? e.message : (e.message && e.message !== "erro" ? e.message : "Sem conexão com a central."); render(); return false; } }
  const lista = (D.tecnicos || []).filter(x => x.nome !== (t.nomeAntigo || t.nome));
  if (lista.some(x => x.codigo === t.codigo)) { UI.erro = "Esta senha já é de outro técnico."; render(); return false; }
  const novo = { nome: t.nome, codigo: t.codigo, telefone: t.telefone || "", ativo: t.ativo !== false };
  D.tecnicos = [...lista, novo];
  if (t.nomeAntigo && t.nomeAntigo !== t.nome) for (const o of Object.values(D.obras)) if (o.tecnico === t.nomeAntigo) o.tecnico = t.nome;
  if (!D.fonte) D.fonte = "arquivos";
  gravar("supt-dados", D); toast(aviso); render(); return true; }
const foneWa = t => String((t && t.telefone) || "").replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1");
function telaTecnicos_orig() {
  const msg = h("span", { class: "meta" });
  const form = h("form", { class: "card form", onsubmit: async e => { e.preventDefault();
      const nome = $("#t-nome").value.trim(), codigo = $("#t-cod").value.trim(), telefone = $("#t-fone").value.trim(), email = $("#t-email").value.trim();
      if (!nome) return; if (!/^\d{4,8}$/.test(codigo)) { msg.textContent = "A senha tem de 4 a 8 números."; return; }
      if (tecnicoDe(nome)) { msg.textContent = "Já existe um técnico com esse nome."; return; }
      if (await salvarTecnico({ nome, codigo, telefone, email, ativo: true }, "Técnico cadastrado")) { $("#t-nome").value = ""; $("#t-fone").value = ""; $("#t-email").value = ""; $("#t-cod").value = novoCodigo(); } } },
    h("div", { class: "full", style: "font-weight:700", text: "Cadastrar técnico de campo" }),
    h("label", { class: "f" }, "Nome", h("input", { id: "t-nome", required: true, autocomplete: "off" })),
    h("label", { class: "f" }, "Telefone (WhatsApp)", h("input", { id: "t-fone", inputmode: "tel", placeholder: "(47) 99999-0000" })),
    h("label", { class: "f" }, "E-mail (avisos de obra liberada, devolvida e validada)", h("input", { id: "t-email", type: "email", autocomplete: "off" })),
    h("label", { class: "f" }, "Senha de acesso (digite ou use a sugerida, 4 a 8 números)", h("input", { id: "t-cod", required: true, inputmode: "numeric", value: novoCodigo(), maxlength: "8", autocomplete: "off" })),
    h("div", { class: "row", style: "align-items:flex-end" }, h("button", { class: "btn", type: "submit" }, "Cadastrar técnico"), msg));
  const linhas = tecnicos().map(t => { const n = Object.values(D.obras).filter(o => o.tecnico === t.nome && !encerrada(o)).length;
    const txt = `Olá, ${t.nome}! Seu acesso ao Checklist de Pré-Instalação ECTAS:\n${APP_CAMPO}\nUsuário: ${t.nome}\nSenha: ${t.codigo}\nNão compartilhe esta senha.`;
    const exc = h("button", { class: "btn sec", style: "padding:7px 10px;font-size:12px;color:var(--bad);border-color:var(--bad)" }, "Excluir");
    exc.onclick = async () => { if (!exc.classList.contains("arm")) { exc.classList.add("arm"); exc.textContent = "Confirmar exclusão"; setTimeout(() => { if (exc.isConnected) { exc.classList.remove("arm"); exc.textContent = "Excluir"; } }, 4000); return; }
      try { await api({ acao: "supExcluirTecnico", nome: t.nome }); toast("Técnico excluído"); await carregarCentral(); } catch (e) { UI.erro = e.message; render(); } };
    return h("tr", { style: t.ativo === false ? "opacity:.55" : "" }, h("td", {}, h("b", { text: t.nome })), h("td", { text: t.telefone || "" }),
      h("td", {}, h("input", { class: "busca", type: "email", style: "padding:6px 8px;font-size:13px;min-width:180px", value: t.email || "", placeholder: "sem e-mail",
        onchange: e => salvarTecnico({ ...t, email: e.target.value.trim(), nomeAntigo: t.nome }, "E-mail salvo") })),
      h("td", { class: "n" }, h("span", { class: "code", text: t.codigo })), h("td", { class: "n", text: n }),
      h("td", {}, h("div", { class: "row" },
        h("a", { class: "btn wa", style: "padding:7px 10px;font-size:12px", href: "https://wa.me/" + foneWa(t) + "?text=" + encodeURIComponent(txt), target: "_blank", rel: "noopener" }, "Enviar acesso"),
        definirSenha("tec-" + t.nome, 4, 8, nova => salvarTecnico({ ...t, codigo: nova, nomeAntigo: t.nome }, "Senha de " + t.nome + " definida. Envie para o técnico.")),
        h("button", { class: "btn sec", style: "padding:7px 10px;font-size:12px", onclick: () => salvarTecnico({ ...t, codigo: novoCodigo(), nomeAntigo: t.nome }, "Nova senha gerada. Envie para o técnico.") }, "Gerar nova senha"),
        h("button", { class: "btn sec", style: "padding:7px 10px;font-size:12px", onclick: () => salvarTecnico({ ...t, ativo: t.ativo === false, nomeAntigo: t.nome }, t.ativo === false ? "Técnico reativado" : "Técnico desativado") }, t.ativo === false ? "Reativar" : "Desativar"),
        CENTRAL.url ? exc : null))); });
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("p", { class: "meta", style: "margin:0", text: "Cada técnico entra no app de campo com a senha dele e só vê as obras em que é o responsável. Também dá para cadastrar o responsável direto no cadastro da obra. Um técnico desativado perde o acesso." }),
    form,
    linhas.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Técnico", "Telefone", "E-mail", "Senha atual", "Obras ativas", ""].map((t, i) => h("th", { class: i === 3 || i === 4 ? "n" : "", text: t })))), h("tbody", {}, linhas)))
      : h("p", { class: "vazio", text: "Nenhum técnico cadastrado ainda." })); }

function blocoResponsavel_orig(v) {
  const ativos = tecnicos().filter(t => t.ativo !== false || t.nome === v.tecnico);
  const novo = !ativos.length;
  const caixa = h("div", { class: "full card", id: "novo-resp", style: "display:" + (novo ? "grid" : "none") + ";grid-template-columns:1fr 1fr;gap:10px;background:var(--surface2)" },
    h("div", { style: "grid-column:1/-1;font-weight:700", text: "Novo responsável de campo" }),
    h("label", { class: "f" }, "Nome do responsável", h("input", { id: "o-novoNome", name: "novoNome", autocomplete: "off" })),
    h("label", { class: "f" }, "Telefone (WhatsApp)", h("input", { id: "o-novoFone", name: "novoFone", inputmode: "tel", placeholder: "(47) 99999-0000" })),
    h("label", { class: "f" }, "E-mail (opcional)", h("input", { id: "o-novoEmail", name: "novoEmail", type: "email", autocomplete: "off" })),
    h("label", { class: "f" }, "Senha de acesso (digite ou use a sugerida, 4 a 8 números)", h("input", { id: "o-novaSenha", name: "novaSenha", inputmode: "numeric", maxlength: "8", value: novoCodigo(), autocomplete: "off" })),
    h("p", { class: "meta", style: "margin:0;align-self:end", text: "O técnico usa esta senha para entrar no app e abrir as obras vinculadas a ele." }));
  const sel = h("select", { id: "o-tecnico", name: "tecnico", required: true, onchange: e => { $("#novo-resp").style.display = e.target.value === "__novo" ? "grid" : "none"; } },
    h("option", { value: "" }, "Escolha o responsável"),
    ativos.map(t => h("option", { value: t.nome, selected: t.nome === v.tecnico || null }, t.nome)),
    h("option", { value: "__novo", selected: novo || null }, "+ Cadastrar novo responsável"));
  return h("div", { class: "full", style: "display:flex;flex-direction:column;gap:10px" },
    h("label", { class: "f" }, "Responsável de campo (preenche o checklist)", sel), caixa); }

/* ---------- link da obra para o técnico responsável ---------- */
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function fecharPacote(dados, codigo) {   // cifra a obra com o código pessoal do técnico: só ele abre o link
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(codigo), "PBKDF2", false, ["deriveKey"]);
  const chave = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, new TextEncoder().encode(JSON.stringify(dados)));
  return { s: b64u(salt), i: b64u(iv), c: b64u(c) }; }
const cacheLink = {};
async function linkObra(o) {
  if (CENTRAL.url) return APP_CAMPO + "#obra-" + o.id;   // com a central, a obra já chega só para o técnico responsável
  const t = tecnicoDe(o.tecnico); if (!t) throw new Error("sem técnico");
  const campos = ["id", "nome", "cliente", "cidade", "modelo", "respEctas", "contato", "telefone", "dataVerificacao", "previsaoMob", "situacao", "obs", "tecnico", "liberadoCampo", "analise", "analiseEm", "analiseObs"];
  const dados = {}; for (const k of campos) if (o[k]) dados[k] = o[k];
  dados.itens = itensAtivos().map(i => [i.codigo, i.categoria, i.item, i.etapa, i.referencia || ""]);   // lista de checagem da planilha
  dados.checklist = {}; for (const it of itensPlanejamento()) { const g = reg(o, it.codigo); if (g.status) dados.checklist[it.codigo] = { status: g.status, obs: g.obs || "", em: g.em, por: "Supervisor" }; }
  const chave = JSON.stringify(dados) + "|" + t.codigo;
  if (cacheLink[o.id] && cacheLink[o.id].k === chave) return cacheLink[o.id].url;
  const pac = { t: t.nome, ...(await fecharPacote(dados, t.codigo)) };
  const url = APP_CAMPO + "#o=" + b64u(new TextEncoder().encode(JSON.stringify(pac)));
  cacheLink[o.id] = { k: chave, url }; return url; }
const textoLink = o => { const t = tecnicoDe(o.tecnico); return `Olá, ${o.tecnico}! A obra ${o.id} ${o.nome || ""} foi liberada para você preencher o checklist de pré-instalação.\nSua senha de acesso: ${t ? t.codigo : ""}\nAbra o link:`; };
async function compartilharLink(o) {
  if (!tecnicoDe(o.tecnico)) { toast("Escolha o técnico responsável antes de enviar o link."); UI.form = o.id; render(); return; }
  UI.link = o.id; render(); }
function blocoLink(o) {
  if (UI.link !== o.id || !planejamento(o).liberada) return null;   // o aviso ao técnico só aparece depois da autorização
  const t = tecnicoDe(o.tecnico);
  if (CENTRAL.url) {   // com a central, a obra aparece sozinha para o técnico ao entrar com a senha
    const txt = t ? `Olá, ${t.nome}! A obra ${o.id} ${o.nome || ""} está liberada no Checklist ECTAS (versão de teste):\n${APP_CAMPO}\nEntre com o mesmo usuário e senha do Diário de Obra (${t.login || ""}).` : "";
    return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;border-color:var(--teal)" },
      h("b", { text: "Obra liberada para " + (t ? t.nome : "o técnico") }),
      h("p", { class: "meta", style: "margin:0", text: "Não precisa enviar senha: o técnico entra no app com o usuário e a senha do Diário de Obra e a obra já aparece." }),
      t ? h("div", { class: "meta", text: "Endereço do app: " + APP_CAMPO + " · Usuário do Diário: " + (t.login || "") }) : null,
      t ? h("a", { class: "btn sec", style: "align-self:flex-start", href: "https://wa.me/" + foneWa(t) + "?text=" + encodeURIComponent(txt), target: "_blank", rel: "noopener" }, "Avisar o técnico pelo WhatsApp") : null); }
  const inp = h("input", { class: "busca", id: "link-obra", readonly: true, value: "Gerando o link…", onfocus: e => e.target.select() });
  const wa = h("a", { class: "btn wa", target: "_blank", rel: "noopener" }, "Enviar no WhatsApp para " + (t ? t.nome : ""));
  linkObra(o).then(url => { inp.value = url; wa.href = "https://wa.me/" + foneWa(t) + "?text=" + encodeURIComponent(textoLink(o) + "\n" + url); })
    .catch(() => { inp.value = "Escolha o técnico responsável da obra."; });
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;border-color:var(--teal)" },
    h("b", { text: "Acesso da obra para " + (t ? t.nome : "o técnico") }),
    t ? h("div", { class: "row" }, h("span", { class: "meta", text: "Senha de acesso do técnico:" }), h("span", { class: "code", style: "font-size:20px", text: t.codigo })) : null,
    h("p", { class: "meta", style: "margin:0", text: "O técnico abre o link e entra com a senha dele. O link só abre para o responsável vinculado à obra." }),
    inp, h("div", { class: "row" },
      h("button", { class: "btn", onclick: async () => { try { await navigator.clipboard.writeText(textoLink(o) + "\n" + inp.value); toast("Link copiado"); } catch (e) { inp.focus(); inp.select(); toast("Selecione e copie o link"); } } }, "Copiar link"), wa)); }

/* ---------- mês a mês ---------- */
function calcMes(ano) {
  const linhas = MESES.map(() => ({ prev: 0, mob: 0, mobPrazo: 0, prazoMes: 0, conc: 0, noPrazo: 0, atraso: 0, atrasados: 0 }));
  const noAno = d => d && +d.slice(0, 4) === ano, mes = d => +d.slice(5, 7) - 1;
  for (const o of obras()) {
    if (noAno(o.previsaoMob)) linhas[mes(o.previsaoMob)].prev++;
    if (noAno(o.dataRealMob)) { const L = linhas[mes(o.dataRealMob)]; L.mob++; if (o.previsaoMob && o.dataRealMob <= o.previsaoMob) L.mobPrazo++; }
    for (const it of itensAtivos()) { const g = reg(o, it.codigo), s = g.status || "Pendente", sp = situacaoPrazo(g);
      if (noAno(g.prev) && s !== "Não aplicável") { linhas[mes(g.prev)].prazoMes++; if (sp === "Atrasado") linhas[mes(g.prev)].atrasados++; }
      if (s === "Concluído" && noAno(g.concl)) { const L = linhas[mes(g.concl)]; L.conc++; if (sp === "Concluído no prazo") L.noPrazo++; if (sp === "Concluído com atraso") L.atraso++; } } }
  const tot = linhas.reduce((a, l) => { for (const k in l) a[k] = (a[k] || 0) + l[k]; return a; }, {});
  return { linhas, tot }; }
function telaMes() {
  const anos = new Set([new Date().getFullYear()]);
  for (const o of obras()) { for (const d of [o.previsaoMob, o.dataRealMob]) if (d) anos.add(+d.slice(0, 4)); for (const g of Object.values(o.checklist || {})) for (const d of [g.prev, g.concl]) if (d) anos.add(+d.slice(0, 4)); }
  const { linhas, tot } = calcMes(UI.ano);
  const p = (a, b) => b ? pct(a / b) : "-";
  const row = (nome, l, cls) => h("tr", { class: cls || "" }, h("td", { text: nome }), ...[l.prev, l.mob, l.mobPrazo].map(v => h("td", { class: "n", text: v })),
    h("td", { class: "n", text: p(l.mobPrazo, l.mob) }), ...[l.prazoMes, l.conc, l.noPrazo, l.atraso].map(v => h("td", { class: "n", text: v })),
    h("td", { class: "n", text: p(l.noPrazo, l.noPrazo + l.atraso), style: l.noPrazo + l.atraso && l.noPrazo / (l.noPrazo + l.atraso) < .8 ? "color:var(--bad);font-weight:700" : "" }),
    h("td", { class: "n", text: l.atrasados, style: l.atrasados ? "color:var(--bad);font-weight:700" : "" }));
  const mesAtual = UI.ano === new Date().getFullYear() ? new Date().getMonth() : -1;
  const tabela = h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Mês", "Obras c/ mobilização prevista", "Obras mobilizadas", "Mobilizadas no prazo", "% mobil. no prazo", "Itens c/ prazo no mês", "Itens conferidos", "No prazo", "Com atraso", "% no prazo", "Atrasados em aberto"].map((t, i) => h("th", { class: i ? "n" : "", text: t, style: "white-space:normal;min-width:" + (i ? 78 : 90) + "px" })))),
    h("tbody", {}, linhas.map((l, i) => { const tr = row(MESES[i], l); if (i === mesAtual) tr.style.boxShadow = "inset 4px 0 0 var(--azul)"; return tr; }), row("TOTAL " + UI.ano, tot, "tot"))));
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("div", { class: "bar" }, h("b", { text: "Ano" }), h("select", { class: "ano", id: "ano", onchange: e => { UI.ano = +e.target.value; render(); } }, [...anos].sort().map(a => h("option", { value: a, selected: a === UI.ano || null }, a))),
      h("span", { class: "grow" }), h("span", { class: "meta", text: "Conferidos contam pela data em que foram marcados; prazos pela data prevista; obras pela previsão e pela data real de mobilização." })),
    grafico(linhas), tabela); }
function grafico(linhas) {
  const W = 720, H = 220, L = 34, B = 26, T = 12, max = Math.max(4, ...linhas.map(l => l.noPrazo + l.atraso + (l.conc - l.noPrazo - l.atraso)));
  const passo = Math.ceil(max / 4), topo = passo * 4, bw = (W - L - 10) / 12;
  const y = v => T + (H - T - B) * (1 - v / topo);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Itens concluídos por mês"); svg.style.width = "100%"; svg.style.height = "auto";
  const el = (n, a, t) => { const e = document.createElementNS("http://www.w3.org/2000/svg", n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; svg.append(e); return e; };
  for (let i = 0; i <= 4; i++) { const v = passo * i; el("line", { x1: L, x2: W - 6, y1: y(v), y2: y(v), stroke: "currentColor", "stroke-opacity": .12 }); el("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end" }, v); }
  linhas.forEach((l, i) => { const x = L + i * bw + bw * .18, w = bw * .64, sem = l.conc - l.noPrazo - l.atraso; let base = 0;
    for (const [v, cor] of [[l.noPrazo, "#0073A8"], [l.atraso, "#E07B39"], [sem, "#66D3CD"]]) { if (!v) continue; el("rect", { x, y: y(base + v), width: w, height: y(base) - y(base + v), fill: cor, rx: 2 }); base += v; }
    if (l.conc) el("text", { x: x + w / 2, y: y(l.conc) - 4, "text-anchor": "middle", style: "font-weight:700" }, l.conc);
    el("text", { x: x + w / 2, y: H - 8, "text-anchor": "middle" }, MESES[i].slice(0, 3)); });
  return h("div", { class: "card" }, h("b", { text: "Itens conferidos por mês" }),
    h("div", { class: "legenda" }, h("span", {}, h("i", { style: "background:#0073A8" }), "No prazo"), h("span", {}, h("i", { style: "background:#E07B39" }), "Com atraso"), h("span", {}, h("i", { style: "background:#66D3CD" }), "Sem data prevista")), svg); }

/* ---------- exportar consolidado ---------- */
function exportar() {
  const d = s => s ? new Date(s + "T12:00:00") : "";
  const O = [["ID Obra", "Obra / Empreendimento", "Cliente", "Cidade/UF", "Modelo / Tipo de ETE", "Responsável ECTAS", "Técnico responsável", "Contato do cliente", "Telefone / E-mail", "Data da verificação", "Previsão de mobilização", "Data real de mobilização", "Situação da obra", "Observações gerais", "% conferido", "Pendências p/ mobilização", "Itens atrasados", "Liberação p/ mobilização", "Checklist do campo", "Enviado pelo técnico em", "Análise do supervisor", "Comentário da análise"]];
  const R = [["ID Obra", "Código item", "Categoria", "Item de verificação", "Etapa limite", "Status", "Parte responsável", "Responsável (nome)", "Data prevista", "Data conclusão", "Situação do prazo", "Evidência (link foto/doc)", "Observações / Pendências", "Última atualização", "Atualizado por"]];
  for (const o of obras()) { const r = resumo(o);
    O.push([o.id, o.nome, o.cliente, o.cidade, o.modelo, o.respEctas, o.tecnico, o.contato, o.telefone, d(o.dataVerificacao), d(o.previsaoMob), d(o.dataRealMob), o.situacao, o.obs, r.pct, r.pendMob, r.atras, r.lib.t, statusCampo(o).t, o.enviadoCampo ? new Date(o.enviadoCampo) : "", o.analise || "", o.analiseObs || ""].map(x => x == null ? "" : x));
    for (const it of itensAtivos()) { const g = reg(o, it.codigo);
      R.push([o.id, it.codigo, it.categoria, it.item, it.etapa, g.status || "", g.parte || "", g.resp || "", d(g.prev), d(g.concl), situacaoPrazo(g), g.link || "", g.obs || "", g.em ? new Date(g.em) : "", g.por || ""]); } }
  const { linhas, tot } = calcMes(UI.ano);
  const M = [["Mês", "Obras c/ mobilização prevista", "Obras mobilizadas", "Mobilizadas no prazo", "Itens c/ prazo no mês", "Itens concluídos", "Concluídos no prazo", "Concluídos com atraso", "Atrasados em aberto"]];
  linhas.forEach((l, i) => M.push([MESES[i], l.prev, l.mob, l.mobPrazo, l.prazoMes, l.conc, l.noPrazo, l.atraso, l.atrasados]));
  M.push(["TOTAL " + UI.ano, tot.prev, tot.mob, tot.mobPrazo, tot.prazoMes, tot.conc, tot.noPrazo, tot.atraso, tot.atrasados]);
  const wb = XLSX.utils.book_new(), opt = { cellDates: true, dateNF: "dd/mm/yyyy" };
  const w1 = XLSX.utils.aoa_to_sheet(O, opt), w2 = XLSX.utils.aoa_to_sheet(R, opt), w3 = XLSX.utils.aoa_to_sheet(M);
  w1["!cols"] = [12, 32, 24, 16, 22, 20, 20, 20, 22, 13, 13, 13, 18, 40, 11, 12, 11, 16, 22, 18, 14, 40].map(w => ({ wch: w })); w2["!cols"] = [12, 10, 13, 52, 13, 14, 13, 20, 12, 12, 20, 26, 42, 16, 18].map(w => ({ wch: w })); w3["!cols"] = [14, 14, 12, 12, 12, 12, 12, 12, 12].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, w1, "OBRAS"); XLSX.utils.book_append_sheet(wb, w2, "REGISTRO"); XLSX.utils.book_append_sheet(wb, w3, "MES A MES " + UI.ano);
  XLSX.writeFile(wb, `Checklist_ECTAS_consolidado_${hoje()}.xlsx`, { cellDates: true }); }


/* =====================================================================
   VERSÃO DE TESTE: login do Painel do Diário, obras e técnicos do Diário,
   blocos do cliente e listas de materiais lidas do PDF da engenharia.
   ===================================================================== */
const mobPrev = o => o.previsaoMob || (o.agenda && o.agenda.ini) || "";
const BLOCOS = [["Bases civis", ["CIV-01", "CIV-02", "CIV-03", "CIV-04", "CIV-05", "CIV-06"]], ["Casa de operação", ["CIV-07"]],
  ["Acesso e área de armazenamento", ["CIV-14", "CIV-15"]], ["Disponibilidade de energia elétrica", ["ELE-01"]], ["Materiais das listas comprados", ["MAT-01", "MAT-02", "MAT-03"]],
  ["Posicionamento dos tanques", ["MON-01"]], ["Integração de segurança", ["SEG-01"]]];
function blocosCliente() {
  const cli = itensCliente(), usados = new Set(), out = [];
  for (const [nome, cods] of BLOCOS) { const its = cli.filter(i => cods.includes(i.codigo)); its.forEach(i => usados.add(i.codigo)); if (its.length) out.push({ nome, its }); }
  for (const it of cli) if (!usados.has(it.codigo)) out.push({ nome: it.item, its: [it] });
  return out; }
function estadoBloco(o, b) {
  const st = b.its.map(i => reg(o, i.codigo).status || "");
  if (st.some(s => s === "Pendente" || s === "Em andamento")) return { k: "pend", t: "! Pendente", c: "p-bad" };
  if (st.every(s => s === "Não aplicável")) return { k: "na", t: "Não se aplica", c: "p-na" };
  if (st.every(s => s === "Concluído" || s === "Não aplicável")) return { k: "ok", t: "✓ Confirmado", c: "p-ok" };
  if (st.some(Boolean)) return { k: "parc", t: "Em parte", c: "p-warn" };
  return { k: "", t: "Aguardando", c: "p-warn" }; }
async function salvarVarias(o, lista) {   // lista: [[cod, patch]]
  const quem = (D.eu && D.eu.nome) || NOME || "Supervisor", mud = [];
  for (const [cod, patch] of lista) { const dados = { ...reg(o, cod), ...patch, em: new Date().toISOString(), por: quem };
    for (const k of Object.keys(dados)) if (dados[k] === undefined) delete dados[k];
    o.checklist = { ...(o.checklist || {}), [cod]: dados }; mud.push({ obra: o.id, cod, dados }); }
  D.obras[o.id] = o; gravar("supt-dados", D); renderDepois();
  enfileirar(mud); }
// prazo do cliente comparado com a mobilização prevista
function avisoPrazoMob(o, prev) {
  const mob = mobPrev(o), est = (t, c) => h("span", { class: "meta", style: `color:var(--${c});font-weight:800;font-size:11.5px;line-height:1.3`, text: t });
  if (!prev) return est("Informe o prazo do cliente", "bad");
  if (prev < hoje()) return est("⚠ Prazo vencido em " + fmt(prev), "bad");
  if (!mob) return est("Sem data de mobilização para comparar", "muted");
  if (prev > mob) return est(`⚠ Depois da mobilização (${fmt(mob).slice(0, 5)}): reagendar?`, "bad");
  const d = Math.round((new Date(mob + "T12:00") - new Date(prev + "T12:00")) / 864e5);
  return est(d ? `✓ ${d} dia(s) antes da mobilização (${fmt(mob).slice(0, 5)})` : `No dia da mobilização (${fmt(mob).slice(0, 5)})`, d ? "ok" : "warn"); }
// cobrança do cliente: WhatsApp com a mensagem pronta e registro de quando e por quem foi cobrado
function linhaCobranca(o, b, g0, fone) {
  const cob = Array.isArray(g0.cob) ? g0.cob : [], falta = String(g0.obs || "").trim(), ult = cob[cob.length - 1];
  const eu = (D.eu && D.eu.nome) || NOME || "Supervisor", contato = String(o.contato || "").split(/[(\-–]/)[0].trim();
  const msg = `Olá${contato ? ", " + contato : ""}! Sobre a obra ${o.id}${o.nome ? " · " + o.nome : ""}: ainda falta ${b.nome}${falta ? ": " + falta : ""}.` +
    (g0.prev ? ` O prazo combinado é ${fmt(g0.prev).slice(0, 5)}.` : "") + ` Pode me confirmar? Obrigado, ${eu.split(" ")[0]} – ECTAS`;
  const registrar = () => salvarVarias(o, b.its.map(i => [i.codigo, { cob: [...(Array.isArray(reg(o, i.codigo).cob) ? reg(o, i.codigo).cob : []), { em: new Date().toISOString(), por: eu }] }]));
  const bt = fone ? h("a", { class: "btn wa", style: "padding:6px 12px;font-size:12.5px;text-decoration:none" + (falta ? "" : ";opacity:.5;pointer-events:none"), href: "https://wa.me/" + fone + "?text=" + encodeURIComponent(msg), target: "_blank", rel: "noopener", onclick: registrar }, "📲 Cobrar cliente")
    : h("button", { class: "btn sec", style: "padding:6px 12px;font-size:12.5px", disabled: !falta || null, onclick: async () => { try { await navigator.clipboard.writeText(msg); } catch (e) { } registrar(); toast("Obra sem telefone: a mensagem foi copiada para colar onde quiser."); } }, "📋 Copiar cobrança");
  return h("div", { class: "row", style: "gap:10px;margin-top:6px;flex-wrap:wrap" }, bt,
    h("span", { class: "meta", text: !falta ? "Descreva o que falta para cobrar" : cob.length ? `cobrado ${cob.length}× · última em ${dataHora(ult.em)} por ${ult.por || ""}` : "ainda não cobrado" })); }
// o que ainda trava o envio da autorização ao campo, item a item
function faltasLiberacao(o) {
  const out = [], mob = mobPrev(o), vistos = new Set();
  for (const it of itensPlanejamento()) { const g = reg(o, it.codigo); if (PLAN_OK.includes(g.status)) continue;
    out.push({ t: `${it.item} (${it.codigo}): ` + (g.status === "Pendente" ? "ECTAS" + (g.prev ? " · prazo " + fmt(g.prev).slice(0, 5) : " · sem prazo") + (g.obs ? " · " + g.obs : "") : "sem resposta"), ruim: g.status === "Pendente" && g.prev && mob && g.prev > mob }); }
  for (const b of blocosCliente()) { const its = b.its.filter(ehMob); if (!its.length) continue;
    const pend = its.filter(i => !PLAN_OK.includes(reg(o, i.codigo).status)); if (!pend.length) continue;
    const g = reg(o, pend[0].codigo), nao = pend.some(i => ["Pendente", "Em andamento"].includes(reg(o, i.codigo).status)); pend.forEach(i => vistos.add(i.codigo));
    out.push({ t: `${b.nome} (${pend.map(i => i.codigo).join(", ")}): ` + (nao ? "cliente" + (g.prev ? " · prazo " + fmt(g.prev).slice(0, 5) : " · sem prazo") + (String(g.obs || "").trim() ? " · " + g.obs.trim() : " · falta descrever o que falta") : "sem resposta"),
      ruim: nao && g.prev && mob && g.prev > mob }); }
  return out; }
function secaoBlocos(o, soPend) {
  const bls = blocosCliente().filter(b => !soPend || estadoBloco(o, b).k === "pend"); if (!bls.length) return [];
  const ok = bls.filter(b => ["ok", "na"].includes(estadoBloco(o, b).k)).length;
  const pendentes = bls.filter(b => !["ok", "na"].includes(estadoBloco(o, b).k));
  const fone = String(o.telefone || "").replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1");
  const txtWa = `Olá! Aqui é da ECTAS, sobre a instalação da obra ${o.id} ${o.nome || ""}. Para confirmarmos a mobilização da equipe, pode nos mandar fotos ou a confirmação destes itens?\n` + pendentes.map(b => "• " + b.nome).join("\n");
  const linhas = bls.map(b => { const e = estadoBloco(o, b), g0 = reg(o, b.its[0].codigo), chave = o.id + "|bl|" + b.nome, aberto = UI.blAberto === chave;
    const aplicar = st => salvarVarias(o, b.its.map(i => [i.codigo, e.k === (st === "Concluído" ? "ok" : st === "Não aplicável" ? "na" : "pend") ? { status: "" }
      : { status: st, concl: st === "Concluído" ? (reg(o, i.codigo).concl || hoje()) : "", ...(st === "Pendente" && !reg(o, i.codigo).parte ? { parte: semAc(i.categoria) === "materiais" ? "ECTAS" : "Cliente" } : {}) }]));
    const bt = (st, txt, cor, k) => h("button", { class: "ck-b", style: e.k === k ? `background:var(--${cor});border-color:var(--${cor});color:#fff` : "", onclick: () => aplicar(st) }, txt);
    return h("div", { class: "pl-linha", style: "grid-template-columns:1fr 150px 186px" },
      h("div", { class: "ck-txt" }, h("span", { class: "ck-item" }, h("b", { text: b.nome }), h("span", { class: "meta", text: " · " + b.its.map(i => i.codigo).join(", ") })),
        h("div", { class: "row", style: "gap:8px" }, h("span", { class: "pill " + e.c, text: e.t }),
          h("input", { class: "busca", style: "padding:6px 10px;font-size:13px;flex:1;min-width:180px" + (e.k === "pend" && !String(g0.obs || "").trim() ? ";border-color:var(--bad);box-shadow:0 0 0 1px var(--bad)" : e.k === "pend" ? ";border-color:var(--bad)" : ""),
            placeholder: e.k === "pend" ? "O que falta? (obrigatório no Não)" : "Como foi confirmado (ligação, visita, fotos)", value: g0.obs || "",
            onchange: ev => salvarVarias(o, b.its.map(i => [i.codigo, { obs: ev.target.value }])) }),
          b.its.length > 1 ? h("button", { class: "more", onclick: () => { UI.blAberto = aberto ? null : chave; render(); } }, aberto ? "Fechar itens" : "Ver itens") : null),
        aberto ? h("div", { class: "meta", style: "display:flex;flex-direction:column;gap:2px;margin-top:4px" }, b.its.map(i => h("span", { text: `${i.codigo} ${i.item} · ${ROTULO[reg(o, i.codigo).status || ""] || ""}` }))) : null,
        e.k === "pend" ? linhaCobranca(o, b, g0, fone) : null,
        g0.campo && g0.campo.s ? h("div", { class: "notice " + (g0.campo.s === "sim" ? "ok" : "erro"), style: "margin-top:6px;padding:6px 10px", text: (g0.campo.s === "sim" ? "✓ Técnico na chegada: cliente cumpriu" : "✗ Técnico na chegada: cliente ainda não cumpriu") + (g0.campo.obs ? " · " + g0.campo.obs : "") + " · " + (g0.campo.por || "") + ", " + dataHora(g0.campo.em) })
          : soPend && e.k === "pend" ? h("span", { class: "meta", style: "margin-top:4px", text: "Aguardando o técnico conferir na chegada" }) : null),
      h("label", { class: "pl-data" }, h("span", { text: e.k === "pend" ? "Prazo do cliente" : "Confirmado em" }),
        h("input", { type: "date", value: (e.k === "pend" ? g0.prev : g0.concl) || "", onchange: ev => salvarVarias(o, b.its.map(i => [i.codigo, e.k === "pend" ? { prev: ev.target.value } : { concl: ev.target.value }])) }),
        e.k === "pend" ? avisoPrazoMob(o, g0.prev) : null),
      h("div", { class: "pl-bts" }, bt("Concluído", "Sim", "ok", "ok"), bt("Pendente", "Não", "bad", "pend"), bt("Não aplicável", "N/A", "na", "na"))); });
  return [h("div", { class: "pl-sec" }, h("b", { text: soPend ? "Pendências do cliente" : "Confirmação com o cliente" }), h("span", { class: "meta", text: soPend ? "enviada ao campo com pendência · resolva todas para o checklist completo" : `${bls.length} blocos · por ligação, visita ou fotos` }), h("span", { class: "grow" }),
      fone && pendentes.length ? h("a", { class: "btn wa", style: "padding:7px 10px;font-size:12px", href: "https://wa.me/" + fone + "?text=" + encodeURIComponent(txtWa), target: "_blank", rel: "noopener" }, "Pedir fotos pelo WhatsApp") : null,
      h("span", { class: "pill " + (ok === bls.length ? "p-ok" : "p-warn"), text: `${ok}/${bls.length}` })), ...linhas]; }

/* ---------- listas de materiais ---------- */
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
const COR_ROT = { novo: ["Novo", "#00B050", "#fff"], alterado: ["Alterado", "#FFE600", "#4A3B00"], excluido: ["Excluído", "#FF3300", "#fff"], definir: ["A definir", "#F4B084", "#5A2E10"] };
const etqCor = c => c && COR_ROT[c] ? h("span", { style: `display:inline-block;font-size:10px;font-weight:800;border-radius:999px;padding:2px 7px;background:${COR_ROT[c][1]};color:${COR_ROT[c][2]}`, text: COR_ROT[c][0] }) : null;
const b64DeArquivo = buf => { let s = ""; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
async function lerPdfs(o, arquivos) {
  if (!window.LerListaPdf || !window.pdfjsLib) { toast("Leitor de PDF ainda carregando. Tente de novo."); return; }
  UI.rascunhos = UI.rascunhos || {}; const lista = UI.rascunhos[o.id] = UI.rascunhos[o.id] || [];
  for (const f of arquivos) {
    try { const buf = await f.arrayBuffer(); const r = await LerListaPdf(new Uint8Array(buf.slice(0)), f.name);
      if (!r.itens.length) { toast(`Não encontrei a tabela de itens em ${f.name}. É o modelo padrão LME/LMH?`); continue; }
      const proj = String(r.info.projeto || "").replace(/^0+/, ""), id = String(o.id).replace(/^0+/, "");
      const foraN = new Set(r.itens.filter(i => i.cor === "excluido" || i.cor === "definir").map(i => i.n)); r.avisos = r.avisos.filter(x => !foraN.has(x.n));
      lista.push({ arquivo: f.name, b64: b64DeArquivo(buf), ...r, outraObra: proj && proj !== id ? r.info.projeto : "" });
      salvarRasc(); toast(`${f.name}: ${r.itens.length} itens lidos`);
    } catch (e) { toast("Não consegui ler " + f.name + "."); } }
  render(); }
function blocoMateriais(o) {
  const listas = o.listas || [], rasc = (UI.rascunhos || {})[o.id] || [];
  const inp = h("input", { type: "file", accept: "application/pdf,.pdf", multiple: true, hidden: true, id: "mat-pdf", onchange: e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) lerPdfs(o, f); } });
  const drop = h("label", { class: "drop", for: "mat-pdf" }, h("b", { text: "Anexar PDF da lista de materiais" }), h("br"), h("span", { class: "meta", text: "Modelo padrão da engenharia (LME, LMH). Pode anexar vários." }), inp);
  drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("on"); }); drop.addEventListener("dragleave", () => drop.classList.remove("on"));
  drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("on"); const f = [...e.dataTransfer.files].filter(x => /\.pdf$/i.test(x.name)); if (f.length) lerPdfs(o, f); });
  const icO = iconeMaterial(faltas().filter(f => f.o.id === o.id));
  const kids = [h("div", { class: "row" }, h("b", { text: "Listas de materiais" }), icO ? h("span", { class: "pill " + icO.c, style: "margin-left:8px", text: icO.t }) : null, h("span", { class: "grow" }), h("span", { class: "meta", text: listas.length ? `${listas.filter(l => l.conferidoEm).length} de ${listas.length} conferidas pelo campo` : "nenhuma lista ainda" })), drop];
  rasc.forEach((r, k) => kids.push(revisaoRascunho(o, r, k)));
  listas.forEach(l => kids.push(cartaoLista(o, l)));
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:10px" }, ...kids); }
function tabelaItens(itens, extra) {
  return h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Item", "Código", "Descrição", "Fabricante", "Qtde", "Un.", ""].map((t, i) => h("th", { class: i === 4 ? "n" : "", text: t })))),
    h("tbody", {}, itens.map(i => h("tr", { style: i.cor === "excluido" ? "opacity:.6;text-decoration:line-through" : "" }, h("td", { text: i.n }), h("td", { text: i.cod }), h("td", { text: i.desc }), h("td", { text: i.fab }),
      h("td", { class: "n" }, h("b", { text: i.qtd }), i.orig ? h("div", { class: "meta", text: "calc. " + i.orig }) : null), h("td", { text: i.un || "—" }), h("td", {}, etqCor(i.cor), extra ? extra(i) : null)))))); }
function revisaoRascunho(o, r, k) {
  const fora = r.itens.filter(i => i.cor === "excluido" || i.cor === "definir").length;
  const msg = h("span", { class: "meta" });
  const enviar = async ev => { msg.textContent = "Enviando…";
    try { await api({ acao: "supSalvarLista", lista: { obra: o.id, arquivo: r.arquivo, titulo: r.titulo, tipo: r.tipo, revisao: r.info.revisao, itens: r.itens, pdfB64: r.b64, enviar: ev } });
      UI.rascunhos[o.id].splice(k, 1); salvarRasc(); toast(ev ? "Lista enviada ao técnico" : "Lista salva"); await carregarCentral(); } catch (e) { msg.textContent = e.message; } };
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;border:2px solid var(--azul)" },
    h("div", { class: "row" }, h("b", { text: (r.titulo || r.arquivo) + (r.info.revisao ? " · rev. " + r.info.revisao : "") }), h("span", { class: "meta", text: r.arquivo + ` · ${r.itens.length} itens lidos em ${r.paginas} página(s)` })),
    h("div", { class: "meta", text: [r.info.cliente && "Cliente: " + r.info.cliente, r.info.obra && "Obra: " + r.info.obra, r.info.projeto && "Código projeto: " + r.info.projeto, r.info.engenheiro && "Eng.: " + r.info.engenheiro].filter(Boolean).join(" · ") }),
    r.outraObra ? h("div", { class: "notice erro", text: `Atenção: o PDF é do código de projeto ${r.outraObra}, e esta obra é ${o.id}. Confira se anexou na obra certa.` }) : null,
    r.avisos.length ? h("div", { class: "notice warn", text: "Para revisar: " + r.avisos.map(a => `item ${a.n} ${a.msg}`).join("; ") + ". Corrija na tabela abaixo antes de enviar." }) : null,
    fora ? h("div", { class: "meta", text: `${fora} item(ns) excluído(s) ou a definir pela engenharia não vão para o técnico conferir.` }) : null,
    tabelaItens(r.itens, i => r.avisos.some(a => a.n === i.n) ? h("span", { class: "row", style: "gap:4px" },
      h("input", { class: "busca", style: "width:64px;padding:4px 6px;font-size:12px", value: i.qtd, title: "Quantidade", onchange: e => { i.qtd = e.target.value.trim(); r.avisos = r.avisos.filter(a => !(a.n === i.n && /quantidade/.test(a.msg))); salvarRasc(); } }),
      h("input", { class: "busca", style: "width:54px;padding:4px 6px;font-size:12px", value: i.un, placeholder: "un", title: "Unidade", onchange: e => { i.un = e.target.value.trim(); r.avisos = r.avisos.filter(a => !(a.n === i.n && /unidade/.test(a.msg))); salvarRasc(); render(); } })) : null),
    h("div", { class: "row" }, h("button", { class: "btn", onclick: () => enviar(true) }, `Enviar ao campo · ${r.itens.length - fora} itens`), h("button", { class: "btn sec", onclick: () => enviar(false) }, "Salvar sem enviar"),
      h("button", { class: "more", onclick: () => { UI.rascunhos[o.id].splice(k, 1); salvarRasc(); render(); } }, "Descartar"), msg)); }
function cartaoLista(o, l) {
  const vale = (l.itens || []).filter(i => i.cor !== "excluido" && i.cor !== "definir"), conf = l.conferencia || {}, an = l.analise || {};
  const okN = i => (conf[i.n] || {}).s === "ok";
  const div = l.conferidoEm ? vale.filter(i => !okN(i)) : [], feitos = vale.filter(okN).length, env = l.envios || [];
  const icL = iconeMaterial(faltas().filter(f => f.l.uid === l.uid));
  const st = l.conferidoEm ? (div.length ? (icL ? { t: icL.t + ` · ${feitos}/${vale.length} chegaram`, c: icL.c } : { t: `${div.length} faltando · ${feitos}/${vale.length} chegaram`, c: "p-bad" }) : { t: "Material completo", c: "p-ok" })
    : l.enviadaEm ? { t: `No campo · ${feitos}/${vale.length}`, c: "p-mob" } : { t: "Não enviada", c: "p-warn" };
  const chave = "lista|" + l.uid, aberto = UI.listaAberta === chave;
  const decidir = async (n, d, extra) => { try { await api({ acao: "supDecidirMaterial", uid: l.uid, n, decisao: d, ...(extra || {}) }); await carregarCentral(); } catch (e) { toast(e.message); } };
  const kids = [h("div", { class: "row" }, h("b", { text: (l.titulo || l.arquivo) + (l.revisao ? " · rev. " + l.revisao : "") }), h("span", { class: "pill " + st.c, text: st.t }), h("span", { class: "grow" }),
    h("button", { class: "more", onclick: () => { UI.listaAberta = aberto ? null : chave; render(); } }, aberto ? "Fechar" : "Ver itens"))];
  kids.push(...infoRevisao(l));
  if (UI.revisao && UI.revisao[l.uid]) kids.push(blocoComparacao(o, l, UI.revisao[l.uid]));
  if (!(l.itens || []).length) kids.push(h("div", { class: "notice erro", text: "Esta lista ficou sem itens por um erro da versão de teste (já corrigido). Exclua a lista e anexe o PDF de novo." }));
  kids.push(h("div", { class: "meta", text: [l.arquivo, `${vale.length} itens para conferir`, l.enviadaEm ? "enviada em " + dataHora(l.enviadaEm) + (l.por ? " por " + l.por : "") : "", l.conferidoEm ? "conferida em " + dataHora(l.conferidoEm) + " por " + (l.conferidoPor || "técnico") : ""].filter(Boolean).join(" · ") }));
  if (env.length) kids.push(h("div", { class: "notice " + (div.length ? "" : "ok"), text: "Envios do técnico: " + env.slice(-4).reverse().map(e => `${dataHora(e.em)} · ${e.por || ""} · ${e.falta} faltando` + (e.zero !== undefined ? ` (${e.zero} não veio, ${e.sem} sem conferir)` : "") + (e.obs ? ` (“${e.obs}”)` : "")).join("  |  ") }));
  if (div.length > 1) kids.push(h("div", { class: "row" }, h("button", { class: "btn", style: "padding:7px 12px;font-size:13px", onclick: async () => { for (const i of div) if ((an[i.n] || {}).d !== "reposicao") { try { await api({ acao: "supDecidirMaterial", uid: l.uid, n: i.n, decisao: "reposicao", prev: "" }); } catch (e) { toast(e.message); break; } } await carregarCentral(); } }, `Pedir reposição de todos (${div.length})`)));
  for (const i of div) { const c = conf[i.n] || {}, d = an[i.n] || {};
    const prev = parseFloat(String(i.qtd).replace(",", ".")) || 0, rec = c.s === "parcial" ? (parseFloat(String(c.rec).replace(",", ".")) || 0) : 0;
    kids.push(h("div", { class: "rev-linha" },
      h("div", {}, h("b", { text: i.n + ". " }), i.desc, h("div", { class: "meta", style: "color:var(--bad)", text: `faltam ${+(prev - rec).toFixed(2)} ${i.un || ""} · previsto ${i.qtd}` + (c.s === "parcial" ? ` · chegaram ${rec}` : c.s === "zero" ? " · não veio" : " · técnico ainda não conferiu") + (c.obs ? " · " + c.obs : "") })),
      h("div", { class: "rev-ctl" }, h("div", { class: "rev-bts" },
        h("button", { class: "ck-b rev-b", style: d.d === "reposicao" ? "background:var(--marinho);color:#fff;border-color:var(--marinho)" : "", onclick: () => decidir(i.n, d.d === "reposicao" ? "" : "reposicao", { prev: d.prev || "" }) }, "Pedir reposição"),
        h("button", { class: "ck-b rev-b", style: d.d === "aceito" ? "background:var(--ok);color:#fff;border-color:var(--ok)" : "", onclick: () => decidir(i.n, d.d === "aceito" ? "" : "aceito") }, "Aceitar")),
        d.d === "reposicao" ? h("label", { class: "pl-data" }, h("span", { text: "Prazo da reposição" }), h("input", { type: "date", value: d.prev || "", onchange: e => decidir(i.n, "reposicao", { prev: e.target.value, obs: d.obs || "" }) })) : null))); }
  if (aberto) kids.push(tabelaItens(l.itens || [], i => { const c = conf[i.n] || {}; return c.s ? h("span", { class: "pill " + (c.s === "ok" ? "p-ok" : "p-warn"), style: "margin-left:4px", text: c.s === "ok" ? "✓" : c.s === "zero" ? "✕ não veio" : "½ " + (c.rec || "") }) : null; }));
  const inpRev = h("input", { type: "file", accept: "application/pdf,.pdf", hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ""; if (f) lerRevisao(o, l, f); } });
  kids.push(h("div", { class: "row" },
    h("label", { class: "btn sec", style: "padding:7px 12px;font-size:13px;cursor:pointer" }, "Anexar nova revisão", inpRev),
    Object.keys(l.travados || {}).length && !o.enviadoCampo ? h("button", { class: "more", title: "Use se o técnico marcou errado: os itens já enviados voltam a ficar livres no celular", onclick: async e => {
        if (!confirm("Destravar a conferência desta lista? O técnico volta a poder alterar os itens já enviados.")) return; e.target.disabled = true;
        try { await api({ acao: "supDestravarLista", uid: l.uid }); toast("Conferência destravada para o técnico"); await carregarCentral(); } catch (err) { toast(err.message); e.target.disabled = false; } } }, "Destravar conferência para o técnico") : null,
    !l.enviadaEm ? h("button", { class: "btn", style: "padding:7px 12px;font-size:13px", onclick: async () => { try { await api({ acao: "supSalvarLista", lista: { uid: l.uid, obra: o.id, arquivo: l.arquivo, titulo: l.titulo, tipo: l.tipo, revisao: l.revisao, itens: l.itens, enviar: true } }); toast("Lista enviada ao técnico"); await carregarCentral(); } catch (e) { toast(e.message); } } }, "Enviar ao campo") : null,
    (!l.conferidoEm || !(l.itens || []).length) ? (() => { const bt = h("button", { class: "more", style: "color:var(--bad)" }, "Excluir lista");
      bt.onclick = async () => { if (!bt.classList.contains("arm")) { bt.classList.add("arm"); bt.textContent = "Toque de novo para excluir"; setTimeout(() => { if (bt.isConnected) { bt.classList.remove("arm"); bt.textContent = "Excluir lista"; } }, 4000); return; }
        try { await api({ acao: "supExcluirLista", uid: l.uid }); toast("Lista excluída"); await carregarCentral(); } catch (e) { toast(e.message); } }; return bt; })() : null));
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:8px;background:var(--surface2)" }, ...kids); }
/* ---------- nova revisão de uma lista (a engenharia muda a lista depois de enviada ao campo) ---------- */
async function lerRevisao(o, l, f) {
  if (!window.LerListaPdf || !window.pdfjsLib) { toast("Leitor de PDF ainda carregando. Tente de novo."); return; }
  try { const buf = await f.arrayBuffer(); const r = await LerListaPdf(new Uint8Array(buf.slice(0)), f.name);
    if (!r.itens.length) { toast(`Não encontrei a tabela de itens em ${f.name}.`); return; }
    UI.revisao = UI.revisao || {}; UI.revisao[l.uid] = { arquivo: f.name, b64: b64DeArquivo(buf), r, cmp: compararRevisao(l, r) }; UI.listaAberta = null; render();
  } catch (e) { toast("Não consegui ler " + f.name + "."); } }
// compara a revisão nova com a atual pelo código do item (a numeração pode mudar) e leva a conferência do técnico para a numeração nova
function compararRevisao(l, r) {
  const semAc = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  const chave = i => i.cod ? "c:" + String(i.cod).trim() : "d:" + semAc(i.desc);
  const conf = l.conferencia || {}, an = l.analise || {}, sob0 = l.sobras || {};
  const velhos = (l.itens || []).filter(i => !/^R/.test(i.n)), retAnt = (l.itens || []).filter(i => /^R/.test(i.n));
  const mapa = {}; velhos.forEach(i => (mapa[chave(i)] = mapa[chave(i)] || []).push(i));
  const usados = new Set(), itens = r.itens.map(i => ({ ...i })), conf2 = {}, an2 = {}, sobras = {}, mud = {}, pend = [], lin = [];
  const recDe = (c, q) => !c || !c.s ? null : c.s === "ok" ? q : c.s === "parcial" ? numQ(c.rec) : 0;
  for (const ni of itens) {
    const fora = ni.cor === "excluido" || ni.cor === "definir", vi = (mapa[chave(ni)] || []).find(x => !usados.has(x));
    if (!vi) { if (!fora) { mud[ni.n] = { t: "novo", para: ni.qtd }; pend.push(ni.n); lin.push({ t: "novo", ni }); } continue; }
    usados.add(vi);
    const c = conf[vi.n], d = an[vi.n], q1 = numQ(vi.qtd), q2 = numQ(ni.qtd), rec = recDe(c, q1);
    if (sob0[vi.n]) sobras[ni.n] = sob0[vi.n];
    if (fora) { if (rec) sobras[ni.n] = { q: rec, un: ni.un, desc: ni.desc, motivo: "retirado" }; mud[ni.n] = { t: "retirado", de: vi.qtd }; lin.push({ t: "retirado", ni, vi, rec }); continue; }
    if (q1 === q2) { if (c) conf2[ni.n] = c; if (d) an2[ni.n] = d; continue; }
    mud[ni.n] = { t: "alterado", de: vi.qtd, para: ni.qtd }; const L = { t: "alterado", ni, vi, rec };
    if (rec === null) { pend.push(ni.n); if (d) an2[ni.n] = d; L.acao = "Continua a conferir"; }
    else if (rec >= q2) { conf2[ni.n] = { s: "ok", rec: "" }; if (rec > q2) { sobras[ni.n] = { q: +(rec - q2).toFixed(2), un: ni.un, desc: ni.desc, motivo: "diminuiu" }; L.acao = `Continua ok · sobra ${fmtN(rec - q2)} (guardar)`; } else L.acao = "Continua ok"; }
    else { conf2[ni.n] = rec > 0 ? { s: "parcial", rec: String(rec), rev: true } : { s: "zero", rec: "0", rev: true }; if (d) an2[ni.n] = d; pend.push(ni.n); L.acao = `Volta para a conferir: faltam ${fmtN(q2 - rec)}`; }
    lin.push(L); }
  // itens da revisão anterior que saíram da lista
  for (const vi of velhos) { if (usados.has(vi)) continue; const c = conf[vi.n], rec = recDe(c, numQ(vi.qtd)), k = "R" + vi.n;
    itens.push({ ...vi, n: k, cor: "excluido" }); mud[k] = { t: "retirado", de: vi.qtd }; if (c) conf2[k] = c;
    if (rec) sobras[k] = { q: rec, un: vi.un, desc: vi.desc, motivo: "retirado" }; lin.push({ t: "retirado", ni: { ...vi, n: k }, vi, rec }); }
  for (const ri of retAnt) if (sob0[ri.n] && !itens.some(x => x.n === ri.n)) { itens.push(ri); sobras[ri.n] = sob0[ri.n]; if (conf[ri.n]) conf2[ri.n] = conf[ri.n]; }
  const iguais = itens.filter(i => !mud[i.n] && !/^R/.test(i.n) && i.cor !== "excluido" && i.cor !== "definir").length;
  return { itens, conferencia: conf2, analise: an2, sobras, mudancas: { itens: mud }, revPend: pend, lin, iguais,
    n: { novo: lin.filter(x => x.t === "novo").length, alterado: lin.filter(x => x.t === "alterado").length, retirado: lin.filter(x => x.t === "retirado").length } }; }
function blocoComparacao(o, l, R) {
  const r = R.r, c = R.cmp, revN = r.info.revisao || "?", msg = h("span", { class: "meta" });
  const fechar = () => { delete UI.revisao[l.uid]; render(); };
  const enviar = async bt => { bt.disabled = true; msg.textContent = "Enviando…";
    try { await api({ acao: "supRevisarLista", uid: l.uid, lista: { arquivo: R.arquivo, titulo: r.titulo, tipo: r.tipo, revisao: revN, itens: c.itens, pdfB64: R.b64 },
        conferencia: c.conferencia, analise: c.analise, sobras: c.sobras, mudancas: c.mudancas, revPend: c.revPend });
      delete UI.revisao[l.uid]; toast(l.enviadaEm ? `Revisão ${revN} enviada ao técnico` : `Lista substituída pela revisão ${revN}`); await carregarCentral(); }
    catch (e) { msg.textContent = e.message; bt.disabled = false; } };
  const cab = h("div", { class: "row", style: "flex-wrap:wrap;gap:8px" }, h("b", { style: "font-size:15px", text: r.titulo || l.titulo || "Lista" }),
    h("span", { class: "pill p-na", text: "rev. " + (l.revisao || "?") }), h("b", { style: "color:var(--muted)", text: "→" }), h("span", { class: "pill p-mob", text: "rev. " + revN + " · nova" }),
    h("span", { class: "grow" }), h("span", { class: "meta", text: `${R.arquivo} · ${r.itens.length} itens lidos em ${r.paginas} página(s)` }));
  if (!l.enviadaEm) return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:10px;border:2px solid var(--azul)" }, cab,
    h("div", { class: "notice", text: "Esta lista ainda não foi enviada ao técnico: a revisão nova só substitui a atual." }),
    h("div", { class: "row" }, (() => { const b = h("button", { class: "btn", onclick: () => enviar(b) }, `Substituir pela revisão ${revN}`); return b; })(), h("button", { class: "btn sec", onclick: fechar }, "Cancelar"), msg));
  const etq = t => t === "novo" ? h("span", { class: "etq etq-novo", text: "Novo" }) : t === "alterado" ? h("span", { class: "etq etq-alt", text: "Alterado" }) : h("span", { class: "etq", style: "background:var(--bad);color:#fff", text: "Retirado" });
  const conf0 = l.conferencia || {}, txtConf = (vi, rec) => { const cc = vi ? conf0[vi.n] : null; if (!cc || !cc.s) return h("span", { class: "meta", text: vi ? "não conferido" : "—" });
    return h("span", { class: "pill " + (cc.s === "ok" ? "p-ok" : "p-warn"), text: cc.s === "ok" ? "✓ chegaram " + fmtN(rec) : cc.s === "zero" ? "✕ não veio" : "½ chegaram " + fmtN(rec) }); };
  const linhas = c.lin.map(x => h("tr", { style: x.t === "retirado" ? "opacity:.85" : "" },
    h("td", {}, etq(x.t), " ", x.t === "retirado" && x.vi ? x.vi.n : x.ni.n),
    h("td", {}, x.t === "retirado" ? h("s", { text: x.ni.desc }) : x.ni.desc, h("div", { class: "meta", text: [x.ni.cod && "Cód. " + x.ni.cod, x.ni.fab].filter(Boolean).join(" · ") })),
    h("td", { class: "n", text: x.vi ? x.vi.qtd : "—" }), h("td", { class: "n" }, x.t === "retirado" ? "—" : h("b", { text: x.ni.qtd }), x.t === "retirado" ? null : " " + (x.ni.un || "")),
    h("td", {}, txtConf(x.vi, x.rec)),
    h("td", { text: x.t === "novo" ? "Entra como a conferir" : x.t === "retirado" ? (x.rec ? `Sai da conferência · sobra ${fmtN(x.rec)} (guardar)` : "Sai da conferência") : x.acao })));
  const concluida = !!o.enviadoCampo, nPend = c.revPend.length;
  const bt = h("button", { class: "btn wa" }, `Enviar revisão ${revN} ao campo`); bt.onclick = () => enviar(bt);
  return h("div", { class: "card", style: "display:flex;flex-direction:column;gap:12px;border:2px solid var(--azul)" }, cab,
    h("div", { class: "notice", text: `Comparação com a revisão ${l.revisao || "atual"}` + (l.conferidoEm ? `, que o técnico conferiu em ${dataHora(l.conferidoEm)}` : "") + ". Confira o que muda antes de enviar." }),
    h("div", { class: "row", style: "flex-wrap:wrap;gap:8px" },
      h("span", { class: "pill", style: "background:#00B050;color:#fff;font-size:13px;padding:6px 12px", text: `${c.n.novo} novo(s)` }),
      h("span", { class: "pill", style: "background:#FFE600;color:#4A3B00;font-size:13px;padding:6px 12px", text: `${c.n.alterado} com quantidade alterada` }),
      h("span", { class: "pill p-bad", style: "font-size:13px;padding:6px 12px", text: `${c.n.retirado} retirado(s)` }),
      h("span", { class: "pill p-na", style: "font-size:13px;padding:6px 12px", text: `${c.iguais} iguais (mantêm a conferência)` })),
    c.lin.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Item", "Descrição", "R" + (l.revisao || "ant."), "R" + revN, "Conferência do técnico", "O que acontece"].map((t, i) => h("th", { class: i === 2 || i === 3 ? "n" : "", text: t })))), h("tbody", {}, linhas)))
      : h("p", { class: "meta", text: "Nenhuma mudança de item ou quantidade entre as revisões." }),
    concluida && nPend ? h("div", { class: "notice warn", text: `O técnico já concluiu a verificação desta obra. Ao enviar a revisão ${revN}, só a conferência desta lista reabre, e apenas para ${nPend} item(ns): ${c.revPend.join(", ")}. O resto continua travado.` }) : null,
    h("div", { class: "row", style: "flex-wrap:wrap" }, bt, h("button", { class: "btn sec", onclick: fechar }, "Cancelar"),
      h("span", { class: "meta", text: `A revisão ${l.revisao || "anterior"} fica guardada no Drive da obra e aparece no histórico da lista.` }), msg)); }
// mudanças da última revisão, itens que o técnico ainda precisa conferir, sobras e histórico
function infoRevisao(l) {
  const out = [], m = l.mudancas || {}, mi = m.itens || {}, pend = l.revPend || [], so = l.sobras || {}, hist = l.revisoes || [];
  if (m.rev) { const n = t => Object.values(mi).filter(x => x.t === t).length;
    out.push(h("div", { class: "notice " + (pend.length ? "warn" : ""), text: `Revisão ${m.rev} (antes ${m.de || "?"}) enviada em ${dataHora(m.em)} por ${m.por || ""}: ${n("novo")} novo(s), ${n("alterado")} alterado(s), ${n("retirado")} retirado(s). ` +
      (pend.length ? `${pend.length} item(ns) aguardando o técnico conferir: ${pend.join(", ")}.` : l.revConferidaEm ? `Conferida pelo técnico em ${dataHora(l.revConferidaEm)}.` : "") })); }
  const ks = Object.keys(so);
  if (ks.length) { const salvarDest = async (k, d) => { try { await api({ acao: "supDestinoSobra", uid: l.uid, n: k, destino: d }); await carregarCentral(); } catch (e) { toast(e.message); } };
    out.push(h("b", { style: "font-size:13px", text: "Sobras: material que chegou a mais ou foi retirado na revisão" }),
      ...ks.map(k => { const x = so[k];
        return h("div", { class: "rev-linha" }, h("div", {}, h("b", { text: k.replace(/^R/, "") + ". " }), x.desc, h("div", { class: "meta", text: `sobra de ${fmtN(x.q)} ${x.un || ""} · ${x.motivo === "retirado" ? "item retirado na revisão" : "quantidade diminuiu na revisão"}` + (x.dest ? ` · guardada em ${dataHora(x.em)} (${x.por || ""})` : "") })),
          h("div", { class: "rev-bts" }, h("button", { class: "ck-b rev-b", style: x.dest ? "background:var(--ok);color:#fff;border-color:var(--ok)" : "", onclick: () => salvarDest(k, x.dest ? "" : "guardar") }, x.dest ? "✓ Guardada" : "Marcar como guardada"))); })); }
  if (hist.length) out.push(h("div", { class: "meta", text: "Revisões anteriores: " }, ...hist.slice().reverse().map((x, i) => h("span", {}, i ? " · " : "", x.pdf ? h("a", { href: "https://drive.google.com/file/d/" + x.pdf + "/view", target: "_blank", rel: "noopener", text: "rev. " + (x.rev || "?") }) : "rev. " + (x.rev || "?"), x.em ? " (" + dataHora(x.em).slice(0, 10) + ")" : ""))));
  return out; }
function pendenciasMateriais() { const out = [];
  for (const o of obras()) { if (encerrada(o)) continue;
    for (const l of (o.listas || [])) { if (!l.conferidoEm) continue; const conf = l.conferencia || {}, an = l.analise || {};
      for (const i of (l.itens || [])) { if (i.cor === "excluido" || i.cor === "definir" || (l.revPend || []).includes(i.n)) continue; const c = conf[i.n] || {}; if (c.s === "ok") continue; const d = an[i.n] || {}; if (d.d === "aceito" || d.d === "local") continue;
        const g = { status: "Pendente", parte: "ECTAS", prev: d.prev || "", obs: `Material faltando: previsto ${i.qtd} ${i.un || ""}` + (c.s === "parcial" ? `, chegaram ${c.rec}` : c.s === "zero" ? ", não veio" : ", sem conferir") + (d.d === "reposicao" ? " · reposição pedida" : d.d === "enviado" ? " · enviado à obra" : d.d === "realizada" ? " · reposição realizada" : " · aguardando decisão") + (c.obs ? " · " + c.obs : ""), fotos: [] };
        out.push({ o, it: { codigo: (l.tipo || "MAT") + "-" + i.n, item: i.desc, categoria: "Materiais · " + (l.titulo || l.arquivo) }, g, venc: !!(g.prev && g.prev < hoje()), mat: true }); } } }
  return out; }
/* ---------- técnicos: usuários do Diário de Obra ---------- */
function telaTecnicos() {
  const us = (D.usuarios || []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
  const linhas = us.map(u => { const n = Object.values(D.obras).filter(o => (o.tecnicoLogin || "") === u.login && !encerrada(o)).length;
    return h("tr", { style: u.ativo === false ? "opacity:.55" : "" }, h("td", {}, h("b", { text: u.nome })), h("td", {}, h("span", { class: "code", text: u.login })), h("td", { text: u.ativo === false ? "Desativado no Diário" : "Ativo" }), h("td", { class: "n", text: n })); });
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("p", { class: "meta", style: "margin:0", text: "Os técnicos são os usuários do Diário de Obra: entram no Checklist com o mesmo usuário e a mesma senha. Para cadastrar, desativar ou redefinir a senha, use o Painel do Diário." }),
    linhas.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Técnico", "Usuário", "Situação", "Obras ativas"].map((t, i) => h("th", { class: i === 3 ? "n" : "", text: t })))), h("tbody", {}, linhas)))
      : h("p", { class: "vazio", text: "Nenhum usuário recebido do Diário de Obra." })); }
function blocoResponsavel(v) {
  const us = (D.usuarios || []).filter(u => u.ativo !== false || u.login === v.tecnicoLogin).sort((a, b) => a.nome.localeCompare(b.nome));
  const atual = v.tecnicoLogin || ((us.find(u => u.nome === v.tecnico) || {}).login || "");
  return h("label", { class: "f full" }, "Responsável de campo (usuário do Diário de Obra)",
    h("select", { id: "o-tecnicoLogin", name: "tecnicoLogin", required: true }, h("option", { value: "" }, "Escolha o responsável"),
      us.map(u => h("option", { value: u.login, selected: u.login === atual || null }, u.nome + " (" + u.login + ")")))); }
function campoIdObra(o) {
  if (o) return h("label", { class: "f" }, "ID da obra", h("input", { id: "o-id", name: "id", value: o.id, readonly: true }));
  // preenchimento livre; só avisa se o ID bate com o cadastro da Agenda (ou do Diário) e se já existe no Checklist
  const aviso = h("div", { class: "id-aviso" });
  const conferir = v => { v = String(v || "").trim().toUpperCase(); if (!v) { aviso.replaceChildren(); aviso.className = "id-aviso"; return; }
    const ja = D.obras[v], ag = (D.obrasAgenda || []).find(z => String(z.id).toUpperCase() === v), di = (D.obrasDiario || []).find(z => String(z.id).toUpperCase() === v);
    if (ja) { aviso.className = "id-aviso bad"; aviso.replaceChildren(`Já existe no Checklist: ${ja.id} · ${ja.nome || ""}. `, h("button", { type: "button", class: "more", onclick: () => { UI.form = null; UI.obra = ja.id; render(); scrollTo(0, 0); } }, "Abrir essa obra")); return; }
    const x = ag ? { nome: ag.nome, cid: ag.cidade, de: "Agenda Técnica" } : di ? { nome: di.nome, cid: di.local, de: "Diário de Obra" } : null;
    if (x) { aviso.className = "id-aviso ok"; aviso.textContent = `✓ Mesmo ID do cadastro da ${x.de}: ${x.nome}` + (x.cid ? " · " + x.cid : "") + (ag && ag.ini ? ` · Agenda ${fmt(ag.ini)} a ${fmt(ag.fim)}` : "") + ". Confira se é a mesma obra."; return; }
    aviso.className = "id-aviso warn"; aviso.textContent = "⚠ Este ID não está no cadastro da Agenda nem do Diário. Confira o número antes de cadastrar."; };
  return h("label", { class: "f" }, "ID da obra", h("input", { id: "o-id", name: "id", required: true, placeholder: "Ex.: 2301", autocomplete: "off", oninput: e => conferir(e.target.value) }), aviso); }
/* ---------- acesso ---------- */
function telaAcesso() {
  const eu = D.eu || {}, gerente = !!eu.gerente, cfg = D.config || {};
  const geraSenha = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint32Array(10)); return Array.from(r, x => a[x % a.length]).join("").replace(/^(.{5})/, "$1-"); };
  const card = (...k) => h("div", { class: "card", style: "display:flex;flex-direction:column;gap:10px" }, ...k);
  const kids = [];
  // minha conta
  const m1 = h("span", { class: "meta" });
  kids.push(h("b", { text: "Minha conta" }), h("form", { class: "card form", onsubmit: async e => { e.preventDefault();
      const n1 = $("#a-nova").value, n2 = $("#a-nova2").value;
      if (n1.length < 8) { m1.textContent = "A nova senha precisa ter pelo menos 8 caracteres."; return; }
      if (n1 !== n2) { m1.textContent = "As duas senhas não são iguais."; return; }
      m1.textContent = "Salvando…";
      try { const j = await api({ acao: "supTrocarSenha", atual: $("#a-atual").value, nova: n1 }); TOKEN = j.token; ssSet("supt-token", TOKEN); m1.textContent = ""; toast("Senha trocada"); e.target.reset(); }
      catch (err) { m1.textContent = err.message; } } },
    h("div", { class: "full", style: "font-weight:700", text: `${eu.nome || NOME} · usuário ${eu.login || ""} · ${gerente ? "Gerente" : "Supervisor"}` }),
    h("label", { class: "f" }, "Senha atual", h("input", { id: "a-atual", type: "password", autocomplete: "current-password", required: true })),
    h("label", { class: "f" }, "Nova senha (mínimo 8)", h("input", { id: "a-nova", type: "password", autocomplete: "new-password", required: true, minlength: "8" })),
    h("label", { class: "f" }, "Repita a nova senha", h("input", { id: "a-nova2", type: "password", autocomplete: "new-password", required: true })),
    h("div", { class: "row full" }, h("button", { class: "btn", type: "submit" }, "Trocar minha senha"), m1)));
  if (!gerente) { kids.push(h("p", { class: "meta", text: "Contas de supervisores, e-mails e conexão com o Diário são cuidados pelo gerente." }));
    return h("div", { style: "display:flex;flex-direction:column;gap:12px;max-width:900px" }, ...kids); }
  // supervisores (só o gerente)
  const salvarSup = async (s, aviso) => { try { await api({ acao: "supSalvarSupervisor", supervisor: s }); toast(aviso); await carregarCentral(); return true; } catch (e) { toast(e.message); return false; } };
  const m2 = h("span", { class: "meta" }), senhaNova = geraSenha();
  const form = h("form", { class: "card form", onsubmit: async e => { e.preventDefault();
      const s = { novo: true, nome: $("#n-nome").value.trim(), login: $("#n-login").value.trim().toLowerCase(), email: $("#n-email").value.trim(), senha: $("#n-senha").value.trim(), admin: $("#n-ger").checked, ativo: true };
      m2.textContent = "Salvando…";
      try { await api({ acao: "supSalvarSupervisor", supervisor: s }); UI.senhaGerada = { nome: s.nome, login: s.login, senha: s.senha }; m2.textContent = ""; await carregarCentral(); }
      catch (err) { m2.textContent = err.message; } } },
    h("div", { class: "full", style: "font-weight:700", text: "Cadastrar supervisor" }),
    h("label", { class: "f" }, "Nome", h("input", { id: "n-nome", required: true })),
    h("label", { class: "f" }, "Usuário (sem espaço, ex.: joao.silva)", h("input", { id: "n-login", required: true, pattern: "[a-zA-Z0-9._-]{3,30}", autocapitalize: "none", autocomplete: "off" })),
    h("label", { class: "f" }, "E-mail (opcional, recebe avisos)", h("input", { id: "n-email", type: "email", autocomplete: "off" })),
    h("label", { class: "f" }, "Senha gerada (pode trocar, mínimo 8)", h("input", { id: "n-senha", required: true, minlength: "8", value: senhaNova, autocomplete: "off" })),
    h("label", { class: "f", style: "flex-direction:row;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:13.5px" }, h("input", { id: "n-ger", type: "checkbox" }), "Gerente (cria contas, e-mails e conexão com o Diário)"),
    h("div", { class: "row full" }, h("button", { class: "btn", type: "submit" }, "Cadastrar"), m2));
  const sups = (D.supervisores || []).slice().sort((a, b) => a.nome.localeCompare(b.nome));
  kids.push(h("b", { text: "Supervisores" }),
    h("p", { class: "meta", style: "margin:0", text: "Cada supervisor entra com o próprio usuário e senha. O nome dele fica registrado em quem autorizou, analisou e encerrou cada obra. Ao gerar uma senha nova ou desativar, a sessão aberta dele cai na hora. 5 senhas erradas seguidas bloqueiam o usuário por 15 minutos." }),
    UI.senhaGerada ? h("div", { class: "notice ok", style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap" },
      h("span", { class: "grow", text: `${UI.senhaGerada.nome}: usuário ${UI.senhaGerada.login} · senha ${UI.senhaGerada.senha}. Anote e envie a ele: a senha não aparece de novo.` }),
      h("button", { class: "btn sec", style: "padding:6px 12px;font-size:13px", onclick: () => { navigator.clipboard && navigator.clipboard.writeText(`Painel do Checklist ECTAS\n${APP_CAMPO}supervisor.html\nUsuário: ${UI.senhaGerada.login}\nSenha: ${UI.senhaGerada.senha}`); toast("Copiado"); } }, "Copiar"),
      h("button", { class: "more", onclick: () => { UI.senhaGerada = null; render(); } }, "Fechar")) : null,
    form,
    sups.length ? h("div", { class: "tbl" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Usuário", "E-mail", "Perfil", ""].map(t => h("th", { text: t })))),
      h("tbody", {}, sups.map(s => { const eu2 = s.login === eu.login;
        return h("tr", { style: s.ativo ? "" : "opacity:.55" }, h("td", {}, h("b", { text: s.nome })), h("td", { text: s.login }), h("td", { text: s.email }),
          h("td", { text: (s.admin ? "Gerente" : "Supervisor") + (s.ativo ? "" : " · desativado") }),
          h("td", {}, h("div", { class: "row", style: "gap:6px;flex-wrap:nowrap" },
            h("button", { class: "btn sec", style: "padding:6px 10px;font-size:12px", onclick: async () => { const nova = geraSenha();
              if (!confirm(`Gerar uma senha nova para ${s.nome}? A senha atual deixa de valer.`)) return;
              if (await salvarSup({ ...s, senha: nova }, "Senha nova gerada")) { UI.senhaGerada = { nome: s.nome, login: s.login, senha: nova }; render(); } } }, "Gerar senha nova"),
            eu2 ? null : h("button", { class: "btn sec", style: "padding:6px 10px;font-size:12px", onclick: () => salvarSup({ ...s, admin: !s.admin }, s.admin ? "Agora é supervisor" : "Agora é gerente") }, s.admin ? "Tirar gerente" : "Tornar gerente"),
            eu2 ? h("span", { class: "meta", text: "você" }) : h("button", { class: "btn sec", style: "padding:6px 10px;font-size:12px", onclick: () => salvarSup({ ...s, ativo: !s.ativo }, s.ativo ? "Supervisor desativado" : "Supervisor reativado") }, s.ativo ? "Desativar" : "Reativar")))); })))) : null);
  // e-mails
  const m3 = h("span", { class: "meta" });
  kids.push(h("b", { text: "E-mails" }), card(
    h("p", { class: "meta", style: "margin:0", text: "A central só manda e-mail para endereços cadastrados aqui ou nas contas dos supervisores. Avisos: verificação concluída, material faltando, resumo diário às 7h e o PDF do checklist completo. Compras: recebe o PDF de reposição de materiais." }),
    h("label", { class: "f" }, "E-mails para os avisos (separados por vírgula)", h("input", { id: "c-emails", value: cfg.avisoEmails || "" })),
    h("label", { class: "f" }, "E-mails de compras (separados por vírgula)", h("input", { id: "c-compras", value: cfg.comprasEmails || "" })),
    h("div", { class: "row" },
      h("button", { class: "btn", onclick: async () => { m3.textContent = "Salvando…"; try { await api({ acao: "supSalvarConfig", config: { avisoEmails: $("#c-emails").value, comprasEmails: $("#c-compras").value } }); m3.textContent = ""; toast("E-mails salvos"); await carregarCentral(); } catch (e) { m3.textContent = e.message; } } }, "Salvar"),
      h("button", { class: "btn sec", onclick: async () => { const para = ($("#c-emails").value.split(/[,;\s]+/).filter(Boolean)[0]) || ""; m3.textContent = "Enviando…";
        try { await api({ acao: "supTestarEmail", para }); m3.textContent = "E-mail de teste enviado para " + para + "."; } catch (e) { m3.textContent = e.message; } } }, "Enviar e-mail de teste"), m3)));
  // conexão com o Diário
  const dg = D.diario || {}, m4 = h("span", { class: "meta" });
  kids.push(h("b", { text: "Conexão com o Diário de Obra" }), card(
    h("p", { class: "meta", style: "margin:0", text: "A central usa a senha do Painel do Diário para ler as obras, os técnicos e a Agenda. Ela fica guardada só na central e nunca volta ao navegador. Quando a senha do Painel do Diário for trocada, atualize aqui." }),
    h("div", {}, h("span", { class: "pill " + (dg.ok ? "p-ok" : "p-bad"), text: dg.ok ? "Conectado" : dg.configurado ? "Falha: " + (dg.erro || "sem resposta do Diário") : "Não configurado" })),
    h("label", { class: "f" }, "Senha do Painel do Diário", h("input", { id: "c-diario", type: "password", autocomplete: "off" })),
    h("div", { class: "row" }, h("button", { class: "btn", onclick: async () => { m4.textContent = "Conferindo…"; try { await api({ acao: "supConexaoDiario", senhaDiario: $("#c-diario").value }); m4.textContent = ""; toast("Conexão atualizada"); await carregarCentral(); } catch (e) { m4.textContent = e.message; } } }, "Salvar conexão"), m4)));
  return h("div", { style: "display:flex;flex-direction:column;gap:12px;max-width:900px" }, ...kids); }

/* ---------- fila de gravação: cada resposta fica salva neste navegador na hora e vai para a central em segundo plano.
   Dá para sair da obra, trocar de obra ou fechar a página sem esperar: o que não chegou à central é reenviado. ---------- */
const gravarFila = () => gravar("supt-fila", FILA);
function enfileirar(muds) {
  for (const m of muds) { const i = FILA.findIndex(x => x.obra === m.obra && x.cod === m.cod); if (i >= 0) FILA[i] = m; else FILA.push(m); }
  gravarFila(); pintarFila(); clearTimeout(timerFila); timerFila = setTimeout(enviarFila, 700); }
async function enviarFila() {
  if (enviandoFila || !FILA.length || !TOKEN) { pintarFila(); return; }
  if (!navigator.onLine) { pintarFila(); return; }
  enviandoFila = true; pintarFila();
  const lote = FILA.slice(0, 60);
  try { await api({ acao: "supSalvarRespostas", mudancas: lote });
    FILA = FILA.filter(m => !lote.some(l => l.obra === m.obra && l.cod === m.cod && l.dados.em === m.dados.em)); gravarFila(); UI.erroFila = "";
  } catch (e) { UI.erroFila = e.senha ? "senha" : "rede"; }
  enviandoFila = false; pintarFila();
  if (FILA.length && !UI.erroFila) setTimeout(enviarFila, 300); }
function pintarFila() {
  let el = document.getElementById("fila-status");
  if (!el) { const box = document.getElementById("acoes"); if (!box) return; el = h("span", { id: "fila-status", class: "meta", style: "color:#DCE7EF;font-size:12px;font-weight:700;white-space:nowrap" }); box.prepend(el); }
  el.textContent = enviandoFila ? "Salvando…" : FILA.length ? (UI.erroFila === "senha" ? "Entre de novo para salvar" : `${FILA.length} alteração(ões) a salvar · tentando de novo`) : (D.fonte === "central" ? "✓ Tudo salvo" : ""); }
setInterval(() => { if (FILA.length) enviarFila(); }, 20000);
addEventListener("online", () => enviarFila());
// ao sair: grava o campo que estava sendo digitado e manda o que faltar mesmo com a página fechando
addEventListener("pagehide", () => {
  const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) ae.dispatchEvent(new Event("change", { bubbles: true }));
  if (FILA.length && TOKEN && navigator.sendBeacon) { try { navigator.sendBeacon(CENTRAL.url, new Blob([JSON.stringify({ acao: "supSalvarRespostas", mudancas: FILA, token: TOKEN })], { type: "text/plain;charset=utf-8" })); } catch (e) { } } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) ae.blur(); enviarFila(); } });
setTimeout(enviarFila, 1500);

// listas lidas e ainda não enviadas ficam guardadas neste navegador (com o PDF, se couber)
function salvarRasc() {
  try { localStorage.setItem("supt-rasc", JSON.stringify(UI.rascunhos)); }
  catch (e) { try { const leve = {}; for (const [k, v] of Object.entries(UI.rascunhos)) leve[k] = v.map(r => ({ ...r, b64: "" })); localStorage.setItem("supt-rasc", JSON.stringify(leve)); } catch (e2) { } } }

// redesenha um instante depois: o clique em outro botão (Voltar, outra obra) não se perde quando um campo de texto acabou de ser salvo
let timerRender = null;
function renderDepois() { clearTimeout(timerRender); timerRender = setTimeout(render, 220); }


/* =====================================================================
   MATERIAL FALTANDO: destaque no painel, aba Materiais e PDF para compras
   ===================================================================== */
const SIT = { novo: ["Novo", "p-bad"], reposicao: ["Reposição pedida", "p-warn"], enviado: ["Enviado à obra", "p-mob"], recebido: ["Recebido ✓", "p-ok"], realizada: ["Reposição realizada ✓", "p-ok"], aceito: ["Aceito sem reposição", "p-na"], local: ["Compra local ✓", "p-ok"] };
const numQ = q => { const x = parseFloat(String(q == null ? "" : q).replace(",", ".")); return isNaN(x) ? 0 : x; };
const fmtN = x => String(+(+x).toFixed(2)).replace(".", ",");
const somaDiasSup = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const nomeListaSup = l => { const t = String(l.titulo || l.arquivo || "Lista").replace(/^LISTA\s+(DE\s+)?(MATERIAL|MATERIAIS)?\s*[-–]?\s*/i, "").replace(/^LISTA\s+/i, "").trim().toLowerCase(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Lista"; };
// todos os itens de material que faltam, das listas que o técnico já enviou ao menos uma vez
function faltas() {
  const out = [];
  for (const o of obras()) { if (encerrada(o)) continue;
    for (const l of (o.listas || [])) { if (!l.conferidoEm) continue; const conf = l.conferencia || {}, an = l.analise || {};
      for (const i of (l.itens || [])) { if (i.cor === "excluido" || i.cor === "definir") continue;
        if ((l.revPend || []).includes(i.n)) continue;   // item da revisão ainda não conferido pelo técnico: aparece em "Listas revisadas", não como falta
        const c = conf[i.n] || {}, d = an[i.n] || {};
        if (c.s === "ok") { if (d.d && d.d !== "aceito") out.push({ o, l, i, c, d, sit: d.d === "realizada" || d.d === "local" ? d.d : "recebido", falta: 0 }); continue; }
        const rec = c.s === "parcial" ? numQ(c.rec) : 0;
        if (d.d === "realizada" || d.d === "local") { out.push({ o, l, i, c, d, sit: d.d, falta: 0 }); continue; }
        out.push({ o, l, i, c, d, sit: d.d === "reposicao" ? "reposicao" : d.d === "enviado" ? "enviado" : d.d === "aceito" ? "aceito" : "novo", falta: Math.max(0, numQ(i.qtd) - rec) }); } } }
  return out; }
const chaveF = f => f.l.uid + "|" + f.i.n;
const abertas = () => faltas().filter(f => ["novo", "reposicao", "enviado"].includes(f.sit));
// ícone da situação do material faltante de uma obra (ou de uma lista): a analisar → analisado → concluído
function iconeMaterial(fs) {
  if (!fs.length) return null;
  const nov = fs.filter(f => f.sit === "novo").length, and = fs.filter(f => ["reposicao", "enviado"].includes(f.sit)).length;
  return nov ? { c: "p-bad", t: `● ${nov} a analisar`, k: "novo" } : and ? { c: "p-mob", t: `✓ Analisado · ${and} em reposição`, k: "and" } : { c: "p-ok", t: "✓ Pendências de material concluídas", k: "ok" }; }
const descSit = f => f.sit === "reposicao" ? "Reposição pedida" + (f.d.prev ? " · até " + fmt(f.d.prev) : "") + (f.d.sr ? " · " + f.d.sr : "")
  : f.sit === "local" ? "Compra local" + (f.d.real ? " · " + fmt(f.d.real) : "")
  : f.sit === "enviado" ? "Enviado à obra" + (f.d.envio ? " · " + fmt(f.d.envio) : "") : f.sit === "realizada" ? "Reposição realizada" + (f.d.real ? " · " + fmt(f.d.real) : "") + (f.d.sr ? " · " + f.d.sr : "") : SIT[f.sit][0];
const motivoF = f => f.c.s === "zero" ? "não veio" : f.c.s === "parcial" ? `parcial (chegaram ${fmtN(numQ(f.c.rec))} de ${f.i.qtd})` : f.sit === "recebido" ? "chegou" : "sem conferir";

// 1) faixa vermelha no topo quando chega material faltando sem decisão
function faixaProblemas() {
  const g = obras().map(o => ({ o, n: probSup(o).length })).filter(x => x.n); if (!g.length) return null;
  const p = g[0];
  return h("div", { class: "faixa-falta" }, h("span", { style: "font-size:22px", text: "⚠️" }),
    h("div", { class: "grow", style: "display:flex;flex-direction:column;gap:2px" },
      h("b", { text: `Problema na verificação · obra ${p.o.id} ${p.o.nome || ""}` + (g.length > 1 ? ` e mais ${g.length - 1} obra(s)` : "") }),
      h("span", { text: `${p.n} item(ns) enviados pelo técnico para verificar` })),
    h("button", { onclick: () => { UI.obra = p.o.id; UI.form = null; render(); scrollTo(0, 0); } }, "Verificar agora")); }
function faixaFaltas() {
  const novos = faltas().filter(f => f.sit === "novo"); if (!novos.length) return null;
  const porObra = {}; novos.forEach(f => { const k = f.o.id; (porObra[k] = porObra[k] || { o: f.o, n: 0, ult: null }).n++; const e = (f.l.envios || []).slice(-1)[0]; if (e && (!porObra[k].ult || e.em > porObra[k].ult.em)) porObra[k].ult = e; });
  const g = Object.values(porObra).sort((a, b) => String((b.ult || {}).em || "").localeCompare(String((a.ult || {}).em || "")));
  const p = g[0], e = p.ult || {};
  return h("div", { class: "faixa-falta" }, h("span", { style: "font-size:22px", text: "📦" }),
    h("div", { class: "grow", style: "display:flex;flex-direction:column;gap:2px" },
      h("b", { text: `Material faltando · obra ${p.o.id} ${p.o.nome || ""}` + (g.length > 1 ? ` e mais ${g.length - 1} obra(s)` : "") }),
      h("span", { text: (e.por ? `${e.por} enviou ${dataHora(e.em)} · ` : "") + `${p.n} item(ns) sem decisão` + (e.obs ? ` · “${e.obs}”` : "") })),
    h("button", { onclick: () => { UI.obra = null; UI.form = null; UI.aba = "materiais"; UI.mfiltro = "novo"; render(); scrollTo(0, 0); } }, "Resolver agora")); }

// 2) aba Materiais
function telaMateriais() {
  const todas = faltas(); UI.mfiltro = UI.mfiltro || "novo"; UI.msel = UI.msel || new Set();
  const grupos = { novo: ["novo"], reposicao: ["reposicao"], enviado: ["enviado"], resolvidos: ["recebido", "realizada", "aceito", "local"], todos: Object.keys(SIT) };
  const cont = k => todas.filter(f => grupos[k].includes(f.sit)).length;
  const lista = todas.filter(f => grupos[UI.mfiltro].includes(f.sit));
  for (const k of [...UI.msel]) if (!lista.some(f => chaveF(f) === k)) UI.msel.delete(k);
  const sel = lista.filter(f => UI.msel.has(chaveF(f)));
  const filtros = h("div", { class: "chips" }, [["novo", "A resolver"], ["reposicao", "Reposição pedida"], ["enviado", "Enviado à obra"], ["resolvidos", "Resolvidos"], ["todos", "Todos"]].map(([k, t]) =>
    h("button", { class: "chip", "aria-pressed": String(UI.mfiltro === k), onclick: () => { UI.mfiltro = k; UI.msel.clear(); render(); } }, t + " " + cont(k))));
  const prazoIn = h("input", { type: "date", value: UI.mprazo || somaDiasSup(7), style: "padding:5px 8px;border-radius:8px;border:none;color:#14232F;background:#fff", onchange: e => { UI.mprazo = e.target.value; } });
  const acao = async (decisao, extra) => { if (!sel.length) return; toast("Salvando…");
    try { await api({ acao: "supDecidirMateriais", itens: sel.map(f => ({ uid: f.l.uid, n: f.i.n })), decisao, ...(extra || {}) }); UI.msel.clear(); toast("Feito: " + sel.length + " item(ns)"); await carregarCentral(); } catch (e) { toast(e.message); } };
  const obsIn = h("input", { placeholder: "aparece no item, no celular do técnico (opcional)", style: "flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:none;font:inherit;font-size:13px;color:#14232F" });
  const barra = h("div", { class: "barra-sel" + (sel.length ? "" : " vazia"), style: "flex-wrap:wrap" },
    h("b", { text: sel.length ? `${sel.length} item(ns) marcado(s)` : "Marque os itens para resolver de uma vez" }), h("span", { class: "grow" }),
    sel.length ? h("span", { class: "row", style: "gap:6px" }, h("span", { style: "font-size:12px", text: "Prazo" }), prazoIn,
      h("button", { class: "bs-1", onclick: () => acao("reposicao", { prev: prazoIn.value, obs: obsIn.value.trim() }) }, "Pedir reposição"),
      h("button", { onclick: () => acao("enviado", { envio: hoje(), obs: obsIn.value.trim() }) }, "Marcar como enviado"),
      h("button", { class: "bs-ok", onclick: () => acao("realizada", { real: hoje(), obs: obsIn.value.trim() }) }, "Reposição realizada"),
      h("button", { class: "bs-ok", title: "Material comprado no comércio local, sem envio do estoque", onclick: () => acao("local", { real: hoje(), obs: obsIn.value.trim() }) }, "🛒 Compra local"),
      h("button", { onclick: () => acao("aceito", { obs: obsIn.value.trim() }) }, "Aceitar sem reposição"),
      h("button", { onclick: () => acao("") }, "Voltar para novo")) : null,
    sel.length ? h("div", { style: "flex-basis:100%;display:flex;gap:8px;align-items:center" }, h("span", { style: "font-size:12px", text: "Observação para o técnico" }), obsIn) : null);
  const porObra = {}; lista.forEach(f => { (porObra[f.o.id] = porObra[f.o.id] || { o: f.o, itens: [] }).itens.push(f); });
  const cards = Object.values(porObra).map(g => {
    const novos = g.itens.filter(f => f.sit === "novo").length, todosSel = g.itens.every(f => UI.msel.has(chaveF(f)));
    const ult = g.itens.map(f => (f.l.envios || []).slice(-1)[0]).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em)))[0];
    return h("div", { class: "card", style: "padding:0;overflow:hidden;" + (novos ? "border:2px solid var(--bad)" : "") },
      h("div", { class: "row", style: "padding:10px 12px;gap:8px;" + (novos ? "background:#FFF5F5" : "") },
        h("input", { type: "checkbox", checked: todosSel || null, title: "Marcar todos desta obra", onchange: e => { g.itens.forEach(f => e.target.checked ? UI.msel.add(chaveF(f)) : UI.msel.delete(chaveF(f))); render(); } }),
        h("b", { style: "font-size:14px;cursor:pointer", onclick: () => { UI.obra = g.o.id; render(); scrollTo(0, 0); }, text: `${g.o.id} · ${g.o.nome || ""}` }),
        h("span", { class: "meta", text: [g.o.tecnico, ult ? "enviado " + dataHora(ult.em) : "", ult && ult.obs ? `“${ult.obs}”` : ""].filter(Boolean).join(" · ") }), h("span", { class: "grow" }),
        novos ? h("span", { class: "pill p-bad", text: novos + " a resolver" }) : null),
      h("table", { class: "tab-falta" }, h("tbody", {}, g.itens.map(f => { const k = chaveF(f);
        return h("tr", { style: UI.msel.has(k) ? "background:#F2F8FC" : "" },
          h("td", { style: "width:28px" }, h("input", { type: "checkbox", checked: UI.msel.has(k) || null, onchange: e => { e.target.checked ? UI.msel.add(k) : UI.msel.delete(k); render(); } })),
          h("td", {}, h("b", { text: f.i.desc }), h("div", { class: "meta", text: `${nomeListaSup(f.l)} · item ${f.i.n} · cód. ${f.i.cod || "—"}` + (f.i.fab ? " · " + f.i.fab : "") })),
          h("td", { style: "white-space:nowrap" }, h("b", { style: "color:var(--bad)", text: ["recebido", "local"].includes(f.sit) ? "—" : `${fmtN(f.falta)} ${f.i.un || ""}` }), h("div", { class: "meta", text: motivoF(f) })),
          h("td", {}, h("span", { class: "pill " + SIT[f.sit][1], text: descSit(f) }), f.d && f.d.obs ? h("div", { class: "meta", style: "max-width:220px", text: "Obs.: " + f.d.obs }) : null)); }))));
  });
  return h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("div", { class: "row", style: "flex-wrap:wrap;gap:8px" }, filtros, h("span", { class: "grow" }),
      h("button", { class: "btn sec", style: "padding:8px 12px;font-size:13px", onclick: () => exportarFaltas(lista) }, "Exportar Excel"),
      h("button", { class: "btn", style: "padding:8px 12px;font-size:13px", onclick: () => dialogoCompras(sel, lista) }, "PDF para compras")),
    barra,
    cards.length ? h("div", { class: "grid-falta" }, cards) : h("p", { class: "vazio", text: UI.mfiltro === "novo" ? "Nenhum material faltando sem decisão. 👍" : "Nenhum item nesta situação." })); }

function exportarFaltas(lista) {
  if (!window.XLSX) { toast("Aguarde o painel terminar de carregar."); return; }
  const linhas = lista.map(f => ({ "Obra": f.o.id, "Nome da obra": f.o.nome || "", "Lista": nomeListaSup(f.l), "Revisão": f.l.revisao || "", "Item": f.i.n, "Código": f.i.cod || "", "Descrição": f.i.desc,
    "Fabricante": f.i.fab || "", "Qtde prevista": f.i.qtd, "Un.": f.i.un || "", "Falta": ["recebido", "local"].includes(f.sit) ? 0 : +f.falta.toFixed(2), "Motivo": motivoF(f), "Situação": descSit(f), "Técnico": f.o.tecnico || "" }));
  const ws = XLSX.utils.json_to_sheet(linhas), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Material faltando");
  XLSX.writeFile(wb, "material-faltando-" + hoje() + ".xlsx"); }

// 3) PDF para compras
function dialogoCompras(sel, lista) {
  const abertasL = abertas(), obrasSel = [...new Set(sel.map(f => f.o.id))];
  const umaObra = obrasSel.length === 1 ? obrasSel[0] : (new Set(lista.map(f => f.o.id)).size === 1 ? lista[0].o.id : "");
  const ops = [];
  if (sel.length) ops.push(["sel", `Os ${sel.length} itens marcados`]);
  if (umaObra) ops.push(["obra", `Todos os que faltam da obra ${umaObra} (${abertasL.filter(f => f.o.id === umaObra).length})`]);
  ops.push(["todas", `Todos os que faltam de todas as obras (${abertasL.length})`]);
  let esc = ops[0][0];
  const radios = h("div", { style: "display:flex;flex-direction:column;gap:6px" }, ops.map(([k, t], i) => h("label", { class: "row", style: "gap:8px;font-size:13.5px" },
    h("input", { type: "radio", name: "esc", checked: i === 0 || null, onchange: () => { esc = k; } }), t)));
  const semConf = h("input", { type: "checkbox", checked: true }), marcar = h("input", { type: "checkbox", checked: true });
  const prazo = h("input", { type: "date", value: somaDiasSup(7) }), para = h("input", { type: "text", placeholder: "cadastrado pelo gerente em Acesso", value: (D.config || {}).comprasEmails || ler("supt-compras", "") });
  const msg = h("span", { class: "meta" });
  const fundo = h("div", { class: "modal-fundo", onclick: e => { if (e.target === fundo) fundo.remove(); } });
  const executar = async enviar => {
    let itens = esc === "sel" ? sel : esc === "obra" ? abertasL.filter(f => f.o.id === umaObra) : abertasL;
    if (semConf.checked) itens = itens.filter(f => f.c.s === "zero" || f.c.s === "parcial");
    itens = itens.filter(f => !["recebido", "aceito", "local"].includes(f.sit));
    if (!itens.length) { msg.textContent = "Nenhum item para o PDF com estas opções."; return; }
    if (enviar && !/@/.test(para.value)) { msg.textContent = "Informe o e-mail de compras."; return; }
    msg.textContent = "Gerando o PDF…";
    try {
      const obrasDoc = [...new Set(itens.map(f => f.o.id))];
      let sr = ""; try { sr = (await api({ acao: "supNovoSR", obra: obrasDoc.length === 1 ? obrasDoc[0] : "GERAL" })).sr; } catch (e) { sr = "SR-" + hoje().replace(/-/g, ""); }
      const { doc, nome } = await pdfCompras(itens, { sr, prazo: prazo.value });
      doc.save(nome);
      if (enviar) { gravar("supt-compras", para.value); msg.textContent = "Enviando o e-mail…";
        const b64 = doc.output("datauristring").split(",")[1];
        await api({ acao: "supEmailCompras", para: para.value, nome, b64, assunto: `${sr} · Reposição de materiais · obra ${obrasDoc.join(", ")}`,
          texto: `Olá,\nSegue a solicitação ${sr} com ${itens.length} item(ns) de material para entregar até ${fmt(prazo.value)}.\nObra(s): ${obrasDoc.join(", ")}.` }); }
      if (marcar.checked) await api({ acao: "supDecidirMateriais", itens: itens.map(f => ({ uid: f.l.uid, n: f.i.n })), decisao: "reposicao", prev: prazo.value, sr });
      fundo.remove(); UI.msel && UI.msel.clear(); toast(enviar ? `${sr} baixado e enviado para compras` : `${sr} baixado`); await carregarCentral();
    } catch (e) { msg.textContent = e.message || "Não consegui gerar o PDF."; } };
  fundo.append(h("div", { class: "modal" },
    h("b", { style: "font-size:17px", text: "Gerar PDF para compras" }),
    h("span", { class: "f-lbl", text: "Itens" }), radios,
    h("label", { class: "row", style: "gap:8px;font-size:13.5px" }, semConf, "Deixar de fora os itens “sem conferir” (só os que não vieram e os parciais)"),
    h("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:10px" }, h("label", { class: "f" }, "Entregar até", prazo), h("label", { class: "f" }, "E-mail de compras (para enviar)", para)),
    h("label", { class: "row", style: "gap:8px;font-size:13.5px" }, marcar, "Marcar estes itens como “Reposição pedida” com este prazo"),
    h("div", { class: "row", style: "justify-content:flex-end;gap:8px" }, msg, h("span", { class: "grow" }),
      h("button", { class: "btn sec", onclick: () => fundo.remove() }, "Cancelar"),
      h("button", { class: "btn sec", onclick: () => executar(false) }, "Baixar PDF"),
      h("button", { class: "btn wa", onclick: () => executar(true) }, "Baixar e enviar por e-mail"))));
  document.body.append(fundo); }

async function pdfCompras(itens, op) {
  if (!window.jspdf) throw new Error("Aguarde o painel terminar de carregar.");
  if (!logoSup) { const b = await (await fetch("../logo.png")).blob(); logoSup = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); }
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, M = 12, NAVY = [0, 43, 73], AZUL = [0, 115, 168], CINZA = [96, 96, 96], TXT = [29, 29, 27];
  const obrasDoc = [...new Set(itens.map(f => f.o.id))], o1 = itens[0].o;
  let y = 0;
  const cab = () => { doc.addImage(logoSup, "PNG", M, 8, 34, 9); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...NAVY);
    doc.text("SOLICITAÇÃO DE REPOSIÇÃO DE MATERIAIS", W - M, 12, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA); doc.text(`${op.sr} · gerado em ${new Date().toLocaleString("pt-BR")} por ${NOME || "supervisor"}`, W - M, 16.5, { align: "right" });
    doc.setDrawColor(102, 211, 205); doc.setLineWidth(0.8); doc.line(M, 20, W - M, 20); y = 27; doc.setTextColor(...TXT); };
  const quebra = alt => { if (y + alt > 280) { doc.addPage(); cab(); return true; } return false; };
  cab();
  // dados
  const env = itens.map(f => (f.l.envios || []).slice(-1)[0]).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em)))[0];
  const info = obrasDoc.length === 1
    ? [["Obra", `${o1.id} · ${o1.nome || ""}`], ["Cliente", o1.cliente || ""], ["Cidade/UF", o1.cidade || ""], ["Técnico em campo", o1.tecnico || ""], ["Conferência", env ? dataHora(env.em) : ""], ["Entregar até", fmt(op.prazo)], ["Total", itens.length + " item(ns)"], ["Solicitação", op.sr]]
    : [["Obras", obrasDoc.join(", ")], ["Entregar até", fmt(op.prazo)], ["Total", itens.length + " item(ns)"], ["Solicitação", op.sr]];
  doc.setFillColor(243, 246, 248); const altInfo = Math.ceil(info.length / 4) * 14 + 2; doc.roundedRect(M, y - 4, W - 2 * M, altInfo, 2, 2, "F");
  info.forEach(([k, v], i) => { const cx = M + 3 + (i % 4) * ((W - 2 * M) / 4), cy = y + Math.floor(i / 4) * 14;
    doc.setFont("helvetica", "bold"); doc.setFontSize(6.5); doc.setTextColor(...CINZA); doc.text(k.toUpperCase(), cx, cy);
    doc.setFontSize(8.5); doc.setTextColor(...TXT); doc.text(doc.splitTextToSize(String(v), (W - 2 * M) / 4 - 5).slice(0, 2), cx, cy + 4.2); });
  y += altInfo + 3; doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...CINZA);
  doc.text("Itens conferidos pelo técnico na chegada do material, comparados às listas da engenharia. Quantidade = o que falta entregar.", M, y); y += 7;
  const cols = [["#", 7], ["Item", 10], ["Código", 15], ["Descrição", 80], ["Fabricante", 22], ["Qtde", 12], ["Un.", 9], ["Situação", W - 2 * M - 155]];
  const cabT = () => { doc.setFillColor(...NAVY); doc.rect(M, y - 4, W - 2 * M, 6, "F"); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5);
    let x = M; cols.forEach(c => { doc.text(c[0], x + 1, y); x += c[1]; }); y += 4; doc.setTextColor(...TXT); doc.setFont("helvetica", "normal"); };
  let k = 0;
  const grupos = {}; itens.forEach(f => { const g = (obrasDoc.length > 1 ? f.o.id + " · " : "") + nomeListaSup(f.l) + (f.l.tipo ? " · " + f.l.tipo : "") + (f.l.revisao ? " rev. " + f.l.revisao : ""); (grupos[g] = grupos[g] || []).push(f); });
  for (const [g, fs] of Object.entries(grupos)) {
    quebra(16); doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...AZUL); doc.text(g.toUpperCase(), M, y); y += 5; doc.setTextColor(...TXT); cabT();
    for (const f of fs) { k++; const lin = [k, f.i.n, f.i.cod || "", f.i.desc, f.i.fab || "", fmtN(f.falta), f.i.un || "", f.c.s === "parcial" ? `parcial: ${fmtN(numQ(f.c.rec))} de ${f.i.qtd}` : motivoF(f)];
      doc.setFontSize(8); const q2 = lin.map((t, i) => doc.splitTextToSize(String(t), cols[i][1] - 2)); const alt = Math.max(...q2.map(z => z.length)) * 3.3 + 2;
      if (quebra(alt + 6)) cabT();
      let x = M; q2.forEach((z, i) => { if (i === 5) doc.setFont("helvetica", "bold"); doc.text(z, x + 1, y + 2.4); doc.setFont("helvetica", "normal"); x += cols[i][1]; });
      y += alt; doc.setDrawColor(213, 222, 229); doc.setLineWidth(0.2); doc.line(M, y - 1, W - M, y - 1); }
    y += 4; }
  // observações e assinaturas
  const obs = [...new Set(itens.map(f => ((f.l.envios || []).slice(-1)[0] || {}).obs).filter(Boolean))].join(" · ");
  quebra(40); doc.setDrawColor(201, 211, 219); doc.roundedRect(M, y, (W - 2 * M) / 2 - 3, 18, 2, 2); doc.roundedRect(M + (W - 2 * M) / 2 + 3, y, (W - 2 * M) / 2 - 3, 18, 2, 2);
  doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.text("Observação do técnico", M + 3, y + 5); doc.text("Entrega", M + (W - 2 * M) / 2 + 6, y + 5);
  doc.setFont("helvetica", "normal"); doc.text(doc.splitTextToSize(obs || "—", (W - 2 * M) / 2 - 9).slice(0, 3), M + 3, y + 9.5);
  doc.text(doc.splitTextToSize(obrasDoc.length === 1 ? `Obra ${o1.id} · ${o1.cidade || ""}\nContato em campo: ${o1.tecnico || ""}` : "Conforme a obra de cada item", (W - 2 * M) / 2 - 9).slice(0, 3), M + (W - 2 * M) / 2 + 6, y + 9.5);
  y += 34; doc.setDrawColor(...TXT); doc.line(M, y, M + 80, y); doc.line(W - M - 80, y, W - M, y); doc.setFontSize(8); doc.setTextColor(...CINZA);
  doc.text("Supervisor: " + (NOME || ""), M, y + 4); doc.text("Compras: recebido em ____/____/______", W - M - 80, y + 4);
  const n = doc.getNumberOfPages(); for (let p = 1; p <= n; p++) { doc.setPage(p); doc.setFontSize(7); doc.setTextColor(...CINZA); doc.text(`${op.sr} · página ${p} de ${n}`, W - M, 292, { align: "right" }); }
  return { doc, nome: `${op.sr}-reposicao-materiais.pdf` }; }

/* ---------- início (no fim do arquivo: todas as funções e constantes já existem) ---------- */
render();
if (CENTRAL.url && TOKEN) carregarCentral();

/* ---------- atualização automática: quando sai versão nova, a página recarrega sozinha (os dados ficam salvos) ---------- */
const VERSAO_JS = ((document.querySelector('script[src*="painel.js?v="]') || {}).src || "").replace(/.*[?&]v=(\d+).*/, "$1");
async function checarVersao() {
  try {
    const t = await (await fetch(location.href.split("#")[0].split("?")[0] + "?cb=" + Date.now(), { cache: "no-store" })).text();
    const v = (t.match(/painel\.js\?v=(\d+)/) || [])[1];
    if (!v || !VERSAO_JS || v === VERSAO_JS) return;
    const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;   // não atrapalha quem está digitando
    if (sessionStorage.getItem("ck-recarregou") === v) return; sessionStorage.setItem("ck-recarregou", v);
    location.reload();
  } catch (e) { } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checarVersao(); });
setInterval(checarVersao, 5 * 60000); setTimeout(checarVersao, 5000);
