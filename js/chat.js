import * as db from "./db.js";
import { S, $, $$, esc, avviso, apriModale, chiudiModale, conferma, prova, icona, GIORNI_L, oraCH } from "./ui.js";
import { noteRilevanti, markdown, estraiPiano } from "./assistente.js";
import { fabbisogno, alimenti } from "./nutrizione.js";
import { carica, revisione, leggiBozza, testoPerCoach } from "./importa-dieta.js";
import { schedaNelCalendario } from "./allenamento.js";

const CHIAVE = "testo_chat";
const leggi = () => { try { return JSON.parse(sessionStorage.getItem(CHIAVE) || "[]"); } catch { return []; } };
const scrivi = (m) => sessionStorage.setItem(CHIAVE, JSON.stringify(m.slice(-30)));
const PER_STILE = {
  bodybuilding: "Con la panca non sento il petto, cosa cambio?",
  powerlifting: "Come imposto un ciclo per aumentare squat, panca e stacco?",
  calisthenics: "Come arrivo alla prima trazione o al primo muscle-up?",
  pesistica: "Come miglioro la tecnica dello strappo?",
  fitness: "Quanto devo allenarmi a settimana per stare in salute?",
  ibrido: "Come combino corsa e pesi senza perdere muscolo?",
};
const SUGGERIMENTI = () => [["dieta", "Dieta", "Fammi una dieta in base al mio profilo e ai miei orari"], ["allenamento", "Scheda", "Crea una scheda adatta al mio profilo"], ["assistente", "Tecnica", PER_STILE[S.profilo?.stile] || PER_STILE.bodybuilding], ["cerca", "Proteine", "Quante proteine mi servono?"], ["piu", "Integratori", "Quali integratori hanno senso per me?"], ["allega", "La mia dieta", "Hai già una dieta? Carica foto o PDF", "carica"]];

// esercizi da mandare all'IA: i principali più quelli tipici del tipo di allenamento (max ~150 righe)
function listaEsercizi() {
  const st = S.profilo?.stile;
  const extra = st === "calisthenics" ? (e) => e.a === "Corpo libero" && e.c === "Forza"
    : st === "pesistica" ? (e) => e.c === "Sollevamento olimpico"
    : st === "powerlifting" ? (e) => e.c === "Powerlifting"
    : st === "ibrido" || st === "fitness" ? (e) => e.c === "Cardio" || e.c === "Pliometria" : () => false;
  const l = S.esercizi.filter((e) => e.top).concat(S.esercizi.filter((e) => !e.top && extra(e)).slice(0, 60));
  return l.map((e) => `${e.id} | ${e.n}`).join("\n");
}
function testoProfilo(A) {
  const p = S.profilo || {}, f = fabbisogno(p), c = S.consensi;
  const r = [`Età: ${p.anno_nascita ? new Date().getFullYear() - p.anno_nascita : "?"} anni`, `Sesso: ${p.sesso || "?"}`];
  if (c.salute?.accettato) { r.push(`Altezza: ${p.altezza_cm || "?"} cm`, `Peso: ${p.peso_kg || "?"} kg`); if (p.limitazioni) r.push(`Limitazioni: ${p.limitazioni}`); }
  else r.push("Dati sulla salute: non condivisi (dai solo indicazioni generali, niente calcoli personali di calorie)");
  r.push(`Obiettivo: ${p.obiettivo}`, `Tipo di allenamento: ${p.stile || "bodybuilding"}`, `Livello: ${p.livello}`, `Allenamenti a settimana: ${p.allenamenti_sett}`,
    `Sveglia: ${p.sveglia || "?"}, a letto: ${p.a_letto || "?"}`, `Lavoro: ${p.lavoro_dalle ? `${p.lavoro_dalle}-${p.lavoro_alle}` : "non indicato"}`, `Pausa pranzo: ${p.pausa_pranzo || "?"}`,
    `Ora allenamento: ${p.ora_allenamento || "?"}`, `Pesce a settimana: ${p.pesce_sett ?? "?"}`, `Pasti uguali richiesti: ${p.pasti_uguali ? p.pasti_uguali.split(",").map((k) => ({ pranzo_cena: "pranzo e cena identici", colazione_sera: "colazione e spuntino serale identici", ogni_giorno: "stessi pasti ogni giorno" })[k]).join(", ") : "no, preferisce varietà"}`, `Cibi preferiti o da evitare: ${p.preferenze_cibo || "non indicati"}`, `Vegano: ${p.vegano ? "sì" : "no"}`, `Caffeina: ${p.caffeina_ok === false ? "preferisce evitarla" : "ok"}`);
  if (p.dieta_personale && A) r.push(`Dieta personale (caricata dalla persona, la vuole mantenere: proponi solo modifiche facoltative): ${testoPerCoach(p.dieta_personale, A, 1400)}`);
  if (f && c.salute?.accettato) r.push(`Stima già calcolata dall'app: mantenimento ${f.mantenimento} kcal, obiettivo ${f.kcal} kcal, proteine ${f.p} g`);
  return r.join("\n");
}

