import * as db from "./db.js";
import { S, $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, oraCH, isoData } from "./ui.js";
import { alimenti, cerca, cercaOnline, aggiungiExtra, fabbisogno, riferimenti, somma } from "./nutrizione.js";
import { totali, nomePasto, varianteDelGiorno, scegliVariante, salvaPiano, pianoDaGiornata, pastiNelCalendario, togliDalCalendario, eDieta, righeMangiate, eCopiaVecchia } from "./importa-dieta.js";
import { sezionePillole, collegaPillole } from "./pillole.js";

const FISSI = [["colazione", "Colazione"], ["pranzo", "Pranzo"], ["cena", "Cena"]];
// spuntini: quanti ne vuoi. Nel diario si chiamano "spuntino-1", "spuntino-2"…; i vecchi "spuntino" e "merenda" restano visibili.
const chiaveSpuntini = (data) => "testo_spuntini_" + data;
function pastiDelGiorno(righe, data, minimo = 0) {
  const usati = [...new Set((righe || []).map((r) => r.pasto).filter((k) => !FISSI.some(([f]) => f === k)))];
  let extra = 0; try { extra = +localStorage.getItem(chiaveSpuntini(data)) || 0; } catch {}
  const numeri = usati.map((k) => +(k.match(/^spuntino-(\d+)$/)?.[1] || 0)).filter(Boolean);
  const vecchi = usati.filter((k) => !/^spuntino-\d+$/.test(k));
  const quanti = Math.max(extra, ...numeri, minimo, 0);
  const sp = [...vecchi.map((k) => [k, k === "merenda" ? "Merenda" : "Spuntino"]), ...Array.from({ length: quanti }, (_, i) => [`spuntino-${i + 1}`, `Spuntino ${i + 1}`])];
  return { lista: [...FISSI, ...sp], prossimo: quanti + 1 };
}
const r0 = (x) => Math.round(x || 0), r1 = (x) => Math.round((x || 0) * 10) / 10;

