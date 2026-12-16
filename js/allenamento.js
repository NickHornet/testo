import * as db from "./db.js";
import { S, $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, imgEs, oraCH, GIORNI_L, ORDINE_GIORNI } from "./ui.js";
import { NOMI } from "./corpo.js";
import { giorniAllenamento } from "./nutrizione.js";

const es = (id) => S.mappaEs.get(id) || { id, n: id, p: [], s: [], img: [], i: [], r: 90 };
const RECUPERI = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const fmtRec = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min` : `${s} s`);
const recDi = (e) => +e.recupero || es(e.id).r || 90;
const fmtBreve = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}s`);
const selRec = (attr, val) => `<select ${attr} aria-label="Recupero">${RECUPERI.map((r) => `<option value="${r}" ${+val === r ? "selected" : ""}>${fmtBreve(r)}</option>`).join("")}</select>`;
const R = (id, serie, rip, recupero) => ({ id, serie, ripetizioni: rip, ...(recupero ? { recupero } : {}) });
const PARTENZA = {
  fb: [
    { nome: "Full body A", esercizi: [R("Barbell_Squat", 3, "6-8"), R("Barbell_Bench_Press_-_Medium_Grip", 3, "6-8"), R("Bent_Over_Barbell_Row", 3, "8-10"), R("Seated_Dumbbell_Press", 2, "8-12"), R("Lying_Leg_Curls", 2, "10-12"), R("Cable_Crunch", 2, "10-15")] },
    { nome: "Full body B", esercizi: [R("Romanian_Deadlift", 3, "6-8"), R("Incline_Dumbbell_Press", 3, "8-10"), R("Wide-Grip_Lat_Pulldown", 3, "8-12"), R("Dumbbell_Lunges", 2, "10-12"), R("Side_Lateral_Raise", 3, "12-15"), R("Hammer_Curls", 2, "10-12")] },
  ],
  ul: [
    { nome: "Upper A", esercizi: [R("Barbell_Bench_Press_-_Medium_Grip", 3, "6-8"), R("Bent_Over_Barbell_Row", 3, "6-8"), R("Seated_Dumbbell_Press", 3, "8-10"), R("Wide-Grip_Lat_Pulldown", 3, "8-12"), R("Barbell_Curl", 2, "8-12"), R("Triceps_Pushdown_-_Rope_Attachment", 2, "10-12")] },
    { nome: "Lower A", esercizi: [R("Barbell_Squat", 3, "6-8"), R("Romanian_Deadlift", 3, "8-10"), R("Leg_Press", 2, "10-12"), R("Lying_Leg_Curls", 2, "10-12"), R("Standing_Calf_Raises", 3, "10-15"), R("Hanging_Leg_Raise", 2, "10-15")] },
    { nome: "Upper B", esercizi: [R("Incline_Dumbbell_Press", 3, "8-10"), R("Seated_Cable_Rows", 3, "8-12"), R("Pullups", 3, "6-10"), R("Side_Lateral_Raise", 3, "12-15"), R("Hammer_Curls", 2, "10-12"), R("EZ-Bar_Skullcrusher", 2, "10-12")] },
    { nome: "Lower B", esercizi: [R("Barbell_Deadlift", 3, "5-6"), R("Bodyweight_Walking_Lunge", 3, "10-12"), R("Leg_Extensions", 3, "12-15"), R("Seated_Leg_Curl", 3, "10-12"), R("Barbell_Hip_Thrust", 3, "8-12"), R("Seated_Calf_Raise", 3, "12-15")] },
  ],
  ppl: [
    { nome: "Push", esercizi: [R("Barbell_Bench_Press_-_Medium_Grip", 3, "6-8"), R("Incline_Dumbbell_Press", 3, "8-10"), R("Seated_Dumbbell_Press", 3, "8-10"), R("Side_Lateral_Raise", 3, "12-15"), R("Triceps_Pushdown_-_Rope_Attachment", 3, "10-12")] },
    { nome: "Pull", esercizi: [R("Pullups", 3, "6-10"), R("Bent_Over_Barbell_Row", 3, "6-8"), R("Seated_Cable_Rows", 3, "10-12"), R("Face_Pull", 3, "12-15"), R("Barbell_Curl", 3, "8-12")] },
    { nome: "Legs", esercizi: [R("Barbell_Squat", 3, "6-8"), R("Romanian_Deadlift", 3, "8-10"), R("Leg_Press", 3, "10-12"), R("Lying_Leg_Curls", 3, "10-12"), R("Standing_Calf_Raises", 3, "10-15")] },
    { nome: "Upper", esercizi: [R("Incline_Dumbbell_Press", 3, "8-10"), R("Wide-Grip_Lat_Pulldown", 3, "8-12"), R("Arnold_Dumbbell_Press", 3, "8-12"), R("One-Arm_Dumbbell_Row", 3, "8-12"), R("Hammer_Curls", 2, "10-12"), R("EZ-Bar_Skullcrusher", 2, "10-12")] },
    { nome: "Lower", esercizi: [R("Front_Barbell_Squat", 3, "6-8"), R("Barbell_Hip_Thrust", 3, "8-12"), R("Bodyweight_Walking_Lunge", 3, "10-12"), R("Leg_Extensions", 3, "12-15"), R("Seated_Calf_Raise", 3, "12-15")] },
  ],
};
// schede di partenza per chi non fa bodybuilding
const ALTRE = {
  calisthenics: {
    pochi: [
      { nome: "Corpo libero A", esercizi: [R("Pullups", 4, "4-8", 150), R("Pushups", 4, "8-15", 90), R("Bodyweight_Squat", 3, "15-25", 90), R("Inverted_Row", 3, "8-12", 90), R("Dips_-_Chest_Version", 3, "6-12", 120), R("Hanging_Leg_Raise", 3, "8-12", 60)] },
      { nome: "Corpo libero B", esercizi: [R("Chin-Up", 4, "4-8", 150), R("Push-Ups_With_Feet_Elevated", 3, "8-12", 90), R("Split_Squats", 3, "8-12", 90), R("Handstand_Push-Ups", 3, "3-8", 150), R("Single_Leg_Glute_Bridge", 3, "10-15", 60), R("Plank", 3, "30-60 s", 60)] },
    ],
    tanti: [
      { nome: "Spinta (corpo libero)", esercizi: [R("Pushups", 4, "8-15", 90), R("Dips_-_Chest_Version", 4, "6-12", 120), R("Handstand_Push-Ups", 3, "3-8", 150), R("Push-Ups_-_Close_Triceps_Position", 3, "8-15", 90), R("Plank", 3, "30-60 s", 60)] },
      { nome: "Tirata (corpo libero)", esercizi: [R("Pullups", 4, "4-8", 150), R("Chin-Up", 3, "5-10", 120), R("Inverted_Row", 3, "8-12", 90), R("Hanging_Leg_Raise", 3, "8-12", 60)] },
      { nome: "Gambe (corpo libero)", esercizi: [R("Bodyweight_Squat", 3, "15-25", 90), R("Split_Squats", 3, "8-12", 90), R("Freehand_Jump_Squat", 3, "6-8", 120), R("Natural_Glute_Ham_Raise", 3, "3-8", 120), R("Single_Leg_Glute_Bridge", 3, "10-15", 60), R("Calf_Raise_On_A_Dumbbell", 3, "12-20", 60)] },
    ],
  },
  powerlifting: {
    pochi: [
      { nome: "Forza A (squat, panca)", esercizi: [R("Barbell_Squat", 4, "3-5", 240), R("Barbell_Bench_Press_-_Medium_Grip", 4, "3-5", 240), R("Bent_Over_Barbell_Row", 3, "6-8", 150), R("Lying_Leg_Curls", 2, "8-12", 90)] },
      { nome: "Forza B (stacco, panca)", esercizi: [R("Barbell_Deadlift", 3, "3-5", 240), R("Close-Grip_Barbell_Bench_Press", 3, "5-6", 180), R("Front_Barbell_Squat", 3, "5", 180), R("Pullups", 3, "6-8", 120), R("Plank", 3, "30-45 s", 60)] },
    ],
    tanti: [
      { nome: "Squat pesante", esercizi: [R("Barbell_Squat", 5, "3-5", 240), R("Romanian_Deadlift", 3, "6-8", 150), R("Leg_Press", 2, "8-10", 120), R("Hanging_Leg_Raise", 3, "8-12", 60)] },
      { nome: "Panca pesante", esercizi: [R("Barbell_Bench_Press_-_Medium_Grip", 5, "3-5", 240), R("Barbell_Shoulder_Press", 3, "5-8", 150), R("Bent_Over_Barbell_Row", 3, "6-8", 150), R("Triceps_Pushdown_-_Rope_Attachment", 3, "10-12", 90)] },
      { nome: "Stacco pesante", esercizi: [R("Barbell_Deadlift", 4, "2-4", 240), R("Front_Barbell_Squat", 3, "4-6", 180), R("Good_Morning", 3, "6-8", 120), R("Pullups", 3, "6-8", 120)] },
      { nome: "Panca volume", esercizi: [R("Close-Grip_Barbell_Bench_Press", 4, "5-6", 180), R("Incline_Dumbbell_Press", 3, "8-10", 120), R("Seated_Cable_Rows", 3, "8-12", 90), R("Barbell_Curl", 2, "8-12", 90)] },
    ],
  },
  pesistica: {
    pochi: [
      { nome: "Strappo", esercizi: [R("Power_Snatch", 5, "2-3", 180), R("Snatch_Pull", 3, "3", 180), R("Overhead_Squat", 3, "3-5", 150), R("Front_Barbell_Squat", 4, "3-5", 180)] },
      { nome: "Slancio", esercizi: [R("Power_Clean", 5, "2-3", 180), R("Push_Press", 4, "3-5", 180), R("Barbell_Squat", 4, "3-5", 180), R("Romanian_Deadlift", 3, "5-6", 150), R("Pullups", 3, "6-8", 120)] },
    ],
  },
};
async function creaPartenza() {
  const n = +S.profilo?.allenamenti_sett || 3;
  const giorni = giorniAllenamento(n);
  const st = ALTRE[S.profilo?.stile];
  const base = st ? (n <= 3 || !st.tanti ? st.pochi : st.tanti) : n <= 3 ? PARTENZA.fb : n === 4 ? PARTENZA.ul : PARTENZA.ppl;
  await prova(async () => { for (let i = 0; i < giorni.length; i++) { const b = base[i % base.length]; const r = await db.salvaScheda({ nome: b.nome, giorni: [giorni[i]], esercizi: b.esercizi }); await schedaNelCalendario(r); } }, "Schede di partenza create, anche nel calendario.");
}