export async function render(el) {
  const c = S.consensi;
  if (!c.ia?.accettato) {
    el.innerHTML = `<main class="stack"><header class="head"><h1>Assistente IA</h1></header><section class="card stack-s"><p>Per usare l'assistente serve il tuo consenso.</p>
    <p class="small muted">Le tue domande e i dati del profilo necessari, senza email, vengono elaborati da un modello di intelligenza artificiale (Groq, server negli USA). Non scrivere nomi, indirizzi o dati di salute che non servono. Le risposte sono generate automaticamente e possono contenere errori.</p>
    <button class="btn primario pieno" id="ok">Attiva l'assistente</button></section></main>`;
    $("#ok").onclick = async () => { await prova(() => db.daiConsenso("ia", true)); S.consensi = await db.consensi(); render(el); };
    return;
  }
  const avvisoVisto = localStorage.getItem("testo_avviso_ia") === "1";
  const msgs = leggi();
  el.innerHTML = `<main class="stack chat-pagina">
  <header class="head"><div class="stack-s" style="gap:4px"><h1>Coach IA</h1><span class="etichetta">Risposte basate sugli studi dell'archivio</span></div>${msgs.length ? `<button class="btn piccolo" id="nuova">${icona("piu", 16)} Nuova</button>` : ""}</header>
  ${avvisoVisto ? "" : `<section class="avviso-ia"><span class="etichetta warn">Prima di iniziare</span><p class="small">Le risposte sono generate da un'<b>intelligenza artificiale</b> sulla base di studi scientifici. Possono contenere errori e non sostituiscono il parere di un medico o di un dietista.</p><button class="btn piccolo" id="capito">Ho capito</button></section>`}
  ${leggiBozza() ? `<section class="avviso-ia"><span class="etichetta">Dieta caricata, non ancora salvata</span><p class="small">Controlla gli alimenti e scegli se usarla come tua dieta.</p><button class="btn primario piccolo" id="rivedi">Rivedi e salva</button></section>` : ""}
  <div class="chat" id="chat">${msgs.length ? msgs.map(bolla).join("") : `<div class="chat-vuota"><div class="chat-intro"><span class="chat-logo">${icona("assistente", 26)}</span><p><b>Chiedimi di allenamento, dieta, integratori e recupero.</b><br><span class="small muted">Rispondo con i tuoi dati del profilo e cito gli studi.</span></p></div>
    <div class="sugg">${SUGGERIMENTI().map(([ic, t, q, speciale]) => `<button ${speciale ? "data-carica" : `data-s="${esc(q)}"`}><span class="sugg-ic">${icona(ic, 16)}</span><b>${t}</b><span>${esc(q)}</span></button>`).join("")}</div></div>`}</div>
  <form id="f" class="chat-input"><label class="allega" title="Carica la tua dieta (foto o PDF)"><input type="file" id="file-dieta" accept="image/*,application/pdf" hidden><span class="sr">Carica la tua dieta</span>${icona("allega", 20)}</label><label class="sr" for="d">Domanda</label><textarea id="d" rows="1" placeholder="Scrivi una domanda…"></textarea><button class="invia" aria-label="Invia">${icona("invia", 18)}</button></form>
  <p class="xs muted" style="text-align:center">L'IA può sbagliare e non sostituisce il medico. Sul doping parla solo dei rischi.</p></main>`;
  $("#capito") && ($("#capito").onclick = () => { localStorage.setItem("testo_avviso_ia", "1"); render(el); });
  $("#nuova") && ($("#nuova").onclick = () => { scrivi([]); render(el); });
  $$("[data-s]", el).forEach((b) => (b.onclick = () => invia(el, b.dataset.s)));
  // dieta personale: foto o PDF
  const dopo = (esito, testo) => {
    const msgs = leggi();
    if (esito === "salvata") { msgs.push({ role: "assistant", content: "**Dieta salvata.** I tuoi pasti sono nel **Calendario**, ogni giorno, con l'orario che puoi cambiare. Quando mangi un pasto metti la spunta: solo allora i suoi macro entrano nella **Dieta**. Se vuoi un parere o delle modifiche, chiedimelo pure: la dieta resta tua. Se vuoi un parere o delle modifiche, chiedimelo pure: la dieta resta tua." }); scrivi(msgs); }
    if (esito === "parere") return invia(el, `Ho caricato la mia dieta e voglio mantenerla. Dimmi cosa va bene e, se vuoi, al massimo 3 modifiche facoltative.\n\n${testo}`);
    render(el);
  };
  const inp = $("#file-dieta");
  inp.onchange = () => { const file = inp.files?.[0]; inp.value = ""; carica(file, dopo); };
  $$("[data-carica]", el).forEach((b) => (b.onclick = () => inp.click()));
  $("#rivedi") && ($("#rivedi").onclick = () => revisione(dopo));
  attivaPiani(el);
  $("#f").onsubmit = (e) => { e.preventDefault(); const t = $("#d").value.trim(); if (t) invia(el, t); };
  const pre = sessionStorage.getItem("testo_domanda"); if (pre) { sessionStorage.removeItem("testo_domanda"); $("#d").value = pre; }
  const cresci = () => { const t = $("#d"); t.style.height = "auto"; t.style.height = Math.min(140, t.scrollHeight) + "px"; };
  $("#d").oninput = cresci; if ($("#d").value) cresci();
  $("#d").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); $("#f").requestSubmit(); } };
  const ultimo = $("#chat").lastElementChild; ultimo?.scrollIntoView({ block: "start" });
}
function bolla(m, i) {
  if (m.role === "user") return `<div class="msg-utente">${esc(m.content)}</div>`;
  const { testo, piano } = estraiPiano(m.content);
  return `<div class="msg-ia stack-s"><span class="etichetta-ia">Coach IA</span><div class="corpo-testo small">${markdown(testo)}</div>
  ${piano ? cardPiano(piano, i) : ""}
  ${m.fonti?.length ? `<div class="row wrap" style="gap:6px">${m.fonti.map((f) => `<span class="fonte">${esc(f)}</span>`).join("")}</div>` : ""}
  <span class="xs muted">Generato dall'IA · verifica le fonti citate</span></div>`;
}
function cardPiano(piano, i) {
  if (piano.tipo === "calendario" && Array.isArray(piano.voci)) {
    const n = piano.voci.length;
    return `<div class="card piatta mirino stack-s"><b class="small">Piano giornaliero · ${n} voci</b><ul class="lista xs">${piano.voci.slice(0, 12).map((v) => `<li><span class="mono">${esc(v.ora)}</span> ${esc(v.titolo)} <span class="muted">· ${(v.giorni || []).map((g) => GIORNI_L[g]?.slice(0, 3)).join(" ")}</span></li>`).join("")}</ul><div class="grid2"><button class="btn primario" data-salva="${i}">Mi piace, salvalo</button><button class="btn" data-cambia>Cambia qualcosa</button></div></div>`;
  }
  if (piano.tipo === "scheda" && Array.isArray(piano.schede)) {
    return `<div class="card piatta mirino stack-s"><b class="small">Schede di allenamento · ${piano.schede.length}</b><ul class="lista xs">${piano.schede.map((s) => `<li><b>${esc(s.nome)}</b> ${(Array.isArray(s.giorni) ? s.giorni : s.giorno != null ? [s.giorno] : []).map((g) => GIORNI_L[g]).filter(Boolean).map((g) => "· " + g).join(" ")}<br><span class="muted">${(s.esercizi || []).map((e) => `${esc(S.mappaEs.get(e.id)?.n || e.id)} ${e.serie}×${esc(e.ripetizioni)}`).join(" · ")}</span></li>`).join("")}</ul><div class="grid2"><button class="btn primario" data-salva="${i}">Mi piace, salvale</button><button class="btn" data-cambia>Cambia qualcosa</button></div></div>`;
  }
  return "";
}
function attivaPiani(el) {
  $$("[data-cambia]", el).forEach((b) => (b.onclick = () => { $("#d").value = "Vorrei cambiare: "; $("#d").focus(); }));
  $$("[data-salva]", el).forEach((b) => (b.onclick = async () => {
    const m = leggi()[+b.dataset.salva]; const { piano } = estraiPiano(m.content);
    if (piano.tipo === "calendario") {
      const valide = piano.voci.filter((v) => /^\d{1,2}:\d{2}$/.test(v.ora) && v.titolo);
      const sostituisci = await conferma(`Aggiungo ${valide.length} voci al calendario, con i promemoria. Vuoi prima togliere le voci create in precedenza da piani o giornata tipo?`, "Sì, sostituisci");
      await prova(async () => {
        if (sostituisci) for (const v of (await db.voci()).filter((x) => ["assistente", "giornata"].includes(x.origine))) await db.eliminaVoce(v.id);
        for (const v of valide) await db.aggiungiVoce({ titolo: String(v.titolo).slice(0, 80), ora: v.ora.padStart(5, "0"), tipo: ["pasto", "integratore", "allenamento", "recupero", "altro"].includes(v.tipo) ? v.tipo : "altro", dettaglio: v.dettaglio ? String(v.dettaglio).slice(0, 300) : null, giorni: (v.giorni || [1, 2, 3, 4, 5, 6, 0]).filter((g) => g >= 0 && g <= 6), promemoria: true, anticipo_min: v.tipo === "allenamento" ? 30 : 0, origine: "assistente" });
      }, "Salvato nel calendario, con i promemoria.");
      b.closest(".card").innerHTML = `<b class="small ok">Salvato nel calendario</b><a class="btn piccolo" href="#calendario">Apri il calendario ›</a>`;
    } else {
      await prova(async () => {
        for (const s of piano.schede) {
          const giorni = (Array.isArray(s.giorni) ? s.giorni : [s.giorno]).filter((g) => g != null && g !== "").map(Number).filter((g) => Number.isInteger(g) && g >= 0 && g <= 6);
          const r = await db.salvaScheda({ nome: String(s.nome).slice(0, 60), giorni: [...new Set(giorni)], esercizi: (s.esercizi || []).filter((e) => S.mappaEs.has(e.id)).map((e) => ({ id: e.id, serie: +e.serie || 3, ripetizioni: String(e.ripetizioni || "8-12") })) });
          await schedaNelCalendario(r);
        }
      }, "Schede salvate in Allenamento e nel calendario.");
      b.closest(".card").innerHTML = `<b class="small ok">Schede salvate</b><a class="btn piccolo" href="#allenamento">Apri Allenamento ›</a>`;
    }
  }));
}
async function invia(el, testo) {
  const msgs = leggi();
  msgs.push({ role: "user", content: testo }); scrivi(msgs);
  render(el);
  const chat = $("#chat");
  chat.insertAdjacentHTML("beforeend", `<div class="msg-ia card" id="attesa"><span class="etichetta-ia">ASSISTENTE IA</span><p class="small muted puntini">Sto cercando negli studi</p></div>`);
  $("#attesa").scrollIntoView({ block: "end" });
  try {
    const note = await noteRilevanti(msgs.slice(-3).filter((m) => m.role === "user").map((m) => m.content).join(" "));
    const ch = oraCH();
    const r = await db.chiediAssistente({
      messaggi: msgs.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      note, profilo: testoProfilo(await alimenti().catch(() => null)), oggi: `${GIORNI_L[ch.giorno]} ${ch.iso}`,
      esercizi: listaEsercizi(),
    });
    msgs.push({ role: "assistant", content: r.testo || "Nessuna risposta.", fonti: note.map((n) => n.t) });
  } catch (e) {
    msgs.push({ role: "assistant", content: `⚠️ ${e.message}` });
  }
  scrivi(msgs); render(el);
}
