// Calcoli: fabbisogno, nutrienti del giorno, consigli su integratori, giornata tipo.
let ALIMENTI = null;
export const CAMPI = ["id", "n", "cat", "kcal", "p", "cho", "zu", "fi", "gr", "sat", "sale", "vd", "b12", "vc", "ca", "fe", "mg", "k"];

export async function alimenti() {
  if (ALIMENTI) return ALIMENTI;
  const r = await fetch("dati/alimenti.json");
  const j = await r.json();
  ALIMENTI = j.righe.map((row) => Object.fromEntries(j.campi.map((c, i) => [c, row[i]])));
  ALIMENTI.mappa = new Map(ALIMENTI.map((a) => [a.id, a]));
  for (const a of leggiCache()) if (!ALIMENTI.mappa.has(a.id)) { ALIMENTI.push(a); ALIMENTI.mappa.set(a.id, a); }
  return ALIMENTI;
}

// ---------- prodotti confezionati da Open Food Facts (ricerca online) ----------
const CACHE = "testo_alimenti_extra";
const leggiCache = () => { try { return JSON.parse(localStorage.getItem(CACHE) || "[]"); } catch { return []; } };
export function aggiungiExtra(A, a) {
  if (!a?.id) return;
  if (!A.mappa.has(a.id)) { A.push(a); A.mappa.set(a.id, a); }
  try { const c = leggiCache().filter((x) => x.id !== a.id); c.push(a); localStorage.setItem(CACHE, JSON.stringify(c.slice(-300))); } catch {}
}
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : Math.round(+v * 100) / 100);
const marca = (b) => { const x = (Array.isArray(b) ? b[0] : String(b || "").split(",")[0]) || ""; return x.replace(/^[a-z]{2}:/, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim().slice(0, 40); };
function daOFF(p) {
  const n = p.nutriments || {};
  const kcal = num(n["energy-kcal_100g"]) ?? (n.energy_100g != null ? num(n.energy_100g / 4.184) : null);
  const nome = String(p.product_name_it || p.product_name || "").trim().slice(0, 100);
  if (!nome || kcal == null || num(n.proteins_100g) == null) return null;
  const m = marca(p.brands);
  const giaNelNome = m && nome.toLowerCase().includes(m.toLowerCase().split(" ")[0]);
  return { id: "off:" + p.code, n: m && !giaNelNome ? `${nome} – ${m}` : nome, cat: "Prodotto confezionato", kcal,
    p: num(n.proteins_100g), cho: num(n.carbohydrates_100g), zu: num(n.sugars_100g), fi: num(n.fiber_100g), gr: num(n.fat_100g), sat: num(n["saturated-fat_100g"]), sale: num(n.salt_100g),
    vd: null, b12: null, vc: null, ca: null, fe: null, mg: null, k: null, paesi: (p.countries_tags || []).filter((c) => /switzerland|italy|germany|france/.test(c)).map((c) => c.slice(3)) };
}
export async function cercaOnline(q) {
  const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=30&langs=it,fr,de,en`);
  if (!r.ok) throw new Error("Ricerca online non disponibile ora.");
  const hits = (await r.json()).hits || [];
  const codici = [...new Set(hits.filter((h) => /^\d{6,14}$/.test(h.code || "") && (h.product_name || h.product_name_it)).map((h) => h.code))].slice(0, 8);
  // valori nutritivi prodotto per prodotto, 4 alla volta (Open Food Facts limita le richieste)
  const det = [];
  for (let i = 0; i < codici.length; i += 4) det.push(...await Promise.allSettled(codici.slice(i, i + 4).map((c) => fetch(`https://world.openfoodfacts.org/api/v2/product/${c}?fields=code,product_name,product_name_it,brands,nutriments,countries_tags`).then((x) => x.json()))));
  if (codici.length && det.every((d) => d.status === "rejected")) throw new Error("Troppe ricerche in poco tempo: riprova tra un minuto.");
  const punti = (a) => (a.paesi.includes("switzerland") ? 2 : 0) + (a.paesi.includes("italy") ? 1 : 0);
  return det.map((d) => (d.status === "fulfilled" && d.value?.product ? daOFF({ code: d.value.code, ...d.value.product }) : null)).filter(Boolean).sort((a, b) => punti(b) - punti(a));
}
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const ALIAS = [[/fiocchi di latte|cottage/, "formaggio fresco granulato"], [/\bwhey\b|proteine in polvere|proteine del siero/, "proteine polvere"], [/\buova\b|\buovo intero\b|^uovo$/, "uovo gallina intero crudo"], [/\balbumi\b/, "albume"], [/\bpetto di pollo\b/, "pollo petto"],
  // alimenti che la banca dati svizzera non ha: l'equivalente con gli stessi valori nutritivi
  [/farina (d'|d’|d |di )?avena|\boat flour\b|hafermehl/, "farina avena"], [/\bporridge\b|^avena$|\boats?\b/, "fiocchi avena"], [/crema di riso/, "farina riso"], [/riso (basmati|jasmine|thai|carnaroli|arborio)( secco| crudo)?$/, "riso raffinato secco"], [/riso (venere|nero|rosso)/, "riso integrale secco"],
  [/fesa di tacchino|petto di tacchino/, "tacchino petto crudo"], [/latte di (avena|riso)/, "bevanda base $1"],
  [/olio (evo|extravergine|extra vergine)( di oliva| d'oliva)?/, "olio oliva"], [/patat[ae] (dolc[ei]|american[ae])/, "patata dolce cruda"], [/frutti di bosco/, "bacche crude"]];
export function cerca(lista, q) {
  let qq = norm(String(q || "")).replace(/[’`]/g, "'"); for (const [re, s] of ALIAS) qq = qq.replace(re, s);
  const parole = qq.replace(/\b(d|l|dell|all|nell)'/g, " ").split(/\s+/).filter(Boolean);
  if (!parole.length) return [];
  const radice = (w) => (w.length > 4 ? w.slice(0, -1) : w); // zucchine → zucchin(a), mirtilli → mirtill(o)
  const trovati = lista.filter((a) => { const n = norm(a.n); return parole.every((p) => n.includes(p) || n.includes(radice(p))); })
    .sort((a, b) => norm(a.n).indexOf(radice(parole[0])) - norm(b.n).indexOf(radice(parole[0])) || a.n.length - b.n.length)
    .slice(0, 40);
  return trovati.length ? trovati : abbina(lista, q, 12);
}

// trova gli alimenti della banca dati più simili a un nome scritto liberamente (per le diete caricate)
const VUOTE = new Set(["di", "del", "della", "dei", "con", "al", "alla", "allo", "agli", "e", "in", "per", "tipo", "g", "gr", "ml"]);
export function abbina(lista, nome, n = 6) {
  let qq = norm(String(nome || "")).replace(/[’`]/g, "'");
  for (const [re, s] of ALIAS) qq = qq.replace(re, s);
  qq = qq.replace(/\b(d|l|dell|all|nell)'/g, " ");
  const parole = qq.replace(/[^a-z0-9%' ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !VUOTE.has(w));
  if (!parole.length) return [];
  const radice = (w) => (w.length > 4 ? w.slice(0, -1) : w); // "fiocchi"/"fiocco", "uova"/"uovo"
  const punti = [];
  for (const a of lista) {
    const nn = norm(a.n); let p = 0;
    parole.forEach((w, i) => { if (nn.includes(w)) p += i === 0 ? 3 : 2; else if (nn.includes(radice(w))) p += i === 0 ? 2 : 1; });
    if (p > 0) punti.push([p - nn.length / 200 + (nn.startsWith(radice(parole[0])) ? 1 : 0), a]);
  }
  return punti.sort((x, y) => y[0] - x[0]).slice(0, n).map((x) => x[1]);
}

export function eta(p) { return new Date().getFullYear() - (p?.anno_nascita || 1995); }

// Mifflin-St Jeor × attività, poi obiettivo
export function fabbisogno(p) {
  if (!p?.peso_kg || !p?.altezza_cm) return null;
  const a = eta(p), w = +p.peso_kg, h = +p.altezza_cm;
  const bmr = 10 * w + 6.25 * h - 5 * a + (p.sesso === "donna" ? -161 : 5);
  const att = Math.min(1.75, 1.4 + 0.05 * (+p.allenamenti_sett || 0));
  const mant = bmr * att;
  const fattore = { massa: 1.1, forza: 1.05, definizione: 0.8, ricomposizione: 0.95, mantenimento: 1 }[p.obiettivo] ?? 1;
  const kcal = Math.round(mant * fattore / 10) * 10;
  const gkg = { massa: 1.8, forza: 1.8, definizione: 2.2, ricomposizione: 2.2, mantenimento: 1.6 }[p.obiettivo] ?? 1.6;
  const p_g = Math.round(w * gkg);
  const gr = Math.round(kcal * 0.25 / 9);
  const cho = Math.max(0, Math.round((kcal - p_g * 4 - gr * 9) / 4));
  return { bmr: Math.round(bmr), mantenimento: Math.round(mant), kcal, p: p_g, gr, cho, gkg, att };
}

// Riferimenti: OMS (zuccheri, saturi, sale, fibre) e D-A-CH (vitamine e minerali), adulti
export function riferimenti(p, f) {
  const donna = p?.sesso === "donna";
  const kcal = f?.kcal || (donna ? 2000 : 2500);
  return {
    kcal, p: f?.p || 0, cho: f?.cho || 0, gr: f?.gr || 0,
    zu: Math.round(kcal * 0.10 / 4), sat: Math.round(kcal * 0.10 / 9), sale: 5, fi: 30,
    vd: 20, b12: 4, vc: donna ? 95 : 110, ca: 1000, fe: donna && eta(p) < 51 ? 16 : 11, mg: donna ? 300 : 350, k: 4000,
  };
}
export function somma(righe, mappa) {
  const t = Object.fromEntries(CAMPI.slice(3).map((c) => [c, 0]));
  for (const r of righe) {
    const a = mappa.get(r.alimento); if (!a) continue;
    const f = r.grammi / 100;
    for (const c of CAMPI.slice(3)) t[c] += (+a[c] || 0) * f;
  }
  return t;
}

const hm = (s) => { const [h, m] = String(s || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
const fmt = (min) => { min = ((Math.round(min / 5) * 5) % 1440 + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); };
export { hm, fmt };

export function giorniAllenamento(n) {
  return ({ 1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 0] })[n] || [];
}

// Integratori e vitamine: consigli facoltativi, ognuno con quantità, orario, motivo e fonti
export function consigliIntegratori(p) {
  const out = [];
  const sveglia = hm(p?.sveglia || "07:00");
  const colazione = fmt(sveglia + 30);
  const pranzo = p?.pausa_pranzo || "12:30";
  const mese = new Date().getMonth() + 1;
  const peso = +p?.peso_kg || 75;
  if (["massa", "forza", "mantenimento", "definizione", "ricomposizione"].includes(p?.obiettivo || "massa"))
    out.push({ id: "creatina", titolo: "Creatina monoidrato", qty: "3-5 g", ora: colazione, stelle: "★★★", perche: "L'integratore con più prove per forza e massa muscolare. L'orario non conta: conta prenderla ogni giorno.", avviso: "", fonte: "ISSN 2017 · Integratori" });
  if (mese >= 10 || mese <= 3)
    out.push({ id: "vitd", titolo: "Vitamina D", qty: "800 UI (20 µg)", ora: colazione, stelle: "★★☆", perche: "Da ottobre a marzo in Svizzera il sole non basta per produrla. Si assorbe meglio con un pasto.", avviso: "Dosi più alte solo dopo gli esami del sangue.", fonte: "Tomlinson 2015 · D-A-CH" });
  if ((+p?.pesce_sett || 0) < 2)
    out.push({ id: "omega3", titolo: p?.vegano ? "Omega-3 (olio di alghe)" : "Omega-3 (olio di pesce)", qty: "≈ 1 g EPA+DHA · 3-4 capsule secondo l'etichetta", ora: pranzo, stelle: "★☆☆", perche: "Mangi pesce meno di 2 volte a settimana. Sui muscoli l'effetto è molto piccolo: è soprattutto un aiuto per la salute in generale.", avviso: "Se prendi anticoagulanti chiedi prima al medico.", fonte: "Santo André 2023" });
  if (p?.vegano)
    out.push({ id: "b12", titolo: "Vitamina B12", qty: "secondo il riferimento D-A-CH (4 µg/giorno)", ora: colazione, stelle: "★★★", perche: "Con un'alimentazione vegana la B12 manca quasi del tutto: è necessaria.", avviso: "Falla controllare ogni tanto dal medico.", fonte: "D-A-CH" });
  if (p?.caffeina_ok !== false && (+p?.allenamenti_sett || 0) > 0)
    out.push({ id: "caffeina", titolo: "Caffeina prima dell'allenamento", qty: `≈ ${Math.round(peso * 3 / 10) * 10} mg (3 mg/kg) · 2-3 caffè`, ora: fmt(hm(p?.ora_allenamento || "18:00") - 45), giorni: giorniAllenamento(+p?.allenamenti_sett), stelle: "★★★", perche: "Aumenta un po' forza e potenza, 30-60 minuti prima.", avviso: "Mai oltre 400 mg al giorno. Se dormi male o ti alleni la sera tardi, evitala.", fonte: "ISSN 2021" });
  return out;
}
export const DA_EVITARE = [
  { titolo: "Vitamine C ed E ad alte dosi", perche: "Possono frenare gli adattamenti all'allenamento.", fonte: "Bjørnsen 2016" },
  { titolo: "Ferro senza esami", perche: "Senza carenza non serve e in eccesso fa male: solo se lo indica il medico.", fonte: "Rubeor 2018" },
  { titolo: "Multivitaminico se mangi in modo vario", perche: "Non migliora prestazione né salute se non hai carenze.", fonte: "Heffernan 2019" },
];

// Giornata tipo costruita sugli orari della persona
export function giornataTipo(p) {
  const f = fabbisogno(p);
  const all = giorniAllenamento(+p.allenamenti_sett || 0);
  const riposo = [0, 1, 2, 3, 4, 5, 6].filter((g) => !all.includes(g));
  const sveglia = hm(p.sveglia || "07:00"), letto = hm(p.a_letto || "23:00");
  const ora_all = hm(p.ora_allenamento || "18:00");
  const pranzo = hm(p.pausa_pranzo || "12:30");
  const colazione = sveglia + 30;
  const kcal = f?.kcal, prot = f?.p;
  const quota = (q) => (kcal ? ` · circa ${Math.round(kcal * q / 10) * 10} kcal, ${Math.round(prot * q)} g di proteine` : "");
  const v = [];
  const tutti = [1, 2, 3, 4, 5, 6, 0];
  v.push({ giorni: tutti, ora: fmt(colazione), tipo: "pasto", titolo: "Colazione", dettaglio: "Proteine + carboidrati: es. yogurt greco, fiocchi d'avena, frutta" + quota(0.22) });
  if (pranzo - colazione > 240) v.push({ giorni: tutti, ora: fmt((colazione + pranzo) / 2), tipo: "pasto", titolo: "Spuntino", dettaglio: "Es. ricotta o skyr con frutta e frutta secca" + quota(0.12) });
  v.push({ giorni: tutti, ora: fmt(pranzo), tipo: "pasto", titolo: "Pranzo", dettaglio: "Carne, pesce, uova o legumi + riso/pasta/patate + verdura" + quota(0.28) });
  if (all.length) {
    v.push({ giorni: all, ora: fmt(ora_all - 90), tipo: "pasto", titolo: "Pre-allenamento", dettaglio: "Carboidrati facili e poche fibre: es. pane e miele, banana" + quota(0.1) });
    v.push({ giorni: all, ora: fmt(ora_all), tipo: "allenamento", titolo: "Allenamento", dettaglio: "Apri la scheda del giorno in Allenamento", anticipo_min: 30 });
    const cena = Math.min(ora_all + 90, letto - 120);
    v.push({ giorni: all, ora: fmt(cena), tipo: "pasto", titolo: "Cena (dopo l'allenamento)", dettaglio: "Almeno 30-40 g di proteine + carboidrati per recuperare" + quota(0.28) });
  }
  if (riposo.length) v.push({ giorni: riposo, ora: fmt(Math.min(19 * 60 + 30, letto - 150)), tipo: "pasto", titolo: "Cena", dettaglio: "Giorno di riposo: stesse proteine, un po' meno carboidrati" + quota(0.28) });
  v.push({ giorni: tutti, ora: fmt(letto), tipo: "recupero", titolo: "A letto", dettaglio: "Obiettivo 7-9 ore di sonno per recuperare", anticipo_min: 30 });
  return v.map((x) => ({ promemoria: true, anticipo_min: 0, origine: "giornata", ...x }));
}