export async function render(el, param) {
  const ch = oraCH();
  const data = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : ch.iso;
  if (!el.querySelector(".dieta")) el.innerHTML = `<main class="stack"><div class="scheletro" style="height:60px"></div><div class="scheletro" style="height:170px"></div><div class="scheletro" style="height:120px"></div></main>`;
  let A;
  try { A = await alimenti(); } catch { el.innerHTML = `<main class="stack"><p>Banca dati degli alimenti non disponibile.</p></main>`; return; }
  const [righe, voci, schede, fatti] = await Promise.all([prova(() => db.diario(data)), prova(() => db.voci()), S.profilo?.dieta_personale?.varianti?.length > 1 ? prova(() => db.schede()) : null, prova(() => db.fatti(data, data))]);
  // prodotti confezionati (Open Food Facts) usati su un altro telefono: li prendo dall'archivio condiviso
  const mancanti = [...new Set((righe || []).map((r) => r.alimento).filter((id) => String(id).startsWith("off:") && !A.mappa.has(id)))];
  if (mancanti.length) (await db.alimentiExtra(mancanti)).forEach((a) => aggiungiExtra(A, a));
  const p = S.profilo || {};
  const pvGiorno = p.dieta_personale?.varianti?.[varianteDelGiorno(p.dieta_personale, data, schede)];
  const PASTI = pastiDelGiorno(righe, data, Math.max(0, ...(pvGiorno?.pasti || []).map((x) => +(x.chiave.match(/^spuntino-(\d+)$/)?.[1] || 0))));
  const f = fabbisogno(p);
  const rif = riferimenti(p, f);
  // dieta fissa: la dieta si vede sempre intera; "mangiato" = pasti spuntati nel calendario + extra aggiunti qui
  const fisso = !!p.dieta_personale && (voci || []).some(eDieta);
  const extra = (righe || []).filter((r) => !eCopiaVecchia(r));
  const t = somma(fisso ? righeMangiate(data, righe, voci, fatti) : righe || [], A.mappa);
  const d = new Date(data + "T12:00:00");
  const sposta = (n) => { const x = new Date(d); x.setDate(x.getDate() + n); return isoData(x); };
  const barra = (v, max, inverso = false) => { const pc = max ? Math.min(100, (v / max) * 100) : 0; const cls = inverso ? (v > max ? "warn" : "ok") : pc >= 70 ? "ok" : "warn"; return `<div class="barra ${cls}"><span style="width:${pc}%"></span></div>`; };
  const riga = (n, v, max, u, inverso, nota = "") => `<li class="stack-s" style="padding:8px 0"><div class="row between small"><span>${n}${nota ? ` <span class="xs muted">${nota}</span>` : ""}</span><span class="mono">${typeof v === "number" ? (u === "g" && v < 10 ? r1(v) : r0(v)) : v} <span class="muted">/ ${inverso ? "max " : ""}${max} ${u}</span></span></div>${barra(v, max, inverso)}</li>`;
  const anello = (v, max) => { const C = 2 * Math.PI * 52, q = max ? Math.min(1, v / max) : 0; return `<svg viewBox="0 0 120 120" width="120" height="120"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--raised2)" stroke-width="9"/><circle cx="60" cy="60" r="52" fill="none" stroke="var(--red)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - q)}" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset .8s var(--ease)"/></svg>`; };
  const macro = (n, v, max, u = "g") => { const pc = max ? Math.min(100, (v / max) * 100) : 0; return `<div class="macro"><div class="row between"><span>${n}</span><span class="mono"><b>${r0(v)}</b><span class="muted">/${max}${u}</span></span></div><div class="barra"><span style="width:${pc}%"></span></div></div>`; };
  const resto = Math.max(0, (rif.kcal || 0) - t.kcal);
  // dieta personale caricata dalla persona
  const piano = p.dieta_personale;
  const vi = piano ? varianteDelGiorno(piano, data, schede) : 0;
  const pv = piano?.varianti?.[vi];
  const tp = pv ? totali(pv.pasti, A) : null;
  const nelCal = fisso;
  const vocePasto = (k) => (voci || []).find((v) => eDieta(v) && v.origine.endsWith(":" + k) && (v.giorni || []).includes(d.getDay()));
  el.innerHTML = `<main class="stack dieta">
  <header class="head"><div class="stack-s" style="gap:4px"><h1>Dieta</h1><span class="etichetta">${f ? `Obiettivo ${esc(p.obiettivo)} · ${rif.kcal} kcal` : "Completa peso e altezza nel profilo"}</span></div>
    <div class="data-nav"><a href="#dieta/${sposta(-1)}" aria-label="Giorno prima">${icona("indietro", 16)}</a><b>${data === ch.iso ? "Oggi" : d.toLocaleDateString("it-CH", { weekday: "short", day: "numeric", month: "numeric" })}</b><a href="#dieta/${sposta(1)}" aria-label="Giorno dopo" style="transform:scaleX(-1)">${icona("indietro", 16)}</a></div></header>
  <section class="card mirino dieta-sintesi">
    <div class="anello-kcal">${anello(t.kcal, rif.kcal)}<div><b class="mono">${r0(t.kcal)}</b><span>kcal</span></div></div>
    <div class="stack-s" style="flex:1;min-width:0">${macro("Proteine", t.p, rif.p || r0((p.peso_kg || 75) * 1.6))}${macro("Carboidrati", t.cho, rif.cho || 300)}${macro("Grassi", t.gr, rif.gr || 80)}
    <span class="xs ${resto ? "muted" : "ok"}">${rif.kcal ? (resto ? `Ancora <b class="mono">${r0(resto)}</b> kcal oggi` : "Obiettivo calorie raggiunto") : ""}</span>
    ${fisso ? `<span class="xs muted">Mangiato: pasti spuntati nel calendario + extra</span>` : ""}</div>
  </section>
  ${pv ? `<section class="card mio-piano"><div class="row between" style="gap:12px"><div style="min-width:0"><span class="etichetta">La mia dieta</span><b class="mio-tit">${esc(piano.titolo)}</b><span class="mono xs muted">${r0(tp.kcal)} kcal · P ${r0(tp.p)} · C ${r0(tp.cho)} · G ${r0(tp.gr)}</span></div><button class="icona-btn" id="piano-info" aria-label="Vedi la mia dieta">${icona("documento", 18)}</button></div>
    ${piano.varianti.length > 1 ? `<div class="scorri-x">${piano.varianti.map((x, i) => `<button class="chip" data-variante="${i}" aria-pressed="${i === vi}">${esc(x.nome)}</button>`).join("")}</div>` : ""}
    <label class="interruttore"><input type="checkbox" id="cal-dieta" ${nelCal ? "checked" : ""}><span class="levetta" aria-hidden="true"></span><span><b class="small">Dieta fissa ogni giorno</b><br><span class="xs muted">${nelCal ? "Ogni giorno la trovi qui intera e nel calendario. Spunta i pasti nel calendario quando li mangi: le calorie si contano da sole." : "Attivala per avere la dieta ogni giorno, qui e nel calendario, senza ricopiarla."}</span></span></label>
    ${nelCal ? `<a class="btn pieno" href="#calendario">${icona("calendario", 16)} Spunta i pasti nel calendario</a>` : ""}</section>`
  : `<section class="card piatta stack-s carica-box">${(righe || []).length ? `<div class="row" style="gap:12px">${icona("spunta", 18)}<span><b class="small">Mangi sempre le stesse cose?</b><br><span class="xs muted">Fissa questa giornata come tua dieta: ogni giorno trovi i pasti nel calendario, da spuntare quando li mangi.</span></span></div><button class="btn primario pieno" id="fissa">Fissa questa giornata come mia dieta</button>` : ""}
    <a class="carica-dieta" href="#assistente">${icona("allega", 18)}<span><b class="small">Hai già una dieta?</b><br><span class="xs muted">Caricala come foto o PDF dal Coach IA e usala qui.</span></span><span class="muted">›</span></a></section>`}
  <details class="card dettagli"><summary class="row between"><h3>Qualità e micronutrienti</h3><span class="xs muted">OMS · D-A-CH ›</span></summary><ul class="lista">
  ${riga("Fibre", t.fi, rif.fi, "g")}${riga("Zuccheri", t.zu, rif.zu, "g", true, "totali")}${riga("Grassi saturi", t.sat, rif.sat, "g", true)}${riga("Sale", t.sale, rif.sale, "g", true)}
  ${riga("Vitamina D", t.vd, rif.vd, "µg")}${riga("Vitamina B12", t.b12, rif.b12, "µg")}${riga("Vitamina C", t.vc, rif.vc, "mg")}${riga("Calcio", t.ca, rif.ca, "mg")}${riga("Ferro", t.fe, rif.fe, "mg")}${riga("Magnesio", t.mg, rif.mg, "mg")}${riga("Potassio", t.k, rif.k, "mg")}</ul>
  <p class="xs muted">La vitamina D viene soprattutto dal sole, non dal cibo: per questo è quasi sempre bassa nel diario.</p></details>
  ${fisso ? pastiFissi(pv, extra, PASTI, vocePasto, A) : pastiDiario(righe || [], PASTI, A)}
  ${sezionePillole(voci || [], fatti || [], data, p)}
  <p class="xs muted">Valori nutritivi: Banca dati svizzera (USAV), USDA e, per i prodotti confezionati, Open Food Facts. Riferimenti: OMS per zuccheri, saturi, sale; D-A-CH per fibre, vitamine e minerali.</p></main>`;
  $$("[data-del]", el).forEach((b) => (b.onclick = async () => { await prova(() => db.eliminaAlimento(b.dataset.del)); render(el, data); }));
  $("#nuovo-sp") && ($("#nuovo-sp").onclick = () => { try { localStorage.setItem(chiaveSpuntini(data), PASTI.prossimo); } catch {} render(el, data).then(() => { const b = $$(`[data-agg="spuntino-${PASTI.prossimo}"]`, el)[0]; b?.scrollIntoView({ block: "center" }); }); });
  $$("[data-togli-sp]", el).forEach((b) => (b.onclick = () => { try { localStorage.setItem(chiaveSpuntini(data), Math.max(0, PASTI.prossimo - 2)); } catch {} render(el, data); }));
  $$("[data-copia]", el).forEach((b) => (b.onclick = () => copiaPasto(A, data, b.dataset.copia, b.dataset.nome, PASTI.lista, righe || [], sposta(-1), () => render(el, data))));
  $("#copia-ieri") && ($("#copia-ieri").onclick = async () => {
    const ieri = (await prova(() => db.diario(sposta(-1)))) || [];
    if (!ieri.length) return avviso("Ieri non hai registrato nessun alimento.");
    await prova(async () => { for (const r of ieri) await db.aggiungiAlimento({ data, pasto: r.pasto, alimento: r.alimento, grammi: r.grammi }); }, `Copiati ${ieri.length} alimenti da ieri.`);
    render(el, data);
  });
  $$("[data-variante]", el).forEach((b) => (b.onclick = () => { scegliVariante(data, +b.dataset.variante); render(el, data); }));
  $("#piano-info") && ($("#piano-info").onclick = () => vediPiano(el, data, piano, A, fisso ? [] : righe || [], PASTI));
  $("#cal-dieta") && ($("#cal-dieta").onchange = async (e) => {
    const on = e.target.checked; e.target.disabled = true;
    const ok = await prova(() => (on ? pastiNelCalendario(piano, true) : togliDalCalendario()), on ? "Pasti messi nel calendario: spuntali quando li mangi." : "Pasti della dieta tolti dal calendario.");
    if (ok) await prova(() => salvaPiano({ ...piano, calendario: on }));
    render(el, data);
  });
  $("#fissa") && ($("#fissa").onclick = async () => {
    const nuovo = pianoDaGiornata(righe, PASTI.lista.map(([k]) => k), A);
    if (await prova(async () => { await salvaPiano(nuovo); await pastiNelCalendario(nuovo, true); }, "Dieta fissata: ogni giorno trovi i pasti nel calendario, da spuntare.")) render(el, data);
  });
  $$("[data-agg]", el).forEach((b) => (b.onclick = () => aggiungi(A, data, b.dataset.agg, () => render(el, data))));
  collegaPillole(el, voci || [], p, () => render(el, data));
}