const sessioneCorrente = () => { try { return JSON.parse(localStorage.getItem("testo_sessione") || "null"); } catch { return null; } };
const salvaCorrente = (s) => (s ? localStorage.setItem("testo_sessione", JSON.stringify(s)) : localStorage.removeItem("testo_sessione"));

// ---------- utilità per le schermate ----------
const serieTot = (sc) => sc.esercizi.reduce((t, e) => t + (+e.serie || 3), 0);
const durataMin = (sc) => Math.max(10, Math.round(sc.esercizi.reduce((t, e) => t + (+e.serie || 3) * (40 + recDi(e)), 0) / 60));
const muscoliDi = (sc, n = 4) => { const c = {}; sc.esercizi.forEach((e) => es(e.id).p.forEach((m) => (c[m] = (c[m] || 0) + (+e.serie || 3)))); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n).map(([m]) => NOMI[m]); };
const tonn = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}t` : `${Math.round(v)}kg`);
const pollici = (sc, n = 4) => `<div class="pollici">${sc.esercizi.slice(0, n).map((e) => es(e.id).img?.[0] ? imgEs(es(e.id).img[0], "pollice", es(e.id).n) : `<span class="pollice"></span>`).join("")}${sc.esercizi.length > n ? `<span class="pollice piu">+${sc.esercizi.length - n}</span>` : ""}</div>`;
const GIORNO3 = (g) => (g == null ? "—" : GIORNI_L[g].slice(0, 3));
const { giorniDi } = db;
const distanza = (s, oggi) => { const g = giorniDi(s); return g.length ? Math.min(...g.map((x) => (x - oggi + 7) % 7)) : 99; };

// ---------- schede nel calendario ----------
// Ogni scheda con dei giorni ha una voce "allenamento" nel calendario (origine scheda:<id>), negli stessi giorni.
// Le voci "Allenamento" generiche (giornata tipo, coach) negli stessi giorni vengono sostituite. L'orario scelto nel calendario resta.
export async function schedaNelCalendario(s, voci) {
  voci = voci || (await db.voci()) || [];
  const g = giorniDi(s);
  const mia = voci.find((v) => v.origine === "scheda:" + s.id);
  let ora = mia?.ora || S.profilo?.ora_allenamento || "18:00";
  if (g.length) for (const v of voci.filter((v) => v.tipo === "allenamento" && !String(v.origine || "").startsWith("scheda:"))) {
    const resto = (v.giorni || []).filter((x) => !g.includes(x));
    if (resto.length === (v.giorni || []).length) continue;
    if (!mia) ora = v.ora;
    resto.length ? await db.modificaVoce(v.id, { giorni: resto }) : await db.eliminaVoce(v.id);
  }
  if (!g.length) { if (mia) await db.eliminaVoce(mia.id); return; }
  const dati = { titolo: String(s.nome).slice(0, 80), tipo: "allenamento", giorni: g, dettaglio: `${(s.esercizi || []).length} esercizi · ~${durataMin(s)} min`, origine: "scheda:" + s.id };
  if (mia) await db.modificaVoce(mia.id, dati);
  else await db.aggiungiVoce({ ...dati, ora, promemoria: true, anticipo_min: 30 });
}
export async function togliSchedaDalCalendario(id) {
  for (const v of ((await db.voci()) || []).filter((v) => v.origine === "scheda:" + id)) await db.eliminaVoce(v.id);
}
// una volta per telefono: mette nel calendario le schede salvate prima di questa versione
export async function sincronizzaSchede() {
  try { if (localStorage.getItem("testo_schede_cal")) return; } catch { return; }
  try {
    const [schede, voci] = await Promise.all([db.schede(), db.voci()]);
    for (const s of schede || []) if (giorniDi(s).length && !(voci || []).some((v) => v.origine === "scheda:" + s.id)) await schedaNelCalendario(s, (await db.voci()) || []);
    localStorage.setItem("testo_schede_cal", "1");
  } catch (e) { console.error(e); }
}

export async function render(el, param) {
  if (param?.startsWith("s-")) return storico(el, param.slice(2));
  if (param) return editor(el, param);
  el.innerHTML = `<main class="stack"><div class="scheletro" style="height:240px"></div><div class="scheletro" style="height:120px"></div><div class="scheletro" style="height:120px"></div></main>`;
  const ch = oraCH();
  const lun = new Date(ch.data); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7)); lun.setHours(0, 0, 0, 0);
  const da = new Date(lun.getTime() - 35 * 864e5).toISOString();
  const [schede, recenti, serie] = await Promise.all([prova(() => db.schede()), prova(() => db.sessioniRecenti(20)), prova(() => db.serieDal(da))]);
  const perSess = {};
  for (const r of serie || []) { const x = (perSess[r.sessione_id] ||= { n: 0, v: 0, es: new Set() }); x.n++; x.v += (+r.kg || 0) * (+r.ripetizioni || 0); x.es.add(r.esercizio); }
  const dI = (r) => new Date(r.inizio || r.creato);
  const sett = (recenti || []).filter((r) => dI(r) >= lun);
  const serieSett = (serie || []).filter((r) => new Date(r.creato) >= lun);
  const obiettivo = +S.profilo?.allenamenti_sett || 3;
  const inCorso = sessioneCorrente();
  const rango = (x) => (giorniDi(x).length ? ORDINE_GIORNI.indexOf(giorniDi(x)[0]) : 99);
  const ord = [...(schede || [])].sort((a, b) => rango(a) - rango(b));
  const oggiFatto = sett.some((r) => dI(r).toDateString() === ch.data.toDateString());
  const diOggi = ord.find((x) => giorniDi(x).includes(ch.giorno));
  const prossima = diOggi || ord.filter((x) => giorniDi(x).length).sort((a, b) => distanza(a, ch.giorno) - distanza(b, ch.giorno))[0] || ord[0];
  const giornoProssima = prossima ? (giorniDi(prossima).includes(ch.giorno) ? ch.giorno : giorniDi(prossima).sort((a, b) => ((a - ch.giorno + 7) % 7) - ((b - ch.giorno + 7) % 7))[0]) : null;

  let hero = "";
  if (inCorso) {
    const min = Math.round((Date.now() - inCorso.inizio) / 60000);
    hero = `<a class="hero" href="#sessione"><span class="etichetta">In corso · ${min} min</span><h2 class="hero-tit">${esc(inCorso.nome)}</h2>${pollici(inCorso, 4)}<span class="btn primario pieno grande">${icona("allenamento", 18)} Riprendi</span></a>`;
  } else if (prossima) {
    const quando = giornoProssima === ch.giorno ? (oggiFatto ? "Fatto oggi · puoi ripeterla" : "Oggi") : giornoProssima != null ? `Prossima · ${GIORNI_L[giornoProssima].toLowerCase()}` : "Pronta";
    hero = `<section class="hero"><span class="etichetta">${quando}</span><h2 class="hero-tit">${esc(prossima.nome)}</h2>
      <div class="row wrap" style="gap:6px">${muscoliDi(prossima).map((m) => `<span class="tag">${m}</span>`).join("")}</div>
      ${pollici(prossima, 4)}
      <div class="hero-dati"><div><b>${prossima.esercizi.length}</b><span>esercizi</span></div><div><b>${serieTot(prossima)}</b><span>serie</span></div><div><b>~${durataMin(prossima)}'</b><span>durata</span></div></div>
      <button class="btn primario pieno grande" data-inizia="${prossima.id}">${icona("allenamento", 18)} Inizia ${esc(prossima.nome)}</button></section>`;
  }

  el.innerHTML = `<main class="stack">
  <header class="head"><div class="stack-s" style="gap:4px"><h1>Allenamento</h1><span class="etichetta">Settimana · ${sett.length}/${obiettivo} sedute · ${serieSett.length} serie · ${tonn(serieSett.reduce((t, r) => t + (+r.kg || 0) * (+r.ripetizioni || 0), 0))}</span></div><button class="btn piccolo" id="libreria">${icona("cerca", 16)} Esercizi</button></header>
  ${hero}
  <section class="stack-s"><div class="row between"><h3>Le tue schede</h3><span class="xs muted">${ord.length}</span></div>
  ${ord.length ? `<div class="stack-s">${ord.map((x) => { const gx = giorniDi(x), oggiX = gx.includes(ch.giorno); return `<article class="scheda ${oggiX ? "oggi" : ""}">
    <a class="scheda-giorno ${gx.length > 1 ? "piu-giorni" : ""}" href="#allenamento/${x.id}" aria-label="Modifica ${esc(x.nome)}">${gx.length ? gx.map((g) => `<b class="${g === ch.giorno ? "red" : ""}">${GIORNO3(g)}</b>`).join("") : `<b>—</b>`}${oggiX ? "<i>oggi</i>" : ""}</a>
    <a class="scheda-corpo" href="#allenamento/${x.id}"><b>${esc(x.nome)}</b><span>${muscoliDi(x, 3).join(" · ") || "Nessun esercizio"}</span><span class="mono">${x.esercizi.length} es · ${serieTot(x)} serie · ~${durataMin(x)}'</span></a>
    <button class="scheda-via" data-inizia="${x.id}" aria-label="Inizia ${esc(x.nome)}">${icona("allenamento", 18)}<span>Inizia</span></button></article>`; }).join("")}</div>`
    : `<div class="card stack-s"><p class="small">Non hai ancora schede. Posso crearne di partenza in base al tuo profilo (${S.profilo?.allenamenti_sett || 3} allenamenti a settimana), oppure chiedile all'assistente.</p><button class="btn primario pieno" id="partenza">Crea schede di partenza</button><a class="btn pieno" href="#assistente">Chiedi all'assistente</a></div>`}
  <div class="grid2"><a class="btn" href="#allenamento/nuova">${icona("piu", 16)} Nuova scheda</a><button class="btn" id="libero">Allenamento libero</button></div></section>
  ${(recenti || []).length ? `<section class="stack-s"><h3>Storico</h3><div class="stack-s">${recenti.map((r) => { const d = dI(r), x = perSess[r.id], min = r.fine ? Math.round((new Date(r.fine) - d) / 60000) : null; return `<a class="storia" href="#allenamento/s-${r.id}"><span class="storia-data"><b>${d.getDate()}</b><i>${d.toLocaleDateString("it-CH", { month: "short" })}</i></span><span class="storia-corpo"><b>${esc(r.nome || "Allenamento")}</b><span class="mono">${x ? `${x.es.size} es · ${x.n} serie · ${tonn(x.v)}` : "nessuna serie"}${min != null ? ` · ${min}'` : " · non chiuso"}</span></span><span class="storia-freccia">›</span></a>`; }).join("")}</div></section>` : ""}
  </main>`;
  $$("[data-inizia]", el).forEach((b) => (b.onclick = () => inizia((schede || []).find((x) => x.id === b.dataset.inizia))));
  $("#partenza") && ($("#partenza").onclick = async () => { await creaPartenza(); render(el); });
  $("#libero").onclick = () => inizia({ id: null, nome: "Allenamento libero", esercizi: [] });
  $("#libreria").onclick = () => scegliEsercizio(null, null);
}

export async function inizia(scheda) {
  if (sessioneCorrente()) { location.hash = "#sessione"; return; }
  const s = await prova(() => db.iniziaSessione({ scheda_id: scheda.id, nome: scheda.nome }));
  if (!s) return;
  salvaCorrente({ id: s.id, nome: scheda.nome, esercizi: scheda.esercizi.map((e) => ({ ...e })), inizio: Date.now() });
  location.hash = "#sessione";
}

// ---------- sessione in corso ----------
let timer = null, orologio = null;
const aperti = new Set(), chiusi = new Set();
export async function sessione(el) {
  const s = sessioneCorrente();
  if (!s) { location.hash = "#allenamento"; return; }
  if (!el.querySelector(".sessione")) el.innerHTML = `<main class="stack"><div class="scheletro" style="height:120px"></div><div class="scheletro" style="height:300px"></div></main>`;
  const fatte = (await prova(() => db.serieDellaSessione(s.id))) || [];
  const precedenti = {};
  await Promise.all(s.esercizi.map(async (e) => { precedenti[e.id] = (await prova(() => db.ultimaVolta(e.id, s.id))) || []; }));
  const totPrev = s.esercizi.reduce((t, e) => t + (+e.serie || 3), 0);
  const totFatte = fatte.length;
  const volume = fatte.reduce((t, r) => t + (+r.kg || 0) * (+r.ripetizioni || 0), 0);
  let corrente = -1;
  const blocchi = s.esercizi.map((e, i) => {
    const x = es(e.id);
    const mie = fatte.filter((f) => f.esercizio === e.id).sort((a, b) => a.numero - b.numero);
    const prec = precedenti[e.id];
    const n = Math.max(+e.serie || 3, mie.length);
    const finito = mie.length >= n;
    if (!finito && corrente < 0) corrente = i;
    const aperto = aperti.has(e.id) || (!chiusi.has(e.id) && i === corrente);
    const righe = [];
    for (let k = 1; k <= n; k++) {
      const f = mie.find((m) => m.numero === k);
      const p = prec.find((m) => m.numero === k) || prec[prec.length - 1];
      righe.push(`<div class="serie-riga ${f ? "fatta" : ""}" data-es="${esc(e.id)}" data-n="${k}"><span class="serie-n">${k}</span>
        <input inputmode="decimal" aria-label="Kg serie ${k}" placeholder="${p?.kg ?? "kg"}" value="${f?.kg ?? ""}" ${f ? "disabled" : ""} data-kg>
        <input inputmode="numeric" aria-label="Ripetizioni serie ${k}" placeholder="${p?.ripetizioni ?? (String(e.ripetizioni || "rip").split("-")[0])}" value="${f?.ripetizioni ?? ""}" ${f ? "disabled" : ""} data-rip>
        <button class="spunta" aria-pressed="${!!f}" aria-label="Serie ${k} fatta" data-id="${f?.id || ""}">${icona("spunta", 18)}</button></div>`);
    }
    return `<section class="es-blocco ${finito ? "finito" : ""} ${i === corrente ? "attuale" : ""} ${aperto ? "aperto" : ""}" data-blocco="${esc(e.id)}">
      <button class="es-testa" data-apri="${esc(e.id)}" aria-expanded="${aperto}">
        <span class="es-num">${String(i + 1).padStart(2, "0")}</span>
        ${x.img?.[0] ? imgEs(x.img[0], "es-foto", x.n) : `<span class="es-foto"></span>`}
        <span class="es-nome"><b>${esc(x.n)}</b><span class="mono">${mie.length}/${n} serie · ${esc(e.ripetizioni || "8-12")} rip · rec ${fmtRec(recDi(e)).replace(" min", "'")}</span></span>
        <span class="es-stato">${finito ? icona("spunta", 18) : `<i style="--p:${(mie.length / n) * 100}%"></i>`}</span>
      </button>
      <div class="es-dentro">
        <p class="es-prec">${prec.length ? `Ultima volta <b class="mono">${prec.map((p) => `${p.kg ?? "–"}×${p.ripetizioni ?? "–"}`).join("  ")}</b>` : "Prima volta: scegli un peso con cui arrivi a 1-3 ripetizioni dal cedimento."}</p>
        <div class="serie-riga intest"><span>#</span><span>kg</span><span>rip</span><span></span></div>${righe.join("")}
        <div class="es-azioni"><button class="btn piccolo" data-aggiungi="${i}">${icona("piu", 14)} Serie</button>
          <label class="rec-sel">Recupero ${selRec(`data-rec="${i}"`, recDi(e))}</label>
          <button class="btn testo xs" data-info="${esc(e.id)}">Come si fa</button><button class="btn testo xs" data-togli="${i}" aria-label="Togli esercizio">${icona("cestino", 16)}</button></div>
      </div></section>`;
  }).join("");
  el.innerHTML = `<main class="stack sessione">
  <header class="sess-testa"><div class="row between"><div><span class="etichetta">In corso</span><h1>${esc(s.nome)}</h1></div><span class="sess-orologio mono" id="orologio">00:00</span></div>
    <div class="sess-dati"><span><b class="mono">${totFatte}</b>/${totPrev} serie</span><span><b class="mono">${tonn(volume)}</b> volume</span><span><b class="mono">${s.esercizi.length}</b> esercizi</span></div>
    <div class="barra"><span style="width:${totPrev ? Math.min(100, (totFatte / totPrev) * 100) : 0}%"></span></div></header>
  ${blocchi || `<p class="muted small">Aggiungi il primo esercizio.</p>`}
  <button class="btn pieno" id="agg">${icona("piu", 16)} Aggiungi esercizio</button>
  <div class="grid2"><button class="btn pericolo" id="annulla">Annulla</button><button class="btn primario" id="fine">Termina</button></div></main>`;
  clearInterval(orologio);
  const tic = () => { const o = $("#orologio"); if (!o) return clearInterval(orologio); const t = Math.floor((Date.now() - s.inizio) / 1000); o.textContent = `${t >= 3600 ? Math.floor(t / 3600) + ":" : ""}${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  tic(); orologio = setInterval(tic, 1000);
  $$("[data-apri]", el).forEach((b) => (b.onclick = () => { const id = b.dataset.apri, blk = b.closest(".es-blocco"); const ora = !blk.classList.contains("aperto"); blk.classList.toggle("aperto", ora); b.setAttribute("aria-expanded", ora); if (ora) { aperti.add(id); chiusi.delete(id); } else { aperti.delete(id); chiusi.add(id); } }));
  $$("[data-info]", el).forEach((b) => (b.onclick = () => dettaglio(b.dataset.info)));
  $$("[data-aggiungi]", el).forEach((b) => (b.onclick = () => { s.esercizi[+b.dataset.aggiungi].serie = (+s.esercizi[+b.dataset.aggiungi].serie || 3) + 1; salvaCorrente(s); sessione(el); }));
  $$("[data-rec]", el).forEach((sel) => (sel.onchange = () => { s.esercizi[+sel.dataset.rec].recupero = +sel.value; salvaCorrente(s); avviso("Recupero aggiornato."); }));
  $$("[data-togli]", el).forEach((b) => (b.onclick = async () => { if (!(await conferma("Tolgo questo esercizio dall'allenamento di oggi?", "Togli", true))) return; s.esercizi.splice(+b.dataset.togli, 1); salvaCorrente(s); sessione(el); }));
  $("#agg").onclick = () => scegliEsercizio(null, (id) => { s.esercizi.push({ id, serie: 3, ripetizioni: "8-12", recupero: es(id).r }); aperti.add(id); salvaCorrente(s); chiudiModale(); sessione(el); });
  $$(".serie-riga .spunta", el).forEach((b) => (b.onclick = async () => {
    const riga = b.closest(".serie-riga");
    if (b.getAttribute("aria-pressed") === "true") { await prova(() => db.eliminaSerie(b.dataset.id)); return sessione(el); }
    const kgI = $("[data-kg]", riga), ripI = $("[data-rip]", riga);
    const kg = kgI.value !== "" ? Number(kgI.value.replace(",", ".")) : kgI.placeholder !== "kg" ? Number(kgI.placeholder) : null;
    const rip = ripI.value !== "" ? parseInt(ripI.value) : parseInt(ripI.placeholder) || null;
    if (rip == null || isNaN(rip)) return avviso("Scrivi le ripetizioni.");
    b.setAttribute("aria-pressed", "true"); riga.classList.add("fatta");
    const r = await prova(() => db.aggiungiSerie({ sessione_id: s.id, esercizio: riga.dataset.es, numero: +riga.dataset.n, kg: isNaN(kg) ? null : kg, ripetizioni: rip }));
    if (r) { navigator.vibrate?.(15); const ex = s.esercizi.find((x) => x.id === riga.dataset.es); avviaRecupero(ex ? recDi(ex) : 90); sessione(el); }
    else { b.setAttribute("aria-pressed", "false"); riga.classList.remove("fatta"); }
  }));
  $("#fine").onclick = async () => {
    if (!totFatte && !(await conferma("Non hai segnato nessuna serie. Chiudo lo stesso l'allenamento?", "Chiudi"))) return;
    await prova(() => db.chiudiSessione(s.id), "Allenamento salvato."); salvaCorrente(null); fermaRecupero(); clearInterval(orologio); aperti.clear(); chiusi.clear(); location.hash = `#allenamento/s-${s.id}`;
  };
  $("#annulla").onclick = async () => { if (!(await conferma("Annullo questo allenamento e cancello le serie segnate?", "Annulla allenamento", true))) return; await prova(() => db.eliminaSessione(s.id)); salvaCorrente(null); fermaRecupero(); clearInterval(orologio); aperti.clear(); chiusi.clear(); location.hash = "#allenamento"; };
}
function avviaRecupero(sec) {
  fermaRecupero();
  const fine = Date.now() + sec * 1000;
  const box = document.createElement("div"); box.className = "timer"; box.id = "timer"; box.setAttribute("role", "timer");
  box.innerHTML = `<div class="timer-testo"><span class="xs muted">Recupero</span><b id="t-val">0:00</b></div><button class="btn piccolo" id="t30">+30 s</button><button class="btn piccolo" id="tstop">Salta</button><i class="timer-barra"><span id="t-bar"></span></i>`;
  document.body.appendChild(box);
  $("#t30", box).onclick = () => { const r = Math.max(0, Math.round((fine - Date.now()) / 1000)); fermaRecupero(); avviaRecupero(r + 30); };
  $("#tstop", box).onclick = fermaRecupero;
  const tick = () => {
    const r = Math.max(0, Math.round((fine - Date.now()) / 1000));
    $("#t-val", box).textContent = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
    $("#t-bar", box).style.width = `${(r / sec) * 100}%`;
    if (r === 0) { navigator.vibrate?.([200, 100, 200]); avviso("Recupero finito: prossima serie."); fermaRecupero(); }
  };
  tick(); timer = setInterval(tick, 500);
}
function fermaRecupero() { clearInterval(timer); $("#timer")?.remove(); }

