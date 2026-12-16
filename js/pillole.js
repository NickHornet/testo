// Vitamine, integratori e farmaci: ognuno con dose, uno o più orari e i giorni.
// Ogni orario è una voce del calendario (con promemoria); le voci dello stesso prodotto hanno la stessa "origine" (pill:<id>).
import * as db from "./db.js";
import { $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, GIORNI, ORDINE_GIORNI } from "./ui.js";
import { consigliIntegratori, DA_EVITARE, hm, fmt } from "./nutrizione.js";

const TUTTI = [1, 2, 3, 4, 5, 6, 0];
export const ePillola = (v) => v?.tipo === "integratore" || v?.tipo === "farmaco";
const chiaveDi = (v) => (/^pill:/.test(v.origine || "") ? v.origine : "id:" + v.id);
const nuovoId = () => "pill:" + (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
// il dettaglio nel calendario è "dose · nota"
const dividi = (d) => { const s = String(d || ""); const i = s.indexOf(" · "); return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 3)]; };
const giorniTesto = (g) => (g.length === 7 ? "ogni giorno" : ORDINE_GIORNI.filter((x) => g.includes(x)).map((x) => GIORNI[x]).join(" "));

// raggruppa le voci del calendario per prodotto
export function gruppi(voci) {
  const m = new Map();
  for (const v of (voci || []).filter(ePillola)) {
    const k = chiaveDi(v);
    if (!m.has(k)) { const [dose, nota] = dividi(v.dettaglio); m.set(k, { chiave: k, nome: v.titolo, tipo: v.tipo, dose, nota, giorni: v.giorni || TUTTI, promemoria: v.promemoria !== false, anticipo: +v.anticipo_min || 0, voci: [] }); }
    m.get(k).voci.push(v);
  }
  const out = [...m.values()];
  out.forEach((g) => g.voci.sort((a, b) => (a.ora < b.ora ? -1 : 1)));
  return out.sort((a, b) => (a.voci[0].ora < b.voci[0].ora ? -1 : 1));
}
export const gruppoDi = (voci, voce) => gruppi(voci).find((g) => g.voci.some((v) => v.id === voce.id));