// dieta fissa: tutti i pasti del piano, sempre uguali (le spunte si mettono nel calendario), più gli extra di oggi
function pastiFissi(pv, extra, PASTI, vocePasto, A) {
  const kc = (id, g) => ((A.mappa.get(id)?.kcal || 0) * g) / 100;
  const ora = (p) => vocePasto(p.chiave)?.ora || p.ora || "";
  const piano = [...pv.pasti].sort((a, b) => (ora(a) || "99") < (ora(b) || "99") ? -1 : 1);
  const chiavi = new Set(piano.map((p) => p.chiave));
  const altri = [...new Set(extra.map((r) => r.pasto).filter((k) => !chiavi.has(k)))];
  const listaExtra = (k) => { const rr = extra.filter((r) => r.pasto === k); return rr.length ? `<span class="etichetta extra-tit">Extra di oggi</span><ul class="cibi">${rr.map((r) => `<li><span class="cibo-nome">${esc(A.mappa.get(r.alimento)?.n || r.alimento)}</span><span class="mono cibo-val">${r0(r.grammi)} g · ${r0(kc(r.alimento, r.grammi))} kcal</span><button class="btn testo" data-del="${r.id}" aria-label="Togli">${icona("cestino", 16)}</button></li>`).join("")}</ul>` : ""; };
  const nomeDi = (k) => (PASTI.lista.find(([x]) => x === k) || [k, nomePasto(k)])[1];
  const prossimo = Math.max(0, ...[...chiavi, ...altri].map((k) => +(k.match(/^spuntino-(\d+)$/)?.[1] || 0))) + 1;
  return piano.map((p) => `<section class="pasto"><div class="pasto-testa"><div><h2>${nomePasto(p.chiave)}${ora(p) ? ` <span class="mono xs muted">${esc(ora(p))}</span>` : ""}</h2><span class="mono xs muted">${r0(p.alimenti.reduce((s, a) => s + kc(a.id, a.g), 0))} kcal · P ${r0(p.alimenti.reduce((s, a) => s + ((A.mappa.get(a.id)?.p || 0) * a.g) / 100, 0))} g</span></div>
      <div class="pasto-azioni"><button class="icona-btn primo" data-agg="${p.chiave}" aria-label="Aggiungi un extra a ${nomePasto(p.chiave)}">${icona("piu", 18)}</button></div></div>
    <ul class="cibi">${p.alimenti.map((a) => `<li><span class="cibo-nome">${esc(A.mappa.get(a.id)?.n || a.orig)}</span><span class="mono cibo-val">${a.g ?? "?"} g · ${r0(kc(a.id, a.g || 0))} kcal</span><span></span></li>`).join("")}</ul>${listaExtra(p.chiave)}</section>`).join("")
    + altri.map((k) => `<section class="pasto"><div class="pasto-testa"><div><h2>${esc(nomeDi(k))} <span class="xs muted">extra</span></h2></div><div class="pasto-azioni"><button class="icona-btn primo" data-agg="${k}" aria-label="Aggiungi">${icona("piu", 18)}</button></div></div>${listaExtra(k)}</section>`).join("")
    + `<button class="btn pieno" data-agg="spuntino-${prossimo}">${icona("piu", 16)} Aggiungi uno spuntino extra</button>`;
}

