import * as db from "./db.js";
import { S, $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, oraCH, lunediDi, isoData, GIORNI, GIORNI_L, ORDINE_GIORNI } from "./ui.js";
import { spunta } from "./importa-dieta.js";
import { ePillola, gruppoDi, modificaPillola } from "./pillole.js";

const TIPI = { pasto: "Pasto", integratore: "Integratore", farmaco: "Farmaco", allenamento: "Allenamento", recupero: "Recupero", altro: "Altro" };
const COLORI = { pasto: "#a4a9b3", integratore: "#4cc38a", farmaco: "#6ea8ff", allenamento: "#ff3b4e", recupero: "#8fa3c8", altro: "#80868f" };

export async function render(el, param) {
  const ch = oraCH();
  const lun = lunediDi(ch.data);
  const scelto = param != null && param !== "" ? +param : ch.giorno;
  const dataScelta = new Date(lun); dataScelta.setDate(lun.getDate() + ((scelto + 6) % 7));
  const iso = isoData(dataScelta);
  if (!el.querySelector(".cal")) el.innerHTML = `<main class="stack"><div class="scheletro" style="height:70px"></div><div class="scheletro" style="height:420px"></div></main>`;
  const [voci, fatti] = await Promise.all([prova(() => db.voci()), prova(() => db.fatti(isoData(lun), isoData(new Date(lun.getTime() + 6 * 864e5))))]);
  const delGiorno = (voci || []).filter((v) => v.giorni?.includes(scelto)).sort((a, b) => (a.ora < b.ora ? -1 : 1));
  const fattiSet = new Set((fatti || []).filter((f) => f.data === iso).map((f) => f.voce_id));
  const futuro = iso > ch.iso, oggi = iso === ch.iso;
  const nFatte = delGiorno.filter((v) => fattiSet.has(v.id)).length;
  const minuti = (o) => { const [h, m] = o.split(":").map(Number); return h * 60 + m; };
  // quanto è completo ogni giorno della settimana (per i puntini sotto i giorni)
  const quota = (g) => { const d = new Date(lun); d.setDate(lun.getDate() + ((g + 6) % 7)); const di = isoData(d); const vv = (voci || []).filter((v) => v.giorni?.includes(g)); if (!vv.length || di > ch.iso) return null; const f = new Set((fatti || []).filter((x) => x.data === di).map((x) => x.voce_id)); return vv.filter((v) => f.has(v.id)).length / vv.length; };
  let adessoMesso = !oggi;
  const righe = delGiorno.map((v) => {
    let pre = "";
    if (!adessoMesso && minuti(v.ora) > ch.minuti) { adessoMesso = true; pre = `<li class="adesso"><span class="mono">${String(Math.floor(ch.minuti / 60)).padStart(2, "0")}:${String(ch.minuti % 60).padStart(2, "0")}</span><i></i><b>Adesso</b></li>`; }
    const f = fattiSet.has(v.id);
    return pre + `<li class="tl ${f ? "fatta" : ""} t-${v.tipo}"><span class="tl-ora mono">${esc(v.ora)}</span><i class="tl-nodo"></i>
      <button class="tl-voce" data-voce="${v.id}"><span class="tl-tipo">${TIPI[v.tipo] || ""}${v.promemoria ? ` · ${icona("campana", 11)} ${v.anticipo_min ? v.anticipo_min + "'" : ""}` : ""}</span><b>${esc(v.titolo)}</b>${v.dettaglio ? `<span class="tl-det">${esc(v.dettaglio)}</span>` : ""}${v.tipo === "allenamento" ? `<a class="tl-link" href="#allenamento">Apri allenamento ›</a>` : ""}</button>
      <button class="spunta" aria-pressed="${f}" aria-label="Segna come fatto" data-fatto="${v.id}" ${futuro ? "disabled" : ""}>${icona("spunta", 18)}</button></li>`;
  }).join("") + (!adessoMesso ? `<li class="adesso"><span class="mono">${String(Math.floor(ch.minuti / 60)).padStart(2, "0")}:${String(ch.minuti % 60).padStart(2, "0")}</span><i></i><b>Adesso</b></li>` : "");
  el.innerHTML = `<main class="stack cal">
  <header class="head"><div class="stack-s" style="gap:4px"><h1>Calendario</h1><span class="etichetta">${GIORNI_L[scelto]} ${dataScelta.getDate()} ${dataScelta.toLocaleDateString("it-CH", { month: "long" })}${oggi ? " · oggi" : ""}</span></div><button class="btn primario piccolo" id="nuova">${icona("piu", 16)} Aggiungi</button></header>
  <div class="giorni" role="group" aria-label="Giorno">${ORDINE_GIORNI.map((g) => { const d = new Date(lun); d.setDate(lun.getDate() + ((g + 6) % 7)); const q = quota(g); return `<button aria-pressed="${g === scelto}" data-g="${g}" class="${g === ch.giorno ? "oggi" : ""}"><span>${GIORNI[g]}</span><b>${d.getDate()}</b><i class="quota" style="--q:${q == null ? 0 : q * 100}%" ${q == null ? "hidden" : ""}></i></button>`; }).join("")}</div>
  ${delGiorno.length ? `<div class="cal-stato"><div class="row between"><span class="small"><b class="mono">${nFatte}</b><span class="muted">/${delGiorno.length} fatte</span></span><span class="xs muted">Tocca una voce per modificarla</span></div><div class="barra ok"><span style="width:${(nFatte / delGiorno.length) * 100}%"></span></div></div>
  <ul class="tl-lista">${righe}</ul>`
    : `<div class="card stack-s"><p class="small">Nessuna voce per ${GIORNI_L[scelto].toLowerCase()}.</p><button class="btn pieno" id="tipo">Crea la mia giornata tipo</button><a class="btn pieno" href="#assistente">Chiedi un piano all'assistente</a></div>`}
  <button class="btn pieno" id="ics">${icona("calendario", 16)} Metti tutto nel calendario del telefono</button></main>`;
  $$("[data-g]", el).forEach((b) => (b.onclick = () => (location.hash = "#calendario/" + b.dataset.g)));
  $$("[data-fatto]", el).forEach((b) => (b.onclick = async () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.closest(".tl")?.classList.toggle("fatta", on); navigator.vibrate?.(10); const v = (voci || []).find((x) => x.id === b.dataset.fatto); const dieta = await prova(() => spunta(v, iso, on)); if (dieta === true) avviso(on ? "Pasto segnato: calorie contate." : "Pasto tolto dalle calorie di oggi."); render(el, scelto); }));
  $$("[data-voce]", el).forEach((b) => (b.onclick = (e) => { if (e.target.closest("a")) return; const v = (voci || []).find((x) => x.id === b.dataset.voce); if (ePillola(v)) return modificaPillola(gruppoDi(voci, v), () => render(el, scelto), S.profilo); modifica(v, () => render(el, scelto)); }));
  $("#nuova").onclick = () => apriModale(`<div class="stack"><div class="row between"><h2>Aggiungi</h2><button class="btn piccolo" data-chiudi>Chiudi</button></div>
    <button class="scelta-nuova" id="n-pill"><span class="pill-ico">${icona("pillola", 20)}</span><span><b>Vitamina, integratore o farmaco</b><br><span class="xs muted">Dose e uno o più orari al giorno, con promemoria</span></span></button>
    <button class="scelta-nuova" id="n-voce"><span class="pill-ico altro">${icona("calendario", 20)}</span><span><b>Altra voce</b><br><span class="xs muted">Pasto, allenamento, recupero o altro</span></span></button></div>`, (m) => {
    $("#n-pill", m).onclick = () => { chiudiModale(); modificaPillola(null, () => render(el, scelto), S.profilo); };
    $("#n-voce", m).onclick = () => { chiudiModale(); modifica({ giorni: [scelto], ora: "10:00", tipo: "altro", titolo: "", promemoria: true, anticipo_min: 0 }, () => render(el, scelto)); };
  });
  $("#tipo") && ($("#tipo").onclick = async () => { const { creaGiornataTipo } = await import("./app.js"); await creaGiornataTipo(); render(el, scelto); });
  $("#ics").onclick = esportaICS;
}

export function modifica(v, dopo) {
  const nuova = !v.id;
  apriModale(`<form class="stack" id="fv"><div class="row between"><h2>${nuova ? "Nuova voce" : "Modifica voce"}</h2><button type="button" class="btn piccolo" data-chiudi>Chiudi</button></div>
  <label>Titolo<input name="titolo" value="${esc(v.titolo)}" required placeholder="Es. Creatina"></label>
  <div class="grid2"><label>Ora<input type="time" name="ora" value="${esc(v.ora)}" required></label>
  <label>Tipo<select name="tipo">${Object.keys(TIPI).map((t) => `<option value="${t}" ${v.tipo === t ? "selected" : ""}>${t[0].toUpperCase() + t.slice(1)}</option>`).join("")}</select></label></div>
  <label>Dettagli<textarea name="dettaglio" placeholder="Facoltativo">${esc(v.dettaglio || "")}</textarea></label>
  <fieldset style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">Giorni</legend><div class="row wrap" style="gap:6px">${ORDINE_GIORNI.map((g) => `<button type="button" class="chip" data-g="${g}" aria-pressed="${v.giorni.includes(g)}">${GIORNI[g]}</button>`).join("")}<button type="button" class="chip" id="tutti">Tutti</button></div></fieldset>
  <div class="row between"><span><b>Promemoria</b><br><span class="xs muted">Notifica sul telefono</span></span><button type="button" class="switch" role="switch" aria-checked="${v.promemoria !== false}" id="prom" aria-label="Promemoria"></button></div>
  <label>Quando<select name="anticipo">${[0, 5, 10, 15, 30, 60].map((n) => `<option value="${n}" ${+v.anticipo_min === n ? "selected" : ""}>${n ? n + " minuti prima" : "All'orario"}</option>`).join("")}</select></label>
  <button class="btn primario pieno">Salva</button>${nuova ? "" : `<button type="button" class="btn pericolo pieno" id="del">Elimina</button>`}</form>`, (m) => {
    const giorni = new Set(v.giorni);
    $$("[data-g]", m).forEach((b) => (b.onclick = () => { const g = +b.dataset.g; giorni.has(g) ? giorni.delete(g) : giorni.add(g); b.setAttribute("aria-pressed", giorni.has(g)); }));
    $("#tutti", m).onclick = () => { ORDINE_GIORNI.forEach((g) => giorni.add(g)); $$("[data-g]", m).forEach((b) => b.setAttribute("aria-pressed", "true")); };
    $("#prom", m).onclick = (e) => e.currentTarget.setAttribute("aria-checked", e.currentTarget.getAttribute("aria-checked") !== "true");
    $("#fv", m).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      if (!giorni.size) return avviso("Scegli almeno un giorno.");
      const dati = { titolo: f.titolo.value.trim(), ora: f.ora.value, tipo: f.tipo.value, dettaglio: f.dettaglio.value.trim() || null, giorni: [...giorni], promemoria: $("#prom", m).getAttribute("aria-checked") === "true", anticipo_min: +f.anticipo.value };
      if (!dati.titolo) return avviso("Scrivi un titolo.");
      const ok = await prova(async () => {
        await (nuova ? db.aggiungiVoce(dati) : db.modificaVoce(v.id, dati));
        // voce di una scheda: i giorni scelti qui diventano anche i giorni della scheda
        const id = String(v.origine || "").match(/^scheda:(.+)$/)?.[1];
        const sc = id && ((await db.schede()) || []).find((x) => x.id === id);
        if (sc && [...dati.giorni].sort().join() !== db.giorniDi(sc).sort().join()) await db.salvaScheda({ ...sc, giorni: dati.giorni, nome: sc.nome });
      }, "Salvato.");
      if (ok !== undefined) { chiudiModale(); dopo?.(); }
    };
    $("#del", m) && ($("#del", m).onclick = async () => { chiudiModale(); if (await conferma(`Elimino "${v.titolo}" da tutti i giorni?`, "Elimina", true)) { await prova(() => db.eliminaVoce(v.id), "Eliminata."); dopo?.(); } });
  });
}

// Esporta tutte le voci nel calendario del telefono (.ics) con allarmi
export async function esportaICS() {
  const voci = (await prova(() => db.voci())) || [];
  if (!voci.length) return avviso("Il calendario è vuoto.");
  const BY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const oggi = oraCH().data;
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const testo = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TRAINOVA//IT", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Trainova",
    "BEGIN:VTIMEZONE", "TZID:Europe/Zurich", "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE"];
  for (const v of voci) {
    if (!v.giorni?.length) continue;
    // primo giorno utile a partire da oggi
    const d = new Date(oggi); for (let i = 0; i < 7 && !v.giorni.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
    const [h, mi] = v.ora.split(":");
    righe.push("BEGIN:VEVENT", `UID:${v.id}@testo`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Europe/Zurich:${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(mi)}00`,
      `DURATION:PT${v.tipo === "allenamento" ? 60 : 15}M`, `RRULE:FREQ=WEEKLY;BYDAY=${v.giorni.map((g) => BY[g]).join(",")}`, `SUMMARY:${testo(v.titolo)}`);
    if (v.dettaglio) righe.push(`DESCRIPTION:${testo(v.dettaglio)}`);
    if (v.promemoria !== false) righe.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${testo(v.titolo)}`, `TRIGGER:-PT${+v.anticipo_min || 0}M`, "END:VALARM");
    righe.push("END:VEVENT");
  }
  righe.push("END:VCALENDAR");
  const blob = new Blob([righe.join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "testo-calendario.ics"; a.click();
  avviso("File del calendario pronto: aprilo e scegli «Aggiungi tutti».", 4000);
}
