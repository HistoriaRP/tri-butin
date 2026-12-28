// La scène : une dalle de béton sous une lampe, l'objet posé dessus. Un vêtement se montre porté, sur un mannequin moulé sur le corps du jeu.
import * as T from "./lib/three.module.min.js";
const V = (x, y, z) => new T.Vector3(x, y, z), doux = (t) => 1 - (1 - t) ** 3, mou = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), borne = (x, a, b) => Math.min(b, Math.max(a, x));
const ouvrirZip = async (u) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
// parties du corps cachées par ce qu'on porte dessus
const CACHE = { body: ["torse"], legs: ["jambes"], feet: ["pieds"], gloves: ["mains"], headgear: [], mask: [], eyewear: [], vest: [], back: [], hips: ["mains"], armband: [] };
const H = 1.7; // hauteur utile de la scène, en mètres : tout objet y est ramené

export class Scene {
  constructor(toile, bloc, { calme = false, leger = false, vignettes = false } = {}) {
    Object.assign(this, { toile, bloc, calme, leger, geos: new Map(), texs: new Map(), mats: new Map(), objet: null, tour: 0.45, vit: 0, pente: 0.13, zoom: 1, but: { zoom: 1, pente: 0.13 }, marge: { g: 0, d: 0, h: 0, b: 0 }, marge2: { g: 0, d: 0, h: 0, b: 0 }, lumiere: 0, lumiereBut: 0, prise: null, main: 0, px: 0, py: 0, souris: { px: 0, py: 0 }, anims: new Set() });
    const r = this.r = new T.WebGLRenderer({ canvas: toile, antialias: true, alpha: vignettes, powerPreference: "high-performance", preserveDrawingBuffer: vignettes });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = !vignettes; r.shadowMap.type = T.PCFSoftShadowMap;
    const s = this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(26, 1, 0.05, 40); s.environment = this.reflets(); s.environmentIntensity = 0;
    this.lampe = new T.SpotLight("#ffe3bd", 0, 0, 0.72, 0.9, 1.5); this.lampe.position.set(-1.1, 4.3, 2.3); this.lampe.target.position.set(0, 0.7, 0); this.lampe.castShadow = !vignettes; this.lampe.shadow.mapSize.set(leger ? 1024 : 2048, leger ? 1024 : 2048); this.lampe.shadow.radius = 5; this.lampe.shadow.bias = -0.0004; this.lampe.shadow.normalBias = 0.012; this.lampe.shadow.camera.near = 1; this.lampe.shadow.camera.far = 9;
    this.contre = new T.DirectionalLight("#9fc0dc", 0); this.contre.position.set(2.6, 2.4, -3.2); this.face = new T.DirectionalLight("#fff1dc", 0); this.face.position.set(1.4, 1.6, 4.2); this.fond = new T.SpotLight("#e9d9c0", 0, 0, 0.85, 1, 1.3); this.fond.position.set(1.6, 4.6, 0.2); this.fond.target.position.set(0, 1.5, -3.4); s.add(this.fond, this.fond.target);
    s.add(this.lampe, this.lampe.target, this.contre, this.face); this.plateau = new T.Group(); s.add(this.plateau);
    if (!vignettes) { s.background = new T.Color("#0b0a09"); s.fog = new T.Fog("#0b0a09", 7.5, 15); this.decor(); this.peindre(); this.gestes(); this.taille(); addEventListener("resize", () => this.taille()); document.addEventListener("visibilitychange", () => { this.avant = 0; this.reveil(); }); this.reveil(); }
  }
  // ----- décor
  reflets() { // petite pièce sombre avec une grande lampe chaude et une fenêtre froide : ce que le métal reflète
    const s = new T.Scene(), m = (c, i) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide }), p = (w, h, c, i, x, y, z) => { const a = new T.Mesh(new T.PlaneGeometry(w, h), m(c, i)); a.position.set(x, y, z); a.lookAt(0, 0, 0); s.add(a); };
    s.add(new T.Mesh(new T.BoxGeometry(12, 8, 12), new T.MeshBasicMaterial({ color: "#37322b", side: T.BackSide }))); p(4, 2.4, "#ffdcae", 9, -2.5, 3.8, 2.5); p(1.6, 4, "#a9c8e4", 5, 5.4, 1, -2.5); p(3, 1, "#fff2df", 2.4, 1.5, 0.5, 5.8); p(12, 12, "#1b1814", 1, 0, -3.9, 0);
    const g = new T.PMREMGenerator(this.r), t = g.fromScene(s, 0.035).texture; g.dispose(); return t;
  }
  matiere(f, rep) { const t = new T.TextureLoader().load(f, () => this.reveil()); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  decor() {
    const R = 1.1, Z = -3.4, n = 24, f = [[9, 0], [Z + R, 0], ...Array.from({ length: n }, (_, i) => { const a = ((i + 1) / n) * Math.PI / 2; return [Z + R - Math.sin(a) * R, R - Math.cos(a) * R]; }), [Z, 8]]; // sol et mur d'un seul tenant
    const A = (Math.PI / 2) * R; this.profil = (d) => { if (d < 0) return [Z + R - d, 0.004]; const a = Math.min(d, A) / R; return [Z + R - Math.sin(a) * (R - 0.006), R - Math.cos(a) * (R - 0.006) + Math.max(0, d - A)]; }; // d : longueur le long du mur depuis le pied de la courbe
    const P = [], U = [], I = []; let d = 0; f.forEach(([z, y], i) => { if (i) d += Math.hypot(z - f[i - 1][0], y - f[i - 1][1]); for (const x of [-11, 11]) { P.push(x, y, z); U.push(x / 3.2, d / 3.2); } if (i) { const a = i * 2 - 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    this.sol = new T.Mesh(g, new T.MeshStandardMaterial({ map: this.matiere("matiere/beton.webp", 1), bumpMap: this.matiere("matiere/beton.webp", 1), bumpScale: 1.4, color: "#d9d2c6", roughness: 0.93, envMapIntensity: 0.4, side: T.DoubleSide })); this.sol.receiveShadow = true; this.s.add(this.sol);
    this.peinture = document.createElement("canvas"); this.peinture.width = this.peinture.height = 1024; this.marqueT = new T.CanvasTexture(this.peinture); this.marqueT.colorSpace = T.SRGBColorSpace; this.marqueT.anisotropy = 8;
    this.marque = new T.Mesh(new T.PlaneGeometry(3.5, 3.5), new T.MeshStandardMaterial({ map: this.marqueT, transparent: true, roughness: 0.85, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); this.marque.rotation.x = -Math.PI / 2; this.marque.position.y = 0.003; this.marque.receiveShadow = true; this.s.add(this.marque);
    this.nomC = document.createElement("canvas"); this.nomT = new T.CanvasTexture(this.nomC); this.nomT.colorSpace = T.SRGBColorSpace; this.nomMur = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 20), new T.MeshStandardMaterial({ map: this.nomT, transparent: true, opacity: 0.62, roughness: 0.9, envMapIntensity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); this.nomR = 0.3; this.s.add(this.nomMur);
    const k = this.leger ? 70 : 150, q = new Float32Array(k * 3); this.grains = Array.from({ length: k }, (_, i) => { q[i * 3] = (Math.random() - 0.5) * 3.6; q[i * 3 + 1] = Math.random() * 3; q[i * 3 + 2] = (Math.random() - 0.5) * 3 + 0.4; return [Math.random() * 6.3, 0.4 + Math.random()]; });
    const pg = new T.BufferGeometry(); pg.setAttribute("position", new T.BufferAttribute(q, 3)); const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#fff0"); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.poussiere = new T.Points(pg, new T.PointsMaterial({ map: new T.CanvasTexture(c), color: "#ffdcae", size: 0.013, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); this.s.add(this.poussiere);
  }
  user(x, w, h) { x.globalCompositeOperation = "destination-out"; for (let i = 0; i < 5200; i++) { x.globalAlpha = Math.random(); const r = Math.random() ** 5 * h * 0.012 + 0.5, a = Math.random() * w, b = Math.random() * h; x.beginPath(); if (i % 9) x.ellipse(a, b, r, r * (0.4 + Math.random()), Math.random() * 3, 0, 7); else x.rect(a, b, h * 0.09 * Math.random(), 1.2); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; } // peinture usée
  peindre() { // cercle gradué au sol, sous l'objet
    const c = this.peinture, x = c.getContext("2d"); x.clearRect(0, 0, 1024, 1024); x.save(); x.translate(512, 512); x.strokeStyle = "#d8caa8"; x.lineWidth = 7; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(0, 0, 392, (i * Math.PI) / 2 + 0.07, ((i + 1) * Math.PI) / 2 - 0.07); x.stroke(); }
    x.lineWidth = 3; for (let i = 0; i < 72; i++) { const a = (i * Math.PI) / 36, l = i % 9 ? 12 : 30; x.beginPath(); x.moveTo(Math.cos(a) * 408, Math.sin(a) * 408); x.lineTo(Math.cos(a) * (408 + l), Math.sin(a) * (408 + l)); x.stroke(); } x.restore(); this.user(x, 1024, 1024); this.marqueT.needsUpdate = true;
  }
  nommer(t) { // le nom du rayon, peint au pochoir en grand sur le mur, derrière l'objet
    if (t === this.nomDit) return; this.nomDit = t; const c = this.nomC, x = c.getContext("2d"), F = '300px "Saira Stencil One"'; x.font = F; const mots = t.toUpperCase().split(" "), l = []; for (const m of mots) { const d = l[l.length - 1]; if (d && (d + " " + m).length <= 11) l[l.length - 1] += " " + m; else l.push(m); }
    const w = Math.max(...l.map((q) => x.measureText(q).width), 900); c.width = w + 40; c.height = l.length * 262 + 40; x.font = F; x.fillStyle = "#d8caa8"; x.textAlign = "center"; x.textBaseline = "middle"; l.forEach((q, i) => x.fillText(q, c.width / 2, 20 + 262 * (i + 0.53))); this.user(x, c.width, c.height); this.nomR = c.height / c.width; this.nomT.dispose(); this.nomT.needsUpdate = true; this.reveil();
  }
  // ----- chargement
  geo(id) { if (!this.geos.has(id)) this.geos.set(id, this.lireGeo(id).catch((e) => { this.geos.delete(id); throw e; })); const p = this.geos.get(id); this.geos.delete(id); this.geos.set(id, p); return p; }
  async lireGeo(id) {
    const u = await ouvrirZip(await this.bloc(id)), b = u.buffer, l = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + l))); let o = 4 + l; const n = h.n, q = new Uint16Array(b, o, n * 3); o += n * 6 + ((4 - ((n * 6) % 4)) % 4);
    const uv = new Uint16Array(b, o, n * 2); o += n * 4; const ix = h.b === 2 ? new Uint16Array(b, o, h.i) : new Uint32Array(b, o, h.i); o += h.i * h.b + ((4 - ((h.i * h.b) % 4)) % 4); const no = new Int8Array(b, o, n * 3); o += n * 3 + ((4 - ((n * 3) % 4)) % 4); const ub = h.w && new Uint16Array(b, o, n * 2), p = new Float32Array(n * 3); for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; } /* faces tournées vers l'extérieur */ for (let i = 0; i < n * 3; i++) p[i] = h.mn[i % 3] + (q[i] / 65535) * h.e[i % 3];
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("normal", new T.BufferAttribute(no, 3, true)); g.setAttribute("uv", new T.Float16BufferAttribute(uv, 2)); if (ub) g.setAttribute("uvb", new T.Float16BufferAttribute(ub, 2)); g.setIndex(new T.BufferAttribute(ix, 1)); h.s.forEach((s, i) => g.addGroup(s[0], s[1], i)); g.computeBoundingBox(); g.userData = h; return g;
  }
  tex(id, couleur) {
    const k = id + (couleur ? "c" : ""); if (!this.texs.has(k)) this.texs.set(k, (async () => { const t = new T.Texture(await createImageBitmap(new Blob([await this.bloc(id)], { type: "image/webp" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" })); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = this.leger ? 4 : 8; if (couleur) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; })().catch((e) => { this.texs.delete(k); throw e; }));
    const p = this.texs.get(k); this.texs.delete(k); this.texs.set(k, p); return p;
  }
  uni(c) { const x = new T.Color(c), t = new T.DataTexture(new Uint8Array([x.r * 255, x.g * 255, x.b * 255, 255]), 1, 1); t.needsUpdate = true; return t; }
  async mur(l) { // mur du jeu : quatre matières répétées, mélangées par un masque ; l'ombre des coins par-dessus
    const t = await Promise.all(l.slice(0, 6).map((x, i) => (x && x[0] !== "#" ? this.tex(x, i < 4).catch(() => this.uni("#777")) : this.uni(x || ["#777", "#777", "#777", "#777", "#000", "#fff"][i])))), m = new T.MeshStandardMaterial({ map: t[0], roughness: 0.92, envMapIntensity: 0.7, side: T.DoubleSide }), e = (l[6] || []).map(([a, b]) => new T.Vector2(a, b)); while (e.length < 4) e.push(new T.Vector2(1, 1));
    m.userData.t = t; m.customProgramCacheKey = () => "mur"; m.onBeforeCompile = (p) => { ["c1", "c2", "c3", "mq", "om"].forEach((n, i) => { p.uniforms[n] = { value: t[i + 1] }; }); p.uniforms.rp = { value: e };
      p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 uvb; varying vec2 vB;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvB = uvb;");
      p.fragmentShader = p.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D c1, c2, c3, mq, om; uniform vec2 rp[4]; varying vec2 vB;").replace("#include <map_fragment>", "vec3 q = texture2D(mq, vB).rgb; diffuseColor.rgb *= mix(mix(mix(texture2D(map, vMapUv * rp[0]).rgb, texture2D(c1, vMapUv * rp[1]).rgb, q.r), texture2D(c2, vMapUv * rp[2]).rgb, q.g), texture2D(c3, vMapUv * rp[3]).rgb, q.b) * mix(1., texture2D(om, vB).g, .75);"); }; return m;
  }
  async mat(l, tissu) {
    if (l.length > 5) return this.mur(l); const [c, n, s, drap] = l; // drap : 1 = découpe (cheveux, filet), 2 = verre
    const m = new T.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: T.DoubleSide, envMapIntensity: 1 }); m.color.set(typeof c === "string" && c[0] === "#" ? c : c ? "#fff" : "#77706a");
    await Promise.all([c && c[0] !== "#" && this.tex(c, true).then((t) => { m.map = t; }), n && this.tex(n).then((t) => { m.normalMap = t; m.normalScale.set(0.9, 0.9); }), s && this.tex(s).then((t) => { m.roughnessMap = m.metalnessMap = t; m.roughness = 1; m.metalness = 0.75; })].map((p) => p && p.catch?.(() => 0)));
    if (drap & 2) { m.transparent = true; m.opacity = 0.38; m.roughness = 0.08; m.metalness = 0; m.depthWrite = false; } else if (drap & 1) { m.alphaTest = 0.4; } if (tissu && s && !(drap & 2)) { m.metalness = 0.3; m.envMapIntensity = 0.75; m.customProgramCacheKey = () => "tissu"; m.onBeforeCompile = (p) => { p.fragmentShader = p.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.5, 1., roughnessFactor);"); }; } return m; // un vêtement ne brille pas comme du métal
  }
  async corps() { return (this.corpsP ??= (async () => { const g = {}; for (const [n, id, mats] of this.pieces || []) { const m = new T.MeshStandardMaterial({ color: "#6a6358", roughness: 0.96, envMapIntensity: 0.55 }); m.userData.corps = 1; if (mats) this.tex(mats).then((t) => { m.normalMap = t; m.normalScale.set(0.7, 0.7); m.needsUpdate = true; this.reveil(); }).catch(() => 0); const q = await this.geo(id), P = q.attributes.position, N = q.attributes.normal; if (n !== "tete" && !q.userData.mince) { q.userData.mince = 1; for (let i = 0; i < P.count; i++) { const f = -0.014 * borne((0.6 - Math.abs(P.getX(i))) / 0.08, 0, 1); P.setXYZ(i, P.getX(i) + N.getX(i) * f, P.getY(i) + N.getY(i) * f, P.getZ(i) + N.getZ(i) * f); } } /* aminci sous les vêtements, sauf les doigts */ const a = new T.Mesh(q, q.groups.map(() => m)); /* par sections : sans cheveux ni barbe */ a.castShadow = a.receiveShadow = true; g[n] = a; } return g; })()); }
  // ----- objet : { geo, mats: [[c, n, s, drap]…], porte: "body" | 0, avec: [autres vêtements portés en même temps] }
  async monter(o) {
    const L = [o, ...(o.avec || [])], [c, ...P] = await Promise.all([o.porte ? this.corps() : null, ...L.map(async (x) => { const [g, m] = await Promise.all([this.geo(x.geo), Promise.all(x.mats.map((y) => this.mat(y, x.porte || x.tissu)))]), a = new T.Mesh(g, m); a.castShadow = a.receiveShadow = true; return a; })]), G = new T.Group(), b = P[0].geometry.boundingBox.clone(); G.add(...P);
    if (o.porte && c) for (const [n, p] of Object.entries(c)) if (!L.some((x) => (CACHE[x.porte] || []).includes(n))) G.add(p.clone()); if (o.avec) b.set(V(-0.45, 0, -0.3), V(0.45, 1.85, 0.3));
    const t = b.getSize(V()), ce = b.getCenter(V()); G.userData = { boite: b, taille: t, centre: ce, porte: !!o.porte, cle: o.geo };
    if (o.porte) { G.rotation.y = Math.PI; const F = new T.Group(); F.add(G); F.userData = G.userData; const buste = /body|vest|back/.test(o.porte) && !o.avec; F.userData.vue = { y: borne(ce.y + (buste ? 0.05 : 0), 0.2, 1.62), r: Math.max(0.19, t.y * (buste ? 0.66 : 0.6)), l: Math.max(0.17, Math.min(t.x, 1.15) * 0.56) }; return F; }
    else { const e = Math.min(H * 0.62 / Math.max(t.x, t.z, t.y * 0.9), 60), P = new T.Group(); G.position.set(-ce.x, -b.min.y, -ce.z); P.scale.setScalar(e); P.add(G); P.userData = { ...G.userData, vue: { y: Math.max(0.12, t.y * e * 0.48), r: Math.max(0.3, t.y * e * 0.66 + Math.hypot(t.x, t.z) * e * 0.1), l: Math.max(0.36, Math.hypot(t.x, t.z) * e * 0.54) } }; return P; }
    return G;
  }
  precharger(o) { return Promise.all([this.geo(o.geo), ...o.mats.flatMap(([c, n, s]) => [c && c[0] !== "#" && this.tex(c, true), n && this.tex(n), s && this.tex(s)])]).catch(() => 0); }
  async poser(o, { sens = 1, garder = false } = {}) { // garder : même objet, autre couleur : pas de mouvement
    const n = (this.demande = (this.demande || 0) + 1); let x; try { x = o ? await this.monter(o) : null; } catch { x = null; } if (n !== this.demande) return x && this.jeter(x), false;
    const vieux = this.objet; this.objet = x; if (x) { this.plateau.add(x); x.traverse((a) => a.isMesh && this.r.initTexture && [].concat(a.material).forEach((m) => m.map && this.r.initTexture(m.map))); }
    if (garder && vieux && x) { this.jeter(vieux); this.reveil(); return true; }
    if (x) { this.but.zoom = 1; this.but.pente = o.haut ?? 0.13; this.tour = o.tour ?? 0.5; this.vit = 0; const v = x.userData.vue; this.vueDe = this.vue || v; this.vue = v; } const t = this.calme ? 1 : 420;
    if (vieux) this.anim(t * 0.7, (k) => { vieux.position.x = (vieux.userData.x0 ??= vieux.position.x) - sens * 2.6 * mou(k); vieux.rotation.y = -sens * k * 0.9; }, () => this.jeter(vieux));
    if (x) { const x0 = x.position.x; x.position.x = x0 + sens * 2.6; this.anim(t, (k) => { x.position.x = x0 + sens * 2.6 * (1 - doux(k)); x.rotation.y = sens * (1 - doux(k)) * 0.9; }); this.anim(t, (k) => { this.vueK = doux(k); }); } this.nettoyer(); this.reveil(); return !!x;
  }
  jeter(x) { x.removeFromParent(); x.traverse((a) => { if (a.isMesh && a.geometry.userData?.s) for (const m of [].concat(a.material)) if (!m.userData.corps) m.dispose(); }); }
  nettoyer() { const vivants = new Set(); this.objet?.traverse((a) => { if (a.isMesh) { vivants.add(a.geometry); for (const m of [].concat(a.material)) for (const t of m.userData.t || [m.map, m.normalMap, m.roughnessMap]) vivants.add(t); } }); for (const [M, max] of [[this.geos, 60], [this.texs, this.leger ? 60 : 160]]) for (const [k, p] of M) { if (M.size <= max) break; M.delete(k); p.then((v) => (vivants.has(v) || this.garde?.has(k) ? M.set(k, p) : v.dispose())).catch(() => 0); } }
  // ----- mouvement
  anim(ms, f, fin) { const a = { t: 0, ms, f, fin }; f(0); this.anims.add(a); this.reveil(); return a; }
  allumer(oui = true) { this.lumiereBut = oui ? 1 : 0; if (this.calme) this.lumiere = this.lumiereBut; else if (oui) this.vacille = 700; this.reveil(); }
  gestes() {
    const t = this.toile, pts = new Map(); let e0 = 0; t.style.touchAction = "none";
    t.addEventListener("pointerdown", (e) => { t.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); this.prise = performance.now(); this.main = 1; t.classList.add("tient"); this.reveil(); });
    t.addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (e0) this.but.zoom = borne(this.but.zoom * (d / e0), 0.7, 4); e0 = d; } else { this.vit = dx * 0.0085; this.tour += this.vit; this.but.pente = borne(this.but.pente + dy * 0.005, -0.12, 1.25); } this.reveil(); });
    const fin = (e) => { pts.delete(e.pointerId); e0 = 0; if (!pts.size) { this.prise = null; t.classList.remove("tient"); } this.reveil(); }; t.addEventListener("pointerup", fin); t.addEventListener("pointercancel", fin);
    t.addEventListener("wheel", (e) => { e.preventDefault(); this.main = 1; this.but.zoom = borne(this.but.zoom * Math.exp(-e.deltaY * 0.0013), 0.7, 4); this.reveil(); }, { passive: false }); t.addEventListener("dblclick", () => { this.but.zoom = 1; this.but.pente = 0.13; this.reveil(); });
    t.addEventListener("webglcontextlost", (e) => e.preventDefault()); t.addEventListener("webglcontextrestored", () => this.reveil());
  }
  cadrer(m) { Object.assign(this.marge2, m); if (!this.placee) { Object.assign(this.marge, this.marge2); this.placee = true; } this.reveil(); }
  taille() { const w = this.toile.clientWidth || innerWidth, h = this.toile.clientHeight || innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.leger ? 1.5 : 1.75)); this.r.setSize(w, h, false); this.w = w; this.h = h; this.reveil(); }
  reveil() { if (!this.raf && !document.hidden) this.raf = requestAnimationFrame((t) => this.image(t)); }
  image(t) {
    this.raf = 0; const dt = Math.min(50, t - (this.avant || t - 16)); this.avant = t; let bouge = false; const k = 1 - Math.exp(-dt / 130);
    for (const a of this.anims) { a.t += dt; const q = Math.min(1, a.t / a.ms); a.f(q); bouge = true; if (q === 1) { this.anims.delete(a); a.fin?.(); } }
    for (const [o, b, n] of [[this, this.but, "zoom"], [this, this.but, "pente"], [this, this.souris, "px"], [this, this.souris, "py"], ...["g", "d", "h", "b"].map((n) => [this.marge, this.marge2, n])]) if (Math.abs(b[n] - o[n]) > 1e-4) { o[n] += (b[n] - o[n]) * k; bouge = true; }
    if (Math.abs(this.lumiereBut - this.lumiere) > 0.004) { this.lumiere += (this.lumiereBut - this.lumiere) * (1 - Math.exp(-dt / 260)); bouge = true; } let l = this.lumiere; if (this.vacille > 0) { this.vacille -= dt; bouge = true; if (Math.sin(this.vacille * 0.11) * Math.sin(this.vacille * 0.037) > 0.25) l *= 0.25; }
    this.lampe.intensity = 120 * l; this.contre.intensity = 1.8 * l; this.face.intensity = 0.8 * l; this.fond.intensity = 26 * l; this.s.environmentIntensity = 0.05 + 0.6 * l;
    if (!this.prise) { this.vit *= Math.exp(-dt / 320); this.tour += this.vit; if (Math.abs(this.vit) > 1e-4) bouge = true; if (!this.calme && this.objet && this.lumiereBut) { if (this.main > 0) this.main -= dt / 2600; else this.tour += dt * 0.00022; bouge = true; } }
    this.plateau.rotation.y = this.tour;
    if (this.poussiere) { this.poussiere.material.opacity = 0.32 * l; if (!this.calme && l > 0.1) { const p = this.poussiere.geometry.attributes.position; this.grains.forEach(([a, v], i) => { p.array[i * 3 + 1] -= dt * 0.000035 * v; p.array[i * 3] += Math.sin(t * 0.0003 * v + a) * dt * 0.00002; if (p.array[i * 3 + 1] < 0) p.array[i * 3 + 1] = 3; }); p.needsUpdate = true; } }
    const v0 = this.vueDe || this.vue || { y: 0.8, r: 1, l: 1 }, v1 = this.vue || v0, q = this.vueK ?? 1, y = v0.y + (v1.y - v0.y) * q, r = v0.r + (v1.r - v0.r) * q, l2 = v0.l + (v1.l - v0.l) * q, m = this.marge, lw = Math.max(80, this.w - m.g - m.d), lh = Math.max(80, this.h - m.h - m.b);
const f = this.cam, dist = (Math.max(r / lh, l2 / lw) * this.h) / Math.tan((f.fov * Math.PI) / 360) / this.zoom; f.aspect = this.w / this.h; f.position.set(this.px * dist * 0.07, y + Math.sin(this.pente + this.py * 0.035) * dist, Math.cos(this.pente) * dist); if (f.position.y < 0.04) f.position.y = 0.04; f.lookAt(0, y, 0); f.setViewOffset(this.w, this.h, (m.d - m.g) / 2, (m.b - m.h) / 2, this.w, this.h); f.updateProjectionMatrix();
    this.s.fog.near = dist + 3; this.s.fog.far = dist + 10; this.placerNom(f, lw, lh, m); this.r.render(this.s, f); if (bouge || this.prise) this.reveil();
  }
  placerNom(f, lw, lh, m) { // le nom reste dans le haut de l'image, collé au mur ou à sa courbe
    if (!this.nomMur) return; f.updateMatrixWorld(); const tan = Math.tan((f.fov * Math.PI) / 360), vise = ((this.h / 2 - m.h - lh * (m.nom ?? 0.2)) / (this.h / 2)) + (m.h - m.b) / this.h; let d0 = 0, e0 = 9; const v = V(); for (let d = -2.5; d < 4.5; d += 0.02) { const [z, y] = this.profil(d); v.set(0, y, z).applyMatrix4(f.matrixWorldInverse); const e = Math.abs(v.y / -v.z / tan - vise); if (e < e0) { e0 = e; d0 = d; this.loin = -v.z; } }
    const L = Math.min(((2 * tan * this.loin * lw) / this.h) * 0.96, (((2 * tan * this.loin * lh) / this.h) * 0.42) / this.nomR), H = L * this.nomR, k = d0.toFixed(2) + L.toFixed(2) + this.nomR; if (k === this.nomK) return; this.nomK = k; const p = this.nomMur.geometry.attributes.position; for (let i = 0; i <= 20; i++) { const [z, y] = this.profil(d0 + H * (0.5 - i / 20)); for (const j of [0, 1]) p.setXYZ(i * 2 + j, (j - 0.5) * L, y, z + 0.006); } p.needsUpdate = true; this.nomMur.geometry.computeVertexNormals(); this.nomMur.geometry.computeBoundingSphere();
  }
  // ----- petite image d'un objet, fond transparent
  async vignette(o, taille = 160) {
    const x = await this.monter({ ...o, porte: 0, tissu: o.porte }), b = new T.Box3(), S = this.s, f = this.cam; x.rotation.y = o.porte ? Math.PI + 0.42 : 0.62; S.add(x); x.updateMatrixWorld(true); b.setFromObject(x, true); const c = b.getCenter(V()), t = b.getSize(V()); this.r.setPixelRatio(1); this.r.setSize(taille, taille, false); this.lampe.intensity = 80; this.contre.intensity = 1.8; this.face.intensity = 1.5; S.environmentIntensity = 0.9;
    this.lampe.target.position.copy(c); const p = o.porte ? 0.1 : 0.42, d = 6; f.aspect = 1; f.fov = 20; f.position.set(c.x, c.y + Math.sin(p) * d, c.z + Math.cos(p) * d); f.lookAt(c); f.updateMatrixWorld(true); let e = 0; for (const X of [b.min.x, b.max.x]) for (const Y of [b.min.y, b.max.y]) for (const Z of [b.min.z, b.max.z]) { const q = V(X, Y, Z).applyMatrix4(f.matrixWorldInverse); e = Math.max(e, Math.abs(q.x / q.z), Math.abs(q.y / q.z)); } f.fov = (Math.atan(e * (o.porte === "body" ? 0.8 : 0.98)) * 360) / Math.PI; f.clearViewOffset(); f.updateProjectionMatrix();
    this.r.render(S, f); this.jeter(x); this.nettoyer(); return new Promise((ok) => this.toile.toBlob(ok, "image/webp", 0.82));
  }
}