// senza dieta fissa: il diario del giorno, pasto per pasto
function pastiDiario(righe, PASTI, A) {
  return `${!righe.length ? `<button class="btn pieno" id="copia-ieri">Copia tutti i pasti di ieri</button>` : ""}
  ${PASTI.lista.map(([k, n]) => { const rr = righe.filter((r) => r.pasto === k); const tt = rr.reduce((s, r) => { const a = A.mappa.get(r.alimento) || {}; s.k += (a.kcal || 0) * r.grammi / 100; s.p += (a.p || 0) * r.grammi / 100; return s; }, { k: 0, p: 0 });
    return `<section class="pasto ${rr.length ? "" : "vuoto"}"><div class="pasto-testa"><div><h2>${n}</h2><span class="mono xs muted">${r0(tt.k)} kcal · P ${r0(tt.p)} g</span></div>
      <div class="pasto-azioni"><button class="icona-btn" data-copia="${k}" data-nome="${esc(n)}" aria-label="Copia in ${esc(n)}">${icona("copia", 18)}</button><button class="icona-btn primo" data-agg="${k}" aria-label="Aggiungi a ${esc(n)}">${icona("piu", 18)}</button></div></div>
    ${rr.length ? `<ul class="cibi">${rr.map((r) => { const a = A.mappa.get(r.alimento); return `<li><span class="cibo-nome">${esc(a?.n || r.alimento)}</span><span class="mono cibo-val">${r0(r.grammi)} g · ${r0((a?.kcal || 0) * r.grammi / 100)} kcal</span><button class="btn testo" data-del="${r.id}" aria-label="Togli">${icona("cestino", 16)}</button></li>`; }).join("")}</ul>`
      : `<button class="pasto-vuoto" data-agg="${k}">${icona("piu", 14)} Aggiungi alimento</button>`}
    ${k === `spuntino-${PASTI.prossimo - 1}` && !rr.length ? `<button class="btn testo xs" data-togli-sp style="align-self:flex-start">Togli questo spuntino</button>` : ""}</section>`; }).join("")}
  <button class="btn pieno" id="nuovo-sp">${icona("piu", 16)} Aggiungi uno spuntino</button>`;
}

