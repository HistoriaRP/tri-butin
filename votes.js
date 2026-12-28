// Ouverture par mot de passe, fichiers chiffrés, et avis partagés : un dépôt GitHub privé, un fichier par membre (butin/r/NOM.json).
const S = crypto.subtle, dec = new TextDecoder(), enc = new TextEncoder(), d64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), e64 = (u) => btoa(String.fromCharCode(...u)), dodo = (ms) => new Promise((f) => setTimeout(f, ms));
const garde = { lire(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, poser(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigateur privé : les avis partent quand même en ligne */ } }, oter(k) { try { localStorage.removeItem(k); } catch { /* rien à ôter */ } } };
export const simple = (n) => n.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase(), minute = () => Math.floor((Date.now() - Date.UTC(2026, 11, 28)) / 60000);
export let M = null, moi = { v: {} }; export const TOUS = {}; // TOUS : nom -> { v: { objet: [avis, minute] } }
let K, cleK, signaler = () => {}, dire = () => {};
const ouvrir = async (cle, u) => new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, cle, u.subarray(12))), cleDe = (b) => S.importKey("raw", b, "AES-GCM", false, ["decrypt"]);
export async function bloc(id) { // le nom du fichier se déduit de la clé et de l'identifiant
  const i = enc.encode(id), t = new Uint8Array(K.length + i.length); t.set(K); t.set(i, K.length); const h = [...new Uint8Array(await S.digest("SHA-256", t))].slice(0, 11).map((x) => x.toString(16).padStart(2, "0")).join("");
  for (let n = 0; ; n++) try { const r = await fetch(`d/${h.slice(0, 2)}/${h.slice(2)}.bin`); if (!r.ok) throw Object.assign(new Error("fichier " + r.status), { fin: r.status === 404 }); return await ouvrir(cleK, new Uint8Array(await r.arrayBuffer())); } catch (e) { if (e.fin || n > 1) throw e; await dodo(600 * (n + 1)); }
}
export async function entrer(ident, { change, etat }) { // ident : { nom, mdp } ou null pour reprendre la dernière ouverture ; rend le catalogue, ou null si refusé
  ident ??= garde.lire("butin_i"); if (!ident) return null; const r = await fetch("d/k.json", { cache: "no-store" }); if (!r.ok) throw new Error("Le site ne répond pas. Réessaie dans une minute."); const t = await r.json();
  if (ident.nom !== undefined) { const b = new Uint8Array(await S.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: d64(t.sel), iterations: t.iter }, await S.importKey("raw", enc.encode(simple(ident.nom) + ":" + ident.mdp), "PBKDF2", false, ["deriveBits"]), 512)); ident = { i: e64(b.subarray(0, 16)), k: e64(b.subarray(32, 64)) }; }
  const e = t.m.find((x) => x.i === ident.i); if (!e) return null; try { M = JSON.parse(dec.decode(await ouvrir(await cleDe(d64(ident.k)), d64(e.c)))); } catch { return null; }
  K = d64(M.k); cleK = await cleDe(K); garde.poser("butin_i", ident); signaler = change; dire = etat;
  const X = JSON.parse(await new Response(new Blob([await bloc(M.c)]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()); moi = TOUS[M.nom] = Object.assign({ v: {} }, garde.lire("butin_r_" + M.nom)); await relire(); direct(); return X;
}
export async function sortir() { clearTimeout(envoi); if (aEnvoyer()) await envoyer(); garde.oter("butin_i"); location.hash = ""; location.reload(); }
export function voter(id, avis) { if (avis === null) avis = "?"; moi.v[id] = [avis, minute()]; garde.poser("butin_r_" + M.nom, moi); dire("Gardé, envoi dans un instant"); bientot(); } // null : avis retiré, noté « ? »

const SHA = {}, fiche = (n) => simple(n) + ".json"; let enLigne = null, envoi, premier = 0, enCours = false, rate = false, lecture = false, reste = 5000, lent = 1;
async function appel(chemin, o = {}) {
  for (let n = 0; ; n++) {
    const r = await fetch(M.relais.url + "/contents/" + M.relais.d + chemin, { cache: "no-store", ...o, headers: { Accept: "application/vnd.github+json", ...(M.relais.cle ? { Authorization: "Bearer " + M.relais.cle } : {}), ...o.headers } });
    const frein = r.status === 429 || (r.status === 403 && (r.headers.get("retry-after") || r.headers.get("x-ratelimit-remaining") === "0")); reste = +(r.headers.get("x-ratelimit-remaining") ?? reste); if (!frein || n > 3) return r; lent = 4; setTimeout(() => { lent = 1; }, 600000); await dodo(1000 * Math.min(60, +r.headers.get("retry-after") || 20));
  }
}
const reunir = (a, b) => { const v = { ...a.v }; for (const [k, l] of Object.entries(b.v || {})) if (!v[k] || l[1] >= v[k][1]) v[k] = l; return { v }; }, range = (x) => JSON.stringify(Object.entries(x?.v || {}).sort(([a], [b]) => (a < b ? -1 : 1))), aEnvoyer = () => !!M && range(enLigne) !== range(moi); // deux appareils : l'avis le plus récent gagne
async function relire() {
  if (lecture) return; lecture = true; let neuf = false;
  try {
    const r = await appel("r", { cache: "no-cache" }); if (!r.ok && r.status !== 404) throw new Error(r.status); const la = new Map((r.ok ? await r.json() : []).map((f) => [f.name, f.sha])), noms = M.membres.filter((n) => la.has(fiche(n)) && la.get(fiche(n)) !== SHA[n]);
    await Promise.all([0, 1, 2, 3].map(async () => { while (noms.length) { const n = noms.shift(), q = await appel("r/" + fiche(n), { headers: { Accept: "application/vnd.github.raw+json" } }); if (!q.ok) throw new Error(q.status); const x = Object.assign({ v: {} }, await q.json()); SHA[n] = la.get(fiche(n)); neuf = true; if (n === M.nom) { enLigne = x; const y = reunir(x, moi); moi.v = y.v; garde.poser("butin_r_" + n, moi); } else TOUS[n] = x; } }));
    enLigne ??= { v: {} }; lecture = false; if (neuf) signaler(); if (aEnvoyer()) bientot(); else dire("Enregistré");
  } catch { lecture = false; dire("Pas de liaison : tes avis sont gardés ici", true); }
}
async function envoyer() {
  clearTimeout(envoi); premier = 0; if (enCours) return; if (!enLigne) return relire(); // jamais écrire par-dessus un fichier qu'on n'a pas lu
  if (!aEnvoyer()) return dire("Enregistré"); const x = structuredClone(moi), n = Object.keys(x.v).length; enCours = true; dire("Envoi…"); let conflit = false;
  try {
    const r = await appel("r/" + fiche(M.nom), { method: "PUT", body: JSON.stringify({ message: `${M.nom} : ${n} avis sur le butin`, content: e64Long(enc.encode(JSON.stringify(x))), ...(SHA[M.nom] ? { sha: SHA[M.nom] } : {}) }) });
    if (r.ok) { SHA[M.nom] = (await r.json()).content.sha; enLigne = x; rate = false; dire("Enregistré"); } else if (r.status === 409 || r.status === 422) conflit = true; else throw new Error(r.status); // conflit : un autre appareil vient d'écrire, on relit, on réunit, on renvoie
  } catch { rate = true; dire("Pas de liaison : tes avis sont gardés ici", true); }
  enCours = false; if (conflit) { delete SHA[M.nom]; enLigne = null; await dodo(1000 + 2000 * Math.random()); return relire(); } if (aEnvoyer()) bientot(rate ? 30000 : 8000);
}
const e64Long = (u) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
function bientot(d = 8000) { premier ||= Date.now(); clearTimeout(envoi); envoi = setTimeout(envoyer, Math.max(0, Math.min(d * lent, premier + 30000 * lent - Date.now()))); } // GitHub accepte 500 écritures par heure : on groupe les clics
async function direct() { for (;;) { await dodo(reste < 1500 ? 60000 : 12000); if (!document.hidden && !enCours) await relire(); } }
addEventListener("beforeunload", (e) => { if (rate && aEnvoyer()) e.preventDefault(); }); document.addEventListener("visibilitychange", () => { if (M && document.hidden && aEnvoyer()) envoyer(); });