// ---------- editor scheda ----------
async function editor(el, id) {
  const tutte = (await prova(() => db.schede())) || [];
  const s = id === "nuova" ? { id: "nuova", nome: "", giorni: [], esercizi: [] } : structuredClone(tutte.find((x) => x.id === id) || null);
  if (!s) { location.hash = "#allenamento"; return; }
  s.giorni = giorniDi(s);
  const disegna = () => {
    el.innerHTML = `<main class="stack">
    <a href="#allenamento" class="btn testo" style="align-self:flex-start">${icona("indietro", 18)} Allenamento</a>
    <header class="stack-s"><span class="etichetta">${id === "nuova" ? "Nuova scheda" : "Modifica scheda"}</span>
    <input id="nome" class="input-titolo" value="${esc(s.nome)}" placeholder="Nome, es. Upper A" aria-label="Nome della scheda"></header>
    <section class="stack-s"><h3>Giorni</h3><div class="giorni-scelta">${[null, ...ORDINE_GIORNI].map((g) => `<button class="chip" data-g="${g ?? ""}" aria-pressed="${g == null ? !s.giorni.length : s.giorni.includes(g)}">${g == null ? "Libero" : GIORNI_L[g].slice(0, 3)}</button>`).join("")}</div>
    <span class="xs muted">${s.giorni.length ? `Nel calendario ${s.giorni.length === 1 ? "il" : "ogni"} ${s.giorni.map((g) => GIORNI_L[g].toLowerCase()).join(", ").replace(/, ([^,]+)$/, " e $1")}, con promemoria. Puoi sceglierne più di uno.` : "Puoi scegliere uno o più giorni: la scheda va nel calendario in quei giorni. «Libero» = nessun giorno fisso."}</span></section>
    <div class="kpi"><div><b>${s.esercizi.length}</b><span>esercizi</span></div><div><b>${serieTot(s)}</b><span>serie</span></div><div><b>~${s.esercizi.length ? durataMin(s) : 0}'</b><span>durata</span></div></div>
    <section class="stack-s"><h3>Esercizi</h3>
    ${s.esercizi.map((e, i) => { const x = es(e.id); return `<article class="ed-es">
      <div class="ed-testa"><span class="es-num">${String(i + 1).padStart(2, "0")}</span><button class="vedi-es" data-vedi="${esc(e.id)}" aria-label="Vedi esecuzione">${x.img?.[0] ? imgEs(x.img[0], "es-foto", x.n) : `<span class="es-foto"></span>`}</button>
        <span class="es-nome"><b>${esc(x.n)}</b><span>${x.p.map((m) => NOMI[m]).join(", ")}</span></span>
        <span class="ed-ordine"><button class="btn testo" data-su="${i}" aria-label="Sposta su" ${i === 0 ? "disabled" : ""}>↑</button><button class="btn testo" data-giu="${i}" aria-label="Sposta giù" ${i === s.esercizi.length - 1 ? "disabled" : ""}>↓</button></span></div>
      <div class="ed-campi">
        <div class="passo"><span>Serie</span><div><button data-meno="${i}" aria-label="Meno serie">−</button><b class="mono">${+e.serie || 3}</b><button data-piu="${i}" aria-label="Più serie">+</button></div></div>
        <label>Ripetizioni<input data-rip="${i}" value="${esc(e.ripetizioni ?? "8-12")}" inputmode="text"></label>
        <label>Recupero${selRec(`data-recs="${i}"`, recDi(e))}</label>
      </div>
      <button class="btn testo xs ed-via" data-via="${i}">${icona("cestino", 14)} Togli</button></article>`; }).join("") || `<p class="small muted">Nessun esercizio: aggiungi il primo.</p>`}
    <button class="btn pieno" id="agg">${icona("piu", 16)} Aggiungi esercizio</button></section>
    ${id !== "nuova" ? `<button class="btn pericolo pieno" id="elimina">Elimina scheda</button>` : ""}
    <div class="barra-salva"><button class="btn primario pieno grande" id="salva">Salva scheda</button></div></main>`;
    const leggi = () => { s.nome = $("#nome").value; $$("[data-rip]").forEach((x) => (s.esercizi[+x.dataset.rip].ripetizioni = x.value)); $$("[data-recs]").forEach((x) => (s.esercizi[+x.dataset.recs].recupero = +x.value)); };
    $$("[data-g]").forEach((b) => (b.onclick = () => { leggi(); if (b.dataset.g === "") s.giorni = []; else { const g = +b.dataset.g; s.giorni = s.giorni.includes(g) ? s.giorni.filter((x) => x !== g) : [...s.giorni, g]; } disegna(); }));
    $$("[data-meno]").forEach((b) => (b.onclick = () => { leggi(); const e = s.esercizi[+b.dataset.meno]; e.serie = Math.max(1, (+e.serie || 3) - 1); disegna(); }));
    $$("[data-piu]").forEach((b) => (b.onclick = () => { leggi(); const e = s.esercizi[+b.dataset.piu]; e.serie = Math.min(10, (+e.serie || 3) + 1); disegna(); }));
    $$("[data-via]").forEach((b) => (b.onclick = () => { leggi(); s.esercizi.splice(+b.dataset.via, 1); disegna(); }));
    $$("[data-su]").forEach((b) => (b.onclick = () => { leggi(); const i = +b.dataset.su; if (i > 0) [s.esercizi[i - 1], s.esercizi[i]] = [s.esercizi[i], s.esercizi[i - 1]]; disegna(); }));
    $$("[data-giu]").forEach((b) => (b.onclick = () => { leggi(); const i = +b.dataset.giu; if (i < s.esercizi.length - 1) [s.esercizi[i + 1], s.esercizi[i]] = [s.esercizi[i], s.esercizi[i + 1]]; disegna(); }));
    $$("[data-vedi]").forEach((b) => (b.onclick = () => dettaglio(b.dataset.vedi)));
    $("#agg").onclick = () => { leggi(); scegliEsercizio(null, (eid) => { s.esercizi.push({ id: eid, serie: 3, ripetizioni: "8-12", recupero: es(eid).r }); chiudiModale(); disegna(); }); };
    $("#salva").onclick = async () => { leggi(); if (!s.nome.trim()) { $("#nome").focus(); return avviso("Dai un nome alla scheda."); } const ok = await prova(async () => { const r = await db.salvaScheda(s); await schedaNelCalendario({ ...s, ...r }); }, s.giorni.length ? "Scheda salvata, anche nel calendario." : "Scheda salvata."); if (ok !== undefined) location.hash = "#allenamento"; };
    $("#elimina") && ($("#elimina").onclick = async () => { if (await conferma("Elimino questa scheda? Lo storico degli allenamenti resta.", "Elimina", true)) { await prova(async () => { await db.eliminaScheda(s.id); await togliSchedaDalCalendario(s.id); }); location.hash = "#allenamento"; } });
  };
  disegna();
}