function aggiungi(A, data, pasto, dopo) {
  apriModale(`<div class="stack"><div class="row between"><h2>Aggiungi alimento</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  <input id="q" type="search" placeholder="Cerca (es. riso, pollo, yogurt greco, skyr Migros)" autocomplete="off"><ul class="lista" id="ris"></ul><div id="online" class="stack-s"></div></div>`, (m) => {
    const riga = (a) => `<li><button data-id="${esc(a.id)}" style="width:100%;background:none;border:0;text-align:left;padding:0"><b class="small">${esc(a.n)}</b>${a.id.startsWith("off:") ? ` <span class="tag-online">confezionato</span>` : ""}<br><span class="xs muted mono">100 g: ${r0(a.kcal)} kcal · P ${r1(a.p)} · C ${r1(a.cho)} · G ${r1(a.gr)}</span></button></li>`;
    let online = [];
    const pulsanteOnline = () => { const q = $("#q", m).value.trim(); $("#online", m).innerHTML = q.length >= 3 ? `<button class="btn pieno" id="cerca-online">${icona("cerca", 16)} Cerca «${esc(q)}» nei prodotti confezionati</button><span class="xs muted" style="text-align:center">Milioni di prodotti di supermercato (Migros, Coop, Lidl…) da Open Food Facts</span>` : ""; const b = $("#cerca-online", m); if (b) b.onclick = vaiOnline; };
    const vaiOnline = async () => {
      const q = $("#q", m).value.trim(); const box = $("#online", m);
      box.innerHTML = `<p class="small muted puntini">Cerco online</p>`;
      try { online = await cercaOnline(q); } catch (e) { box.innerHTML = `<p class="small warn">${esc(e.message || "Ricerca online non disponibile.")}</p>`; return; }
      box.innerHTML = online.length ? `<span class="etichetta">Prodotti confezionati · Open Food Facts</span><ul class="lista">${online.map(riga).join("")}</ul><span class="xs muted">Valori dalle etichette, inseriti dalla comunità: controlla che corrispondano alla tua confezione.</span>` : `<p class="small muted">Nessun prodotto con valori nutritivi trovato. Prova con il nome più la marca (es. "skyr migros").</p>`;
      $$("[data-id]", box).forEach((b) => (b.onclick = () => { const a = online.find((x) => x.id === b.dataset.id); aggiungiExtra(A, a); db.salvaAlimentoExtra(a); quantita(a); }));
    };
    const mostra = () => {
      const r = cerca(A, $("#q", m).value);
      $("#ris", m).innerHTML = r.map(riga).join("") || `<li class="small muted">${$("#q", m).value ? "Nessun alimento trovato nella banca dati: cercalo tra i prodotti confezionati qui sotto." : "Scrivi il nome di un alimento."}</li>`;
      $$("#ris [data-id]", m).forEach((b) => (b.onclick = () => quantita(A.mappa.get(b.dataset.id))));
      pulsanteOnline();
    };
    const quantita = (a) => {
      $(".foglio", m).innerHTML = `<form class="stack" id="fq"><h2>${esc(a.n)}</h2><label>Quantità (grammi)<input name="g" inputmode="decimal" value="100" required></label>
      <div class="row wrap" style="gap:6px">${[50, 100, 150, 200, 250].map((g) => `<button type="button" class="chip" data-g="${g}">${g} g</button>`).join("")}</div>
      <p class="small mono" id="anteprima"></p><button class="btn primario pieno">Aggiungi</button><button type="button" class="btn pieno" data-chiudi>Annulla</button></form>`;
      const ant = () => { const g = Number($("[name=g]", m).value.replace(",", ".")) || 0; $("#anteprima", m).textContent = `${r0(a.kcal * g / 100)} kcal · proteine ${r1(a.p * g / 100)} g · carboidrati ${r1(a.cho * g / 100)} g · grassi ${r1(a.gr * g / 100)} g`; };
      $("[name=g]", m).oninput = ant; ant();
      $$("[data-g]", m).forEach((b) => (b.onclick = () => { $("[name=g]", m).value = b.dataset.g; ant(); }));
      $$("[data-chiudi]", m).forEach((b) => (b.onclick = chiudiModale));
      $("#fq", m).onsubmit = async (e) => {
        e.preventDefault(); const g = Number(e.target.g.value.replace(",", "."));
        if (!(g > 0 && g < 5000)) return avviso("Quantità non valida.");
        const ok = await prova(() => db.aggiungiAlimento({ data, pasto, alimento: a.id, grammi: g }));
        if (ok !== undefined) { chiudiModale(); dopo(); }
      };
    };
    $("#q", m).oninput = mostra; $("#q", m).onkeydown = (e) => { if (e.key === "Enter" && $("#q", m).value.trim().length >= 3) { e.preventDefault(); vaiOnline(); } }; mostra();
  });
}

