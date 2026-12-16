// Dieta personale: la persona carica una foto o un PDF della sua dieta, l'IA la trascrive,
// la persona controlla gli alimenti e decide se usarla nella sezione Dieta.
import * as db from "./db.js";
import { S, $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, oraCH } from "./ui.js";
import { alimenti, abbina, cerca, fabbisogno, hm, fmt } from "./nutrizione.js";

const BOZZA = "testo_dieta_bozza";
const FISSI = { colazione: "Colazione", pranzo: "Pranzo", cena: "Cena" };
export const nomePasto = (k) => FISSI[k] || (/^spuntino-(\d+)$/.test(k) ? `Spuntino ${k.split("-")[1]}` : "Spuntino");
export const leggiBozza = () => { try { return JSON.parse(sessionStorage.getItem(BOZZA) || "null"); } catch { return null; } };
const scriviBozza = (b) => { try { b ? sessionStorage.setItem(BOZZA, JSON.stringify(b)) : sessionStorage.removeItem(BOZZA); } catch {} };
const r0 = (x) => Math.round(x || 0);

// ---------- lettura del file sul telefono ----------
async function caricaImmagine(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    return disegna(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}
// ridimensiona a max 1600 px e comprime in JPEG (l'IA accetta file piccoli)
function disegna(sorgente, w, h, lato = 1600) {
  const k = Math.min(1, lato / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(sorgente, 0, 0, c.width, c.height);
  let q = 0.85, out = c.toDataURL("image/jpeg", q);
  while (out.length > 1_400_000 && q > 0.4) { q -= 0.15; out = c.toDataURL("image/jpeg", q); }
  return out;
}
async function leggiPdf(file) {
  const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let testo = "";
  for (let n = 1; n <= Math.min(doc.numPages, 12); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    testo += tc.items.map((it) => it.str + (it.hasEOL ? "\n" : " ")).join("") + "\n\n";
  }
  if (testo.replace(/\s/g, "").length >= 150) return { testo: testo.slice(0, 24000) };
  // PDF scansionato (solo immagini): mando le prime pagine come foto
  const immagini = [];
  for (let n = 1; n <= Math.min(doc.numPages, 3); n++) {
    const pg = await doc.getPage(n); const v0 = pg.getViewport({ scale: 1 });
    const v = pg.getViewport({ scale: Math.min(2.5, 1600 / Math.max(v0.width, v0.height)) });
    const c = document.createElement("canvas"); c.width = v.width; c.height = v.height;
    await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
    immagini.push(disegna(c, c.width, c.height));
  }
  return { immagini };
}

// ---------- dal JSON dell'IA alla bozza da controllare ----------
function inBozza(d, A, nomeFile) {
  const varianti = (d.varianti || []).slice(0, 7).map((v, vi) => {
    let sp = 0; const usati = new Set();
    const pasti = (v.pasti || []).slice(0, 10).map((p) => {
      let chiave = ["colazione", "pranzo", "cena"].includes(p.tipo) && !usati.has(p.tipo) ? p.tipo : `spuntino-${++sp}`;
      usati.add(chiave);
      return {
        chiave, ora: /^\d{1,2}:\d{2}$/.test(p.ora || "") ? p.ora.padStart(5, "0") : null,
        alimenti: (p.alimenti || []).slice(0, 20).map((a) => {
          const cand = abbina(A, a.nome, 6).map((x) => x.id);
          const g = +a.grammi > 0 && +a.grammi < 3000 ? Math.round(+a.grammi) : null;
          return { orig: String(a.testo || a.nome || "").slice(0, 120), nome: String(a.nome || "").slice(0, 80), g, cand, id: cand[0] || null };
        }),
      };
    }).filter((p) => p.alimenti.length);
    return { nome: String(v.nome || `Variante ${vi + 1}`).slice(0, 40), pasti };
  }).filter((v) => v.pasti.length);
  return { titolo: String(d.titolo || "La mia dieta").slice(0, 60), fonte: ["nutrizionista", "medico", "propria"].includes(d.fonte) ? d.fonte : "sconosciuta", note: String(d.note || "").slice(0, 300), file: nomeFile, varianti, scelta: 0 };
}

export function totali(pasti, A) {
  const t = { kcal: 0, p: 0, cho: 0, gr: 0 };
  for (const p of pasti) for (const a of p.alimenti) {
    const x = A.mappa.get(a.id); if (!x || !a.g) continue;
    for (const k in t) t[k] += (+x[k] || 0) * a.g / 100;
  }
  return t;
}

// ---------- caricamento: dal file alla revisione ----------
export async function carica(file, dopo) {
  if (!file) return;
  if (file.size > 25_000_000) return avviso("File troppo grande: massimo 25 MB.");
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!pdf && !file.type.startsWith("image/")) return avviso("Carica una foto o un PDF.");
  apriModale(`<div class="stack imp-attesa"><span class="chat-logo">${icona("documento", 26)}</span><h2>Leggo la tua dieta</h2><p class="small muted puntini" id="stato-imp">Preparo il documento</p><p class="xs muted">Il file non viene salvato: all'IA arriva solo il contenuto, e salviamo solo la dieta che confermi.</p></div>`);
  const stato = (t) => { const s = $("#stato-imp"); if (s) s.textContent = t; };
  try {
    const A = await alimenti();
    let corpo;
    if (pdf) {
      try { corpo = await leggiPdf(file); } catch (e) { console.error(e); throw new Error("Non riesco ad aprire questo PDF sul telefono: prova con una foto o uno screenshot della dieta."); }
    } else corpo = { immagini: [await caricaImmagine(file)] };
    stato(corpo.immagini ? "L'IA sta leggendo la foto" : "L'IA sta leggendo il testo");
    const r = await db.leggiDieta(corpo);
    const b = inBozza(r.dieta || {}, A, file.name);
    if (!b.varianti.length) throw new Error("Nel documento non ho trovato pasti: prova con una foto più nitida.");
    scriviBozza(b);
    revisione(dopo);
  } catch (e) {
    chiudiModale(); avviso(e.message || "Non sono riuscito a leggere la dieta.", 5000);
  }
}

// ---------- revisione: la persona controlla e decide ----------
export async function revisione(dopo) {
  const b = leggiBozza(); if (!b) return;
  const A = await alimenti();
  const f = fabbisogno(S.profilo || {});
  const v = b.varianti[b.scelta] || b.varianti[0];
  const t = totali(v.pasti, A);
  const daFare = v.pasti.flatMap((p) => p.alimenti).filter((a) => !a.id || !a.g).length;
  const opz = (a) => [...new Set([a.id, ...a.cand].filter(Boolean))].map((id) => `<option value="${id}" ${id === a.id ? "selected" : ""}>${esc(A.mappa.get(id)?.n || id)}</option>`).join("") || `<option value="">Nessuna corrispondenza: cerca</option>`;
  apriModale(`<div class="stack imp">
  <div class="row between"><h2>La tua dieta</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  <p class="xs muted">A sinistra c'è come è scritto nel documento, a destra l'alimento della banca dati svizzera usato per i calcoli. Correggi quello che non va.</p>
  ${b.varianti.length > 1 ? `<div class="scorri-x">${b.varianti.map((x, i) => `<button class="chip" data-var="${i}" aria-pressed="${i === b.scelta}">${esc(x.nome)}</button>`).join("")}</div>` : ""}
  <div class="imp-tot"><div><b class="mono">${r0(t.kcal)}</b><span>kcal</span></div><div><b class="mono">${r0(t.p)}</b><span>proteine</span></div><div><b class="mono">${r0(t.cho)}</b><span>carboidrati</span></div><div><b class="mono">${r0(t.gr)}</b><span>grassi</span></div></div>
  ${f ? `<p class="xs muted" style="margin-top:-6px">Per il tuo profilo l'app stima ${f.kcal} kcal e ${f.p} g di proteine: è solo un riferimento, la dieta resta tua.</p>` : ""}
  ${v.pasti.map((p, pi) => { const tp = totali([p], A); return `<section class="imp-pasto"><div class="row between"><b>${nomePasto(p.chiave)}</b><span class="mono xs muted">${p.ora ? p.ora + " · " : ""}${r0(tp.kcal)} kcal · P ${r0(tp.p)} g</span></div>
    ${p.alimenti.map((a, ai) => `<div class="imp-riga ${!a.id || !a.g ? "manca" : ""}">
      <span class="imp-orig">${esc(a.orig || a.nome)}</span>
      <div class="imp-campi"><select data-sel="${pi},${ai}" aria-label="Alimento per ${esc(a.orig || a.nome)}">${opz(a)}</select>
      <label class="imp-g"><input type="number" inputmode="decimal" min="1" max="3000" data-g="${pi},${ai}" value="${a.g ?? ""}" placeholder="?" aria-label="Grammi"><span>g</span></label>
      <button class="icona-btn" data-cerca="${pi},${ai}" aria-label="Cerca un altro alimento">${icona("cerca", 16)}</button>
      <button class="icona-btn" data-via="${pi},${ai}" aria-label="Togli">${icona("cestino", 16)}</button></div>
      <input type="search" class="imp-cerca" data-q="${pi},${ai}" placeholder="Cerca nella banca dati…" hidden></div>`).join("")}</section>`; }).join("")}
  ${b.note ? `<p class="xs muted"><b>Note del documento:</b> ${esc(b.note)}</p>` : ""}
  <label>Nome della dieta<input id="imp-tit" value="${esc(b.titolo)}" maxlength="60"></label>
  <label>Chi l'ha preparata<select id="imp-fonte">${[["nutrizionista", "Nutrizionista o dietista"], ["medico", "Medico"], ["propria", "Io"], ["sconosciuta", "Non so / altro"]].map(([k, n]) => `<option value="${k}" ${k === b.fonte ? "selected" : ""}>${n}</option>`).join("")}</select></label>
  ${daFare ? `<p class="small warn">${daFare === 1 ? "Un alimento ha" : `${daFare} alimenti hanno`} bisogno di un controllo (quantità o alimento mancante).</p>` : ""}
  <div class="barra-salva grid2"><button class="btn" id="imp-parere">Chiedi un parere</button><button class="btn primario" id="imp-usa">Usa questa dieta</button></div>
  <button class="btn testo xs" id="imp-scarta" style="align-self:center">Scarta questa dieta</button>
  </div>`, (m) => {
    const pos = (s) => s.split(",").map(Number);
    const salvaCampi = () => { b.titolo = $("#imp-tit", m).value.trim() || b.titolo; b.fonte = $("#imp-fonte", m).value; scriviBozza(b); };
    const ridisegna = () => { salvaCampi(); const y = m.querySelector(".foglio")?.scrollTop; revisione(dopo).then(() => { const f2 = $("#modale .foglio"); if (f2 && y) f2.scrollTop = y; }); };
    $$("[data-var]", m).forEach((x) => (x.onclick = () => { b.scelta = +x.dataset.var; ridisegna(); }));
    $$("[data-sel]", m).forEach((x) => (x.onchange = () => { const [pi, ai] = pos(x.dataset.sel); v.pasti[pi].alimenti[ai].id = x.value || null; ridisegna(); }));
    $$("[data-g]", m).forEach((x) => (x.onchange = () => { const [pi, ai] = pos(x.dataset.g); const g = Math.round(+x.value); v.pasti[pi].alimenti[ai].g = g > 0 && g < 3000 ? g : null; ridisegna(); }));
    $$("[data-via]", m).forEach((x) => (x.onclick = () => { const [pi, ai] = pos(x.dataset.via); v.pasti[pi].alimenti.splice(ai, 1); v.pasti = v.pasti.filter((p) => p.alimenti.length); ridisegna(); }));
    $$("[data-cerca]", m).forEach((x) => (x.onclick = () => { const q = $(`[data-q="${x.dataset.cerca}"]`, m); q.hidden = !q.hidden; if (!q.hidden) q.focus(); }));
    $$("[data-q]", m).forEach((x) => (x.onchange = () => {
      const [pi, ai] = pos(x.dataset.q); const a = v.pasti[pi].alimenti[ai];
      const trovati = (cerca(A, x.value).length ? cerca(A, x.value) : abbina(A, x.value)).slice(0, 8).map((y) => y.id);
      if (!trovati.length) return avviso("Nessun alimento trovato con questo nome.");
      a.cand = trovati; a.id = trovati[0]; ridisegna();
    }));
    $("#imp-tit", m).onchange = salvaCampi; $("#imp-fonte", m).onchange = salvaCampi;
    $("#imp-scarta", m).onclick = async () => { if (await conferma("Scarto la dieta caricata? Non viene salvato nulla.", "Scarta", true)) { scriviBozza(null); chiudiModale(); dopo?.("scartata"); } };
    $("#imp-parere", m).onclick = () => { salvaCampi(); chiudiModale(); dopo?.("parere", testoPerCoach(b, A)); };
    $("#imp-usa", m).onclick = async () => {
      salvaCampi();
      const manca = b.varianti.flatMap((x) => x.pasti.flatMap((p) => p.alimenti)).filter((a) => !a.id || !a.g).length;
      if (manca) return avviso(`Completa prima ${manca === 1 ? "l'alimento evidenziato" : `i ${manca} alimenti evidenziati`} (alimento e grammi), oppure toglili.`, 4000);
      if (S.profilo?.dieta_personale && !(await conferma("Hai già una dieta salvata. La sostituisco con questa?", "Sostituisci"))) return revisione(dopo);
      const piano = { v: 1, titolo: b.titolo, fonte: b.fonte, note: b.note, caricato: new Date().toISOString(), calendario: true,
        varianti: b.varianti.map((x) => ({ nome: x.nome, pasti: x.pasti.map((p) => ({ chiave: p.chiave, ora: p.ora, alimenti: p.alimenti.map((a) => ({ id: a.id, g: a.g, orig: a.orig })) })) })) };
      const ok = await prova(() => db.aggiornaProfilo({ dieta_personale: piano }));
      if (!ok) return;
      S.profilo = { ...(S.profilo || {}), dieta_personale: piano };
      scriviBozza(null);
      await prova(() => pastiNelCalendario(piano, true));
      chiudiModale(); avviso("Dieta salvata: i pasti sono nel calendario. Segnali con la spunta quando li mangi.", 4500);
      dopo?.("salvata");
    };
  });
}

// riassunto leggibile per il coach (nel messaggio e nel profilo)
export function testoPerCoach(piano, A, max = 2800) {
  const fonte = { nutrizionista: "preparata da un nutrizionista", medico: "preparata dal medico", propria: "fatta da me", sconosciuta: "fonte non indicata" }[piano.fonte] || "";
  const righe = [`"${piano.titolo}" (${fonte})`];
  for (const v of piano.varianti) {
    const t = totali(v.pasti, A);
    if (piano.varianti.length > 1) righe.push(`\n${v.nome}:`);
    for (const p of v.pasti) righe.push(`- ${nomePasto(p.chiave)}${p.ora ? ` (${p.ora})` : ""}: ${p.alimenti.map((a) => `${A.mappa.get(a.id)?.n || a.nome || a.orig} ${a.g ?? "?"} g`).join(", ")}`);
    righe.push(`Totale: ${r0(t.kcal)} kcal, proteine ${r0(t.p)} g, carboidrati ${r0(t.cho)} g, grassi ${r0(t.gr)} g`);
  }
  if (piano.note) righe.push(`Note: ${piano.note}`);
  return righe.join("\n").slice(0, max);
}

// ---------- uso nella sezione Dieta ----------
// variante del giorno: quella scelta a mano; altrimenti, se la dieta ha "allenamento" e "riposo", quella giusta in base alle schede
export function varianteDelGiorno(piano, data, schede) {
  let scelta = null; try { scelta = localStorage.getItem("testo_variante_" + data); } catch {}
  if (scelta != null && piano.varianti[+scelta]) return +scelta;
  if (piano.varianti.length > 1 && schede?.some((x) => db.giorniDi(x).length)) {
    const allena = schede.some((x) => db.giorniDi(x).includes(new Date(data + "T12:00:00").getDay()));
    const i = piano.varianti.findIndex((v) => (allena ? /allen|training|workout|\bon\b/i : /ripos|rest|\boff\b|libero/i).test(v.nome));
    if (i >= 0) return i;
  }
  return 0;
}
export const scegliVariante = (data, i) => { try { localStorage.setItem("testo_variante_" + data, String(i)); } catch {} };
export async function inserisciPasto(data, p) {
  for (const a of p.alimenti) await db.aggiungiAlimento({ data, pasto: p.chiave, alimento: a.id, grammi: a.g });
}

// ---------- dieta fissa nel calendario ----------
// Ogni pasto della dieta diventa una voce del calendario (orario modificabile). La dieta resta sempre uguale:
// le calorie "mangiate" del giorno sono i pasti spuntati nel calendario più gli extra aggiunti a mano.
function oraBase(chiave) {
  const p = S.profilo || {};
  const sveglia = hm(p.sveglia || "07:00"), pranzo = hm(p.pausa_pranzo || "12:30"), letto = hm(p.a_letto || "23:00");
  const allen = p.ora_allenamento ? hm(p.ora_allenamento) : null;
  const cena = allen && allen >= 16 * 60 && allen <= 20 * 60 ? allen + 120 : 19 * 60 + 30;
  const colazione = sveglia + 30;
  const n = +(chiave.match(/^spuntino-(\d+)$/)?.[1] || 0);
  if (chiave === "colazione") return fmt(colazione);
  if (chiave === "pranzo") return fmt(pranzo);
  if (chiave === "cena") return fmt(cena);
  return fmt(n === 1 ? (colazione + pranzo) / 2 : n === 2 ? (pranzo + cena) / 2 : Math.min(letto - 60, cena + 120 + (n - 3) * 60));
}
export const eDieta = (v) => /^dieta:\d+:/.test(String(v?.origine || ""));
export async function pastiNelCalendario(piano, chiediAltri = false) {
  const A = await alimenti();
  const voci = (await db.voci()) || [];
  let via = voci.filter(eDieta);
  const altri = voci.filter((v) => v.tipo === "pasto" && !eDieta(v));
  if (chiediAltri && altri.length && (await conferma(`Nel calendario hai già ${altri.length} pasti (es. dalla giornata tipo). Li sostituisco con quelli della tua dieta?`, "Sostituisci"))) via = via.concat(altri);
  for (const v of via) await db.eliminaVoce(v.id);
  // giorni: se la dieta ha "allenamento" e "riposo", ognuna va nei giorni giusti in base alle schede
  let assegna = [[0, [1, 2, 3, 4, 5, 6, 0]]];
  if (piano.varianti.length > 1) {
    const iA = piano.varianti.findIndex((v) => /allen|training|workout/i.test(v.nome)), iR = piano.varianti.findIndex((v) => /ripos|rest|\boff\b|libero/i.test(v.nome));
    const giorniAll = new Set(((await db.schede().catch(() => [])) || []).flatMap((x) => db.giorniDi(x)));
    if (iA >= 0 && iR >= 0 && giorniAll.size) assegna = [[iA, [...giorniAll]], [iR, [1, 2, 3, 4, 5, 6, 0].filter((g) => !giorniAll.has(g))]];
  }
  for (const [vi, giorni] of assegna) for (const p of piano.varianti[vi].pasti) {
    await db.aggiungiVoce({ titolo: nomePasto(p.chiave), ora: p.ora || oraBase(p.chiave), tipo: "pasto", giorni, promemoria: true, anticipo_min: 0, origine: `dieta:${vi}:${p.chiave}`,
      dettaglio: p.alimenti.map((a) => `${A.mappa.get(a.id)?.n?.split(",")[0] || a.orig} ${a.g} g`).join(" · ").slice(0, 300) });
  }
}
export async function togliDalCalendario() {
  for (const v of ((await db.voci()) || []).filter(eDieta)) await db.eliminaVoce(v.id);
}
// la spunta su una voce del calendario. Le spunte sulla stessa voce vengono eseguite una dopo l'altra:
// metti e togli subito = non conta niente. Il diario non viene toccato: i pasti spuntati si contano a parte.
const coda = new Map();
export function spunta(voce, data, fatto) {
  const k = voce.id + data;
  const prima = coda.get(k) || Promise.resolve();
  const dopo = prima.catch(() => {}).then(async () => { await db.segnaFatto(voce.id, data, fatto); return eDieta(voce); });
  coda.set(k, dopo);
  return dopo;
}
// il pasto della dieta collegato a una voce del calendario
export function pastoDaVoce(voce, piano = S.profilo?.dieta_personale) {
  const m = String(voce?.origine || "").match(/^dieta:(\d+):(.+)$/); if (!m) return null;
  return piano?.varianti?.[+m[1]]?.pasti.find((x) => x.chiave === m[2]) || null;
}
// Le versioni precedenti copiavano nel diario gli alimenti dei pasti spuntati: quelle copie non vanno contate due volte.
const PRIMA_DEL_NUOVO_SISTEMA = "2026-12-16T18:00:00Z";
export function eCopiaVecchia(r, piano = S.profilo?.dieta_personale) {
  if (!piano || !r.creato || r.creato >= PRIMA_DEL_NUOVO_SISTEMA) return false;
  return (piano.varianti || []).some((v) => v.pasti.some((p) => p.chiave === r.pasto && p.alimenti.some((a) => a.id === r.alimento)));
}
// cosa è stato mangiato in un giorno: pasti della dieta spuntati nel calendario + alimenti aggiunti a mano
export function righeMangiate(data, diario, voci, fatti, piano = S.profilo?.dieta_personale) {
  const fattiSet = new Set((fatti || []).filter((f) => f.data === data).map((f) => f.voce_id));
  const g = new Date(data + "T12:00:00").getDay();
  const out = [];
  if (piano) for (const v of voci || []) {
    if (!eDieta(v) || !fattiSet.has(v.id) || !(v.giorni || []).includes(g)) continue;
    const p = pastoDaVoce(v, piano); if (!p) continue;
    for (const a of p.alimenti) if (a.id && a.g) out.push({ pasto: p.chiave, alimento: a.id, grammi: a.g, dalPiano: true });
  }
  for (const r of diario || []) if (!eCopiaVecchia(r, piano)) out.push(r);
  return out;
}
export async function salvaPiano(piano) {
  await db.aggiornaProfilo({ dieta_personale: piano });
  S.profilo = { ...(S.profilo || {}), dieta_personale: piano };
}
// trasforma i pasti di un giorno del diario nella dieta fissa
export function pianoDaGiornata(righe, ordine, A) {
  const pasti = ordine.map((k) => ({ chiave: k, ora: null, alimenti: righe.filter((r) => r.pasto === k).map((r) => ({ id: r.alimento, g: Math.round(r.grammi), orig: A.mappa.get(r.alimento)?.n || r.alimento })) })).filter((p) => p.alimenti.length);
  return { v: 1, titolo: "La mia dieta fissa", fonte: "propria", note: "", caricato: new Date().toISOString(), calendario: true, varianti: [{ nome: "Tutti i giorni", pasti }] };
}