// ---------- libreria esercizi ----------
const statoPicker = { q: "", cat: "Tutti", att: "Tutti", limite: 40 };
export function scegliEsercizio(muscolo, scelto) {
  const st = statoPicker;
  if (muscolo !== undefined && muscolo !== st.ultimoMuscolo) { st.filtro = muscolo; st.ultimoMuscolo = muscolo; }
  const CATS = ["Tutti", "Forza", "Powerlifting", "Sollevamento olimpico", "Pliometria", "Stretching e mobilità", "Cardio", "Strongman"];
  const ATTREZZI = ["Tutti", ...new Set(S.esercizi.map((e) => e.a))];
  apriModale(`<div class="stack picker"><div class="row between"><h2>Esercizi <span class="xs muted">(${S.esercizi.length})</span></h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  <input id="q" placeholder="Cerca (es. panca, squat, curl, lat)" autocomplete="off" value="${esc(st.q)}">
  <div class="scorri-x">${Object.entries(NOMI).map(([k, n]) => `<button class="chip" data-m="${k}" aria-pressed="${k === st.filtro}">${n}</button>`).join("")}</div>
  <div class="grid2"><label>Tipo<select id="cat">${CATS.map((c) => `<option ${c === st.cat ? "selected" : ""}>${c}</option>`).join("")}</select></label><label>Attrezzo<select id="att">${ATTREZZI.map((c) => `<option ${c === st.att ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label></div>
  <p class="xs muted" id="conta"></p><div class="griglia-es" id="ris"></div><button class="btn pieno" id="altri" hidden>Mostra altri</button></div>`, (m) => {
    const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const mostra = () => {
      const q = norm(st.q).split(/\s+/).filter(Boolean);
      const r = S.esercizi.filter((e) => (!st.filtro || e.p.includes(st.filtro)) && (st.cat === "Tutti" || e.c === st.cat) && (st.att === "Tutti" || e.a === st.att)
        && q.every((w) => norm(e.n + " " + e.en).includes(w)))
        .sort((a, b) => (b.top - a.top) || a.n.localeCompare(b.n));
      $("#conta", m).textContent = `${r.length} esercizi · tocca per vedere l'esecuzione`;
      $("#ris", m).innerHTML = r.slice(0, st.limite).map((e) => `<button class="carta-es" data-id="${esc(e.id)}">${e.img?.[0] ? imgEs(e.img[0], "carta-img", e.n) : `<span class="carta-img"></span>`}${e.top ? '<span class="stella">★</span>' : ""}<span class="carta-testo"><b>${esc(e.n)}</b><span>${e.p.map((x) => NOMI[x]).join(", ")} · ${esc(e.a)}</span></span></button>`).join("") || `<p class="small muted">Nessun esercizio trovato.</p>`;
      $("#altri", m).hidden = r.length <= st.limite;
      $$("[data-id]", m).forEach((b) => (b.onclick = () => dettaglio(b.dataset.id, { aggiungi: scelto ? () => scelto(b.dataset.id) : null, indietro: () => scegliEsercizio(undefined, scelto) })));
    };
    $("#q", m).oninput = (e) => { st.q = e.target.value; st.limite = 40; mostra(); };
    $("#cat", m).onchange = (e) => { st.cat = e.target.value; st.limite = 40; mostra(); };
    $("#att", m).onchange = (e) => { st.att = e.target.value; st.limite = 40; mostra(); };
    $("#altri", m).onclick = () => { st.limite += 40; mostra(); };
    $$("[data-m]", m).forEach((b) => (b.onclick = () => { st.filtro = st.filtro === b.dataset.m ? null : b.dataset.m; st.limite = 40; $$("[data-m]", m).forEach((x) => x.setAttribute("aria-pressed", x.dataset.m === st.filtro)); mostra(); }));
    mostra();
  });
}
export function dettaglio(id, azioni = {}) {
  const e = es(id);
  apriModale(`<div class="stack">${azioni.indietro ? `<button class="btn testo xs" id="indietro" style="align-self:flex-start">‹ Torna alla lista</button>` : ""}<div class="row between"><h2>${esc(e.n)}</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
  ${e.img?.length ? `<div style="position:relative">${imgEs(e.img[0], "esercizio-img", e.n)}${e.img[1] ? `<div style="position:absolute;inset:0" id="anim">${imgEs(e.img[1], "esercizio-img", "")}</div>` : ""}</div><div class="row between"><p class="xs muted">Partenza e arrivo si alternano.</p><button class="btn testo xs" id="pausa-anim">Pausa</button></div>
  ${e.img[1] ? `<div class="grid2">${imgEs(e.img[0], "esercizio-img", "Posizione iniziale")}${imgEs(e.img[1], "esercizio-img", "Posizione finale")}</div>` : ""}` : ""}
  ${azioni.aggiungi ? `<div class="barra-azione"><button class="btn primario pieno grande" id="aggiungi">Aggiungi alla scheda</button></div>` : ""}
  <div class="row wrap" style="gap:6px">${e.p.map((m) => `<span class="chip" aria-pressed="true">${NOMI[m]}</span>`).join("")}${e.s.map((m) => `<span class="chip">${NOMI[m]}</span>`).join("")}</div>
  <p class="small muted">${esc(e.a)} · ${esc(e.l)} · ${esc(e.c || "")} · recupero consigliato ${fmtRec(e.r || 90)}</p>
  <h3>Come si fa</h3><p class="xs muted" id="tr-stato">${(e.i || []).length ? "Traduzione in italiano…" : ""}</p><ol class="small" id="istr" style="padding-left:20px;margin:0">${(e.i || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
  <p class="xs muted">Immagini e istruzioni: Free Exercise DB (pubblico dominio), tradotte in italiano automaticamente. Per correggere la tecnica chiedi all'assistente.</p></div>`, (m) => {
    if ((e.i || []).length) db.traduzione(e.id).then((t) => {
      const ol = $("#istr", m), st = $("#tr-stato", m); if (!ol) return;
      if (t) { ol.innerHTML = t.map((x) => `<li>${esc(x)}</li>`).join(""); st.remove(); } else st.textContent = "Traduzione non disponibile ora: testo originale in inglese.";
    }).catch(() => { const st = $("#tr-stato", m); if (st) st.textContent = "Testo originale in inglese."; });
    $("#indietro", m) && ($("#indietro", m).onclick = azioni.indietro);
    $("#aggiungi", m) && ($("#aggiungi", m).onclick = azioni.aggiungi);
    const a = $("#anim", m); if (!a) return;
    let on = false, ferma = false; const t = setInterval(() => { if (!document.body.contains(a)) return clearInterval(t); if (ferma) return; on = !on; a.style.opacity = on ? 1 : 0; }, 1000);
    $("#pausa-anim", m).onclick = (ev) => { ferma = !ferma; ev.target.textContent = ferma ? "Riprendi" : "Pausa"; };
    a.style.transition = "opacity .3s"; a.style.opacity = 0;
  });
}