// copia un pasto da un altro pasto di oggi o dallo stesso pasto di ieri (per chi vuole mangiare sempre le stesse cose)
async function copiaPasto(A, data, pasto, nome, lista, righe, ieri, dopo) {
  const righeIeri = (await prova(() => db.diario(ieri))) || [];
  const fonti = [];
  for (const [k, n] of lista) {
    const oggi = righe.filter((r) => r.pasto === k); if (k !== pasto && oggi.length) fonti.push({ t: `${n} di oggi`, r: oggi });
  }
  for (const [k, n] of lista) {
    const ie = righeIeri.filter((r) => r.pasto === k); if (ie.length) fonti.push({ t: `${n} di ieri`, r: ie });
  }
  const kc = (rr) => Math.round(rr.reduce((s, r) => s + (A.mappa.get(r.alimento)?.kcal || 0) * r.grammi / 100, 0));
  apriModale(`<div class="stack"><div class="row between"><h2>Copia in ${esc(nome)}</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  ${fonti.length ? `<ul class="lista">${fonti.map((f, i) => `<li><button class="row between" data-f="${i}" style="width:100%;background:none;border:0;color:inherit;text-align:left;padding:6px 0"><span><b>${esc(f.t)}</b><br><span class="xs muted">${f.r.map((r) => `${esc(A.mappa.get(r.alimento)?.n || r.alimento)} ${Math.round(r.grammi)} g`).join(" · ")}</span></span><span class="mono xs">${kc(f.r)} kcal</span></button></li>`).join("")}</ul>` : `<p class="small muted">Non ci sono ancora pasti da copiare: registra prima un pasto, poi potrai ripeterlo uguale.</p>`}</div>`, (m) => {
    $$("[data-f]", m).forEach((b) => (b.onclick = async () => {
      const f = fonti[+b.dataset.f];
      await prova(async () => { for (const r of f.r) await db.aggiungiAlimento({ data, pasto, alimento: r.alimento, grammi: r.grammi }); }, `${f.t} copiato in ${nome}.`);
      chiudiModale(); dopo();
    }));
  });
}