// ---------- sezione nella Dieta ----------
export function sezionePillole(voci, fatti, data, profilo) {
  const gg = gruppi(voci);
  const giorno = new Date(data + "T12:00:00").getDay();
  const presi = new Set((fatti || []).filter((f) => f.data === data).map((f) => f.voce_id));
  const nomi = gg.map((g) => g.nome.toLowerCase());
  const cons = consigliIntegratori(profilo || {}).filter((c) => !nomi.some((x) => x.includes(c.titolo.split(" ")[0].toLowerCase())));
  return `<section class="stack-s pillole"><div class="row between"><h3>Integratori e farmaci</h3></div>
  ${gg.length ? `<div class="card stack-s">${gg.map((g, i) => { const oggi = g.giorni.includes(giorno); return `<button class="pill-riga" data-pill="${i}">
    <span class="pill-ico ${g.tipo}">${icona("pillola", 18)}</span>
    <span class="pill-testo"><b>${esc(g.nome)}</b><span class="xs muted">${g.tipo === "farmaco" ? "Farmaco" : "Integratore"}${g.dose ? " · " + esc(g.dose) : ""}${g.nota ? " · " + esc(g.nota) : ""}${g.giorni.length < 7 ? " · " + giorniTesto(g.giorni) : ""}</span>
    <span class="pill-orari">${g.voci.map((v) => `<i class="mono ${oggi && presi.has(v.id) ? "preso" : ""}">${oggi && presi.has(v.id) ? icona("spunta", 11) : ""}${esc(v.ora)}</i>`).join("")}${g.promemoria ? icona("campana", 13, 'class="muted"') : ""}</span></span>
    <span class="muted">›</span></button>`; }).join("")}
    <span class="xs muted">Quando li prendi, spuntali nel calendario o in Oggi.</span></div>`
    : `<p class="small muted">Aggiungi le tue vitamine, gli integratori o i farmaci: ricevi un promemoria all'orario giusto, anche più volte al giorno.</p>`}
  <button class="btn primario pieno" id="pill-nuova">${icona("piu", 16)} Aggiungi vitamina o farmaco</button>
  ${cons.length ? `<details class="card dettagli"><summary class="row between"><h3>Consigliati per il tuo profilo</h3><span class="xs muted">${cons.length} ›</span></summary><div class="stack-s">
  ${cons.map((c, i) => `<article class="integ"><div class="row between"><b>${esc(c.titolo)}</b><span class="mono xs red" aria-label="Solidità delle prove">${c.stelle}</span></div>
    <div class="integ-dati"><span><i>Quanto</i>${esc(c.qty)}</span><span><i>Quando</i>${esc(c.ora)}${c.giorni ? " · allenamento" : ""}</span></div>
    <p class="small muted">${esc(c.perche)}</p>${c.avviso ? `<p class="xs warn">${esc(c.avviso)}</p>` : ""}
    <div class="row between"><span class="fonte">${esc(c.fonte)}</span><button class="btn primario piccolo" data-int="${i}">${icona("piu", 14)} Aggiungi</button></div></article>`).join("")}</div></details>` : ""}
  <details class="card dettagli"><summary class="row between"><h3>Meglio evitare</h3><span class="xs muted">${DA_EVITARE.length} ›</span></summary><ul class="lista">${DA_EVITARE.map((x) => `<li class="small"><b class="warn">${esc(x.titolo)}</b><br><span class="muted">${esc(x.perche)}</span> <span class="fonte">${esc(x.fonte)}</span></li>`).join("")}</ul>
  <p class="xs muted">Quantità entro i limiti di sicurezza per adulti. In gravidanza, con malattie o farmaci chiedi prima al medico.</p></details></section>`;
}
export function collegaPillole(el, voci, profilo, dopo) {
  const gg = gruppi(voci);
  const nomi = gg.map((g) => g.nome.toLowerCase());
  const cons = consigliIntegratori(profilo || {}).filter((c) => !nomi.some((x) => x.includes(c.titolo.split(" ")[0].toLowerCase())));
  $$("[data-pill]", el).forEach((b) => (b.onclick = () => modificaPillola(gg[+b.dataset.pill], dopo, profilo)));
  $("#pill-nuova", el) && ($("#pill-nuova", el).onclick = () => modificaPillola(null, dopo, profilo));
  $$("[data-int]", el).forEach((b) => (b.onclick = () => { const c = cons[+b.dataset.int]; modificaPillola({ nome: c.titolo, tipo: "integratore", dose: c.qty, nota: "", giorni: c.giorni || TUTTI, promemoria: true, anticipo: 0, voci: [], orari: [c.ora] }, dopo, profilo); }));
}

// ---------- scheda: nuovo o modifica ----------
export function modificaPillola(g, dopo, profilo) {
  const nuovo = !g?.voci?.length;
  g = g || { nome: "", tipo: "integratore", dose: "", nota: "", giorni: TUTTI, promemoria: true, anticipo: 0, voci: [] };
  let orari = g.orari || (g.voci.length ? g.voci.map((v) => v.ora) : ["08:00"]);
  const giorni = new Set(g.giorni);
  let tipo = g.tipo;
  const p = profilo || {};
  const sveglia = hm(p.sveglia || "07:00");
  const RAPIDI = [["Mattina", fmt(sveglia + 30)], ["Pranzo", p.pausa_pranzo || "12:30"], ["Cena", "19:30"], ["Prima di dormire", fmt(hm(p.a_letto || "23:00") - 30)]];
  apriModale(`<form class="stack" id="fp" novalidate><div class="row between"><h2>${nuovo ? "Aggiungi" : "Modifica"}</h2><button type="button" class="btn piccolo" data-chiudi>Chiudi</button></div>
  <div class="row wrap" style="gap:6px" role="group" aria-label="Tipo"><button type="button" class="chip" data-tipo="integratore" aria-pressed="${tipo !== "farmaco"}">Vitamina o integratore</button><button type="button" class="chip" data-tipo="farmaco" aria-pressed="${tipo === "farmaco"}">Farmaco</button></div>
  <label>Nome<input name="nome" value="${esc(g.nome)}" required maxlength="60" placeholder="Es. Vitamina D, Magnesio, Omega-3, Ibuprofene"></label>
  <label>Dose (facoltativa)<input name="dose" value="${esc(g.dose)}" maxlength="80" placeholder="Es. 1 compressa, 2000 UI, 10 gocce"></label>
  <fieldset class="stack-s" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">Orari <span class="xs muted">(una voce nel calendario per ogni orario)</span></legend>
    <div class="stack-s" id="orari"></div>
    <div class="row wrap" style="gap:6px">${RAPIDI.map(([n, o]) => `<button type="button" class="chip" data-rapido="${o}">+ ${n} <span class="mono xs muted">${o}</span></button>`).join("")}</div>
    <button type="button" class="btn piccolo" id="altro-ora" style="align-self:flex-start">${icona("piu", 14)} Altro orario</button></fieldset>
  <fieldset style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">Giorni</legend><div class="row wrap" style="gap:6px">${ORDINE_GIORNI.map((x) => `<button type="button" class="chip" data-g="${x}" aria-pressed="${giorni.has(x)}">${GIORNI[x]}</button>`).join("")}<button type="button" class="chip" id="tutti">Tutti</button></div></fieldset>
  <label>Note (facoltative)<input name="nota" value="${esc(g.nota)}" maxlength="80" placeholder="Es. a stomaco pieno, con un bicchiere d'acqua"></label>
  <div class="row between"><span><b>Promemoria</b><br><span class="xs muted">Notifica sul telefono a ogni orario</span></span><button type="button" class="switch" role="switch" aria-checked="${g.promemoria}" id="prom" aria-label="Promemoria"></button></div>
  <label>Quando<select name="anticipo">${[0, 5, 10, 15, 30].map((n) => `<option value="${n}" ${g.anticipo === n ? "selected" : ""}>${n ? n + " minuti prima" : "All'orario"}</option>`).join("")}</select></label>
  <p class="xs muted nota-farmaco" ${tipo === "farmaco" ? "" : "hidden"}>Trainova ti ricorda solo quando prenderlo: dose e orari dei farmaci li decidono il medico o il farmacista.</p>
  <button class="btn primario pieno">Salva</button>${nuovo ? "" : `<button type="button" class="btn pericolo pieno" id="pill-del">Elimina</button>`}</form>`, (m) => {
    const disegnaOrari = () => {
      $("#orari", m).innerHTML = orari.map((o, i) => `<div class="row" style="gap:8px"><input type="time" data-ora="${i}" value="${esc(o)}" required style="flex:1">${orari.length > 1 ? `<button type="button" class="icona-btn" data-via="${i}" aria-label="Togli questo orario">${icona("cestino", 16)}</button>` : ""}</div>`).join("");
      $$("[data-ora]", m).forEach((x) => (x.onchange = () => (orari[+x.dataset.ora] = x.value)));
      $$("[data-via]", m).forEach((x) => (x.onclick = () => { orari.splice(+x.dataset.via, 1); disegnaOrari(); }));
    };
    disegnaOrari();
    $$("[data-tipo]", m).forEach((b) => (b.onclick = () => { tipo = b.dataset.tipo; $$("[data-tipo]", m).forEach((x) => x.setAttribute("aria-pressed", x === b)); $(".nota-farmaco", m).hidden = tipo !== "farmaco"; }));
    $$("[data-rapido]", m).forEach((b) => (b.onclick = () => { const o = b.dataset.rapido; if (orari.includes(o)) return; if (orari.length === 1 && nuovo && orari[0] === "08:00" && !m.dataset.toccato) orari = []; m.dataset.toccato = 1; orari.push(o); orari.sort(); disegnaOrari(); }));
    $("#altro-ora", m).onclick = () => { m.dataset.toccato = 1; orari.push(""); disegnaOrari(); $$("[data-ora]", m).at(-1)?.focus(); };
    $$("[data-g]", m).forEach((b) => (b.onclick = () => { const x = +b.dataset.g; giorni.has(x) ? giorni.delete(x) : giorni.add(x); b.setAttribute("aria-pressed", giorni.has(x)); }));
    $("#tutti", m).onclick = () => { TUTTI.forEach((x) => giorni.add(x)); $$("[data-g]", m).forEach((b) => b.setAttribute("aria-pressed", "true")); };
    $("#prom", m).onclick = (e) => e.currentTarget.setAttribute("aria-checked", e.currentTarget.getAttribute("aria-checked") !== "true");
    $("#fp", m).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const nome = f.nome.value.trim();
      const ore = [...new Set(orari.filter((o) => /^\d{2}:\d{2}$/.test(o)))].sort();
      if (!nome) return avviso("Scrivi il nome.");
      if (!ore.length) return avviso("Metti almeno un orario.");
      if (!giorni.size) return avviso("Scegli almeno un giorno.");
      if (ore.length > 8) return avviso("Massimo 8 orari al giorno.");
      const dose = f.dose.value.trim(), nota = f.nota.value.trim();
      const base = { titolo: nome, tipo, dettaglio: [dose, nota].filter(Boolean).join(" · ") || null, giorni: [...giorni], promemoria: $("#prom", m).getAttribute("aria-checked") === "true", anticipo_min: +f.anticipo.value, origine: /^pill:/.test(g.chiave || "") ? g.chiave : nuovoId() };
      const ok = await prova(async () => {
        // aggiorno le voci che ci sono già (così le spunte di oggi restano), aggiungo o tolgo quelle in più
        const vecchie = g.voci;
        for (let i = 0; i < Math.max(vecchie.length, ore.length); i++) {
          if (i < vecchie.length && i < ore.length) await db.modificaVoce(vecchie[i].id, { ...base, ora: ore[i] });
          else if (i < ore.length) await db.aggiungiVoce({ ...base, ora: ore[i] });
          else await db.eliminaVoce(vecchie[i].id);
        }
      }, `${nome}: ${ore.join(", ")}${base.promemoria ? ", con promemoria" : ""}.`);
      if (ok !== undefined) { chiudiModale(); dopo?.(); }
    };
    $("#pill-del", m) && ($("#pill-del", m).onclick = async () => {
      chiudiModale();
      if (!(await conferma(`Elimino "${g.nome}" e i suoi promemoria da tutti i giorni?`, "Elimina", true))) return;
      await prova(async () => { for (const v of g.voci) await db.eliminaVoce(v.id); }, "Eliminato.");
      dopo?.();
    });
  });
}