// ---------- allenamento già fatto: vedi, correggi, elimina ----------
async function storico(el, sid) {
  el.innerHTML = `<main class="stack"><p class="muted">Caricamento…</p></main>`;
  const [recenti, serie] = await Promise.all([prova(() => db.sessioniRecenti(60)), prova(() => db.serieDellaSessione(sid))]);
  const sess = (recenti || []).find((r) => String(r.id) === String(sid));
  if (!sess) { el.innerHTML = `<main class="stack"><a class="btn testo xs" href="#allenamento">‹ Allenamento</a><p>Allenamento non trovato.</p></main>`; return; }
  const gruppi = [];
  for (const r of (serie || []).sort((a, b) => (a.creato < b.creato ? -1 : 1))) {
    let g = gruppi.find((x) => x.id === r.esercizio); if (!g) gruppi.push((g = { id: r.esercizio, righe: [] })); g.righe.push(r);
  }
  const inizio = new Date(sess.inizio || sess.creato), fine = sess.fine ? new Date(sess.fine) : null;
  const durata = fine ? Math.round((fine - inizio) / 60000) : null;
  const volume = (serie || []).reduce((t, r) => t + (+r.kg || 0) * (+r.ripetizioni || 0), 0);
  el.innerHTML = `<main class="stack">
  <a class="btn testo xs" href="#allenamento" style="align-self:flex-start">‹ Allenamento</a>
  <header class="stack-s"><span class="etichetta">Allenamento fatto</span><input id="nome-s" class="input-titolo" aria-label="Nome dell'allenamento" value="${esc(sess.nome || "Allenamento")}" maxlength="60">
  <p class="small muted">${inizio.toLocaleDateString("it-CH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${inizio.toLocaleTimeString("it-CH", { hour: "2-digit", minute: "2-digit" })}${durata != null ? ` · ${durata} min` : " · non chiuso"}</p></header>
  <div class="kpi"><div><b class="mono">${gruppi.length}</b><span>esercizi</span></div><div><b class="mono">${(serie || []).length}</b><span>serie</span></div><div><b class="mono">${volume >= 1000 ? (volume / 1000).toFixed(1) + "t" : Math.round(volume) + "kg"}</b><span>volume</span></div></div>
  ${gruppi.length ? gruppi.map((g) => { const x = es(g.id); return `<section class="card stack-s"><div class="row">${x.img?.[0] ? `<button class="vedi-es" data-vedi="${esc(g.id)}">${imgEs(x.img[0], "miniatura grande", x.n)}</button>` : ""}<b style="flex:1">${esc(x.n)}</b></div>
    <div class="row xs muted" style="gap:8px"><span style="width:22px">#</span><span style="flex:1">kg</span><span style="flex:1">ripetizioni</span><span style="width:40px"></span></div>
    <ul class="lista">${g.righe.map((r, i) => `<li class="row" data-riga="${r.id}" style="gap:8px;padding:6px 0"><span class="mono xs muted" style="width:22px">${i + 1}</span>
    <input data-k="kg" inputmode="decimal" aria-label="kg serie ${i + 1}" value="${esc(r.kg ?? "")}" style="flex:1;min-width:0"><input data-k="ripetizioni" inputmode="numeric" aria-label="ripetizioni serie ${i + 1}" value="${esc(r.ripetizioni ?? "")}" style="flex:1;min-width:0">
    <button class="btn testo" data-elimina="${r.id}" aria-label="Elimina serie">${icona("cestino", 18)}</button></li>`).join("")}</ul></section>`; }).join("") : `<p class="small muted">In questo allenamento non è stata registrata nessuna serie.</p>`}
  <p class="xs muted">Modifica kg o ripetizioni e tocca fuori dal campo: si salva da solo.</p>
  <button class="btn pieno warn" id="elimina-s">${icona("cestino", 16)} Elimina questo allenamento</button>
  </main>`;
  $$("[data-vedi]", el).forEach((b) => (b.onclick = () => dettaglio(b.dataset.vedi)));
  $("#nome-s").onchange = (e) => prova(() => db.modificaSessione(sid, { nome: e.target.value.trim() || "Allenamento" }), "Nome aggiornato.");
  $$("[data-riga] input", el).forEach((inp) => (inp.onchange = () => {
    const id = inp.closest("[data-riga]").dataset.riga; const v = inp.value.trim().replace(",", ".");
    const n = v === "" ? null : Number(v); if (v !== "" && (!isFinite(n) || n < 0)) return avviso("Inserisci un numero valido.");
    prova(() => db.modificaSerie(id, { [inp.dataset.k]: inp.dataset.k === "ripetizioni" && n != null ? Math.round(n) : n }), "Serie corretta.");
  }));
  $$("[data-elimina]", el).forEach((b) => (b.onclick = async () => { if (await conferma("Eliminare questa serie?", "Elimina", true)) { await prova(() => db.eliminaSerie(b.dataset.elimina), "Serie eliminata."); storico(el, sid); } }));
  $("#elimina-s").onclick = async () => {
    if (!(await conferma("Eliminare tutto questo allenamento con le sue serie? Non si può annullare.", "Elimina", true))) return;
    const ok = await prova(() => db.eliminaSessione(sid), "Allenamento eliminato.");
    if (ok !== undefined) { const c = sessioneCorrente(); if (c && String(c.id) === String(sid)) salvaCorrente(null); location.hash = "#allenamento"; }
  };
}