function vediPiano(el, data, piano, A, righe = [], PASTI = { lista: [] }) {
  const fonte = { nutrizionista: "Preparata da un nutrizionista", medico: "Preparata dal medico", propria: "Fatta da te", sconosciuta: "" }[piano.fonte] || "";
  apriModale(`<div class="stack"><div class="row between"><h2>${esc(piano.titolo)}</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  <span class="xs muted">${esc(fonte)}${fonte ? " · " : ""}caricata il ${new Date(piano.caricato).toLocaleDateString("it-CH")}</span>
  ${piano.varianti.map((v) => `${piano.varianti.length > 1 ? `<h3>${esc(v.nome)}</h3>` : ""}${v.pasti.map((p) => `<div class="stack-s"><div class="row between"><b class="small">${nomePasto(p.chiave)}</b><span class="mono xs muted">${p.ora || ""}</span></div><ul class="cibi">${p.alimenti.map((a) => `<li><span class="cibo-nome">${esc(A.mappa.get(a.id)?.n || a.orig)}</span><span class="mono cibo-val">${a.g} g</span><span></span></li>`).join("")}</ul></div>`).join("")}`).join("")}
  ${piano.note ? `<p class="xs muted"><b>Note:</b> ${esc(piano.note)}</p>` : ""}
  ${righe.length ? `<button class="btn pieno" id="da-giornata">Sostituisci con i pasti di questo giorno</button><span class="xs muted" style="margin-top:-6px">Utile se hai modificato la dieta nel diario e vuoi tenerla così da ora in poi.</span>` : ""}
  <div class="grid2"><a class="btn" href="#assistente" data-chiudi>Caricane un'altra</a><button class="btn pericolo" id="togli-piano">Elimina</button></div></div>`, (m) => {
    $("#da-giornata", m) && ($("#da-giornata", m).onclick = async () => {
      if (!(await conferma("La tua dieta diventa uguale ai pasti di questo giorno. Continuo?", "Sostituisci"))) return;
      const nuovo = pianoDaGiornata(righe, PASTI.lista.map(([k]) => k), A);
      const agg = { ...nuovo, titolo: piano.titolo, fonte: piano.fonte, note: piano.note };
      if (await prova(async () => { await salvaPiano(agg); if ((await db.voci() || []).some(eDieta)) await pastiNelCalendario(agg); }, "Dieta aggiornata con i pasti di questo giorno.")) { chiudiModale(); render(el, data); }
    });
    $("#togli-piano", m).onclick = async () => {
      if (!(await conferma("Elimino la tua dieta salvata? Il diario dei giorni passati resta.", "Elimina", true))) return;
      if (await prova(async () => { await togliDalCalendario(); await db.aggiornaProfilo({ dieta_personale: null }); }, "Dieta eliminata.")) { S.profilo = { ...S.profilo, dieta_personale: null }; }
      chiudiModale(); render(el, data);
    };
  });
}
