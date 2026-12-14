// Module du projet AT-PLAST (chargé par le moteur « visionneuse-3d » via config.module).
// Ajoute à l'interface du moteur :
//   - le catalogue de la gamme AT-PLAST (familles, produits, variantes de maille) avec fiche et repères annotés ;
//   - une démonstration par produit (anses rabattables et gerbage, couvercle, plateaux dans le panier,
//     assemblage EURO, inserts MODUL verrouillés en 1/8 de tour, plateaux horlogers, TraçaFIX) ;
//   - le cycle de lavage du produit choisi sur la ligne : lecture de l'étiquette code-barres, chargement,
//     lavage avec rotation du berceau et aspersion, soufflage et égouttage, dépose robotisée (plateaux MODUL).
// Le GLB est exporté de Blender (scripts/atp_export_glb.py) : nœuds « VX_* ». Repère Blender (X, Y, Z haut)
// converti en three.js par B(x, y, z) = (x, z, −y).
// API iframe (postMessage) : { type:'produit', id, variante? } · { type:'cycle' } · { type:'demo' } · { type:'arreter' } ;
//   émet { source:'visionneuse', type:'atplast', produit, variante, etape }.

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const attendre = (s) => new Promise((r) => setTimeout(r, s * 1000));

const ICONES = {
  demo: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5L8 5.5Z"/></svg>',
  cycle: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>',
  retour: '<svg viewBox="0 0 24 24"><path d="M10 6 4 12l6 6"/><path d="M4 12h11a5 5 0 0 1 0 10h-2"/></svg>',
};

export async function demarrer(api) {
  const { THREE, stage, scene, renderer, camera, controls, canvas, config, parNom, allerVue } = api;
  const C = config.atplast;
  const B = (x, y, z) => new THREE.Vector3(x, z, -y);
  const BL = (a) => B(a[0], a[1], a[2]);
  const ZC = 0.85;                  // plan de convoyage (Blender)
  const SPOT = BL(C.podium);       // centre du podium (Blender → three)
  const ZP = 0.12;                  // dessus du podium

  // -------------------------------------------------------------------------
  // Matériaux : mailles fines en découpe (pas de tri de transparence), ombres
  // -------------------------------------------------------------------------
  const matsVues = new Set();
  stage.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    for (const m of [].concat(o.material)) {
      if (matsVues.has(m)) continue;
      matsVues.add(m);
      if (/_2x2|_4x4|grillage/.test(m.name)) { m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; m.side = THREE.DoubleSide; }
      if (m.name === 'VX_verre') { m.depthWrite = false; }
      m.needsUpdate = true;
    }
  });
  // métaux : sans anisotropie (reflets en bandes sous l'environnement studio), un peu plus mats
  for (const m of matsVues) {
    if (/inox|acier|alu/i.test(m.name)) { if ('anisotropy' in m) m.anisotropy = 0; m.roughness = Math.max(m.roughness, 0.38); m.color?.multiplyScalar(0.8); m.needsUpdate = true; }
    if (/peinture_7035/.test(m.name)) m.color?.multiplyScalar(0.85);
  }
  // ombres du soleil : biais contre les rayures sur les grandes surfaces
  function reglerOmbres() {
    scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow) { o.shadow.bias = -0.0004; o.shadow.normalBias = 0.03; if (o.shadow.mapSize.x < 4096) { o.shadow.mapSize.set(4096, 4096); o.shadow.map?.dispose(); o.shadow.map = null; } } });
  }
  reglerOmbres();
  window.addEventListener('visionneuse:rendu', () => setTimeout(reglerOmbres, 0));
  if (stage.contact) stage.contact.group.visible = false;   // ombre de contact du moteur : remplacée par les ombres portées
  renderer.shadowMap.enabled = true;
  const sol = parNom.get('VX_sol');
  if (sol) sol.castShadow = false;

  // gabarits produits (cachés), le module clone ce qu'il montre
  const gabarit = (id) => parNom.get('VX_P_' + id);
  for (const [nom, o] of parNom) if (/^VX_P_[^_]/.test(nom) && o.parent?.name === 'VX_racine') o.visible = false;
  const monde = new THREE.Group(); monde.name = '__atplast'; stage.root.add(monde);
  function cloner(id, parent = monde) {
    const g = gabarit(id);
    if (!g) { console.warn('[atplast] gabarit absent', id); return new THREE.Group(); }
    const n = g.clone(true);
    n.visible = true;
    n.position.set(0, 0, 0); n.quaternion.identity();
    n.userData.pid = id;
    n.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    parent.add(n);
    return n;
  }
  const poser = (o, x, y, z, rz = 0) => { o.position.copy(B(x, y, z)); o.rotation.set(0, rz, 0); return o; };

  // matériau d'étiquette (code-barres) récupéré dans le GLB
  let matEtiquette = null;
  stage.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'ATP_etiquette') matEtiquette = m; });

  // -------------------------------------------------------------------------
  // Ligne : nœuds animés
  // -------------------------------------------------------------------------
  const N = (n) => parNom.get(n);
  const L = {
    porteE: N('VX_porte_entree'), porteS: N('VX_porte_sortie'), pivot: N('VX_berceau_pivot'), presseur: N('VX_presseur'),
    facade: N('VX_facade'), laser: N('VX_scan_laser'), ecran: N('VX_scan_ecran'), ihm: N('VX_ihm_ecran'),
    feuV: N('VX_feu_vert'), feuO: N('VX_feu_orange'), J: [1, 2, 3, 4, 5, 6].map((i) => N('VX_J' + i)), tcp: N('VX_TCP'),
    doigts: [N('VX_doigt+1'), N('VX_doigt-1')],
  };
  const base = {};
  for (const k of ['porteE', 'porteS', 'presseur']) if (L[k]) base[k] = L[k].position.clone();
  const doigtsBase = L.doigts.map((d) => d?.position.clone());
  // façade transparente pendant le lavage (vue en coupe)
  const matsFacade = [];
  L.facade?.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const c = m.clone(); c.userData.op = m.opacity; c.userData.tr = m.transparent; matsFacade.push(c); } });
  if (L.facade) { let i = 0; L.facade.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => matsFacade[i++]) : matsFacade[i++]; }); }
  function opaciteFacade(a) {
    for (const m of matsFacade) { m.transparent = a < 0.999 || m.userData.tr; m.opacity = (m.userData.op ?? 1) * a; m.depthWrite = a > 0.98 && !m.userData.tr; }
    if (L.facade) L.facade.traverse((o) => { if (o.isMesh) o.castShadow = a > 0.5; });
  }
  // laser
  let matLaser = null;
  if (L.laser) L.laser.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0; o.material.alphaTest = 0; matLaser = o.material; o.castShadow = false; } });

  // écrans : texture dessinée (canvas) sur un plan posé devant la dalle
  function ecranCanvas(noeud, w, h) {
    if (!noeud) return null;
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = Math.round(640 * h / w);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plan.position.copy(noeud.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0, 0.0035));
    scene.add(plan);
    return { cv, ctx: cv.getContext('2d'), tex };
  }
  scene.updateMatrixWorld(true);
  const ecranScan = ecranCanvas(L.ecran, 0.39, 0.25);
  const ecranIhm = ecranCanvas(L.ihm, 0.31, 0.21);
  function dessinerEcran(e, titre, lignes, couleur = '#ffb80d', barre = null) {
    if (!e) return;
    const { ctx, cv, tex } = e; const W = cv.width, H = cv.height;
    ctx.fillStyle = '#0b1b33'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = couleur; ctx.fillRect(0, 0, W, H * 0.2);
    ctx.fillStyle = '#0b1b33'; ctx.font = `700 ${Math.round(H * 0.11)}px "Barlow Semi Condensed", Arial, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.fillText(titre, W * 0.05, H * 0.1);
    ctx.fillStyle = '#e8eef6'; ctx.font = `500 ${Math.round(H * 0.095)}px "Barlow Semi Condensed", Arial, sans-serif`;
    lignes.forEach((l, i) => ctx.fillText(l, W * 0.05, H * (0.34 + i * 0.15)));
    if (barre !== null) {
      ctx.fillStyle = '#23395c'; ctx.fillRect(W * 0.05, H * 0.86, W * 0.9, H * 0.05);
      ctx.fillStyle = couleur; ctx.fillRect(W * 0.05, H * 0.86, W * 0.9 * clamp01(barre), H * 0.05);
    }
    tex.needsUpdate = true;
  }
  const ecranAttente = () => dessinerEcran(ecranScan, 'LECTURE TRAÇABILITÉ', ['En attente de panier…']);
  const ihmAttente = () => dessinerEcran(ecranIhm, 'MACHINE DE LAVAGE', ['Prête', 'Porte entrée : fermée'], '#6fbf73');
  ecranAttente(); ihmAttente();

  // buses d'aspersion (direction selon la rampe)
  const DIRS = [B(0, 0, -1), B(0, 0, 1), B(0, 1, 0), B(0, -1, 0)];
  const buses = [];
  for (const [nom, o] of parNom) {
    const m = /^VX_buse_(\d)_(\d+)/.exec(nom);
    if (m) buses.push({ pos: o.getWorldPosition(new THREE.Vector3()), dir: DIRS[+m[1]] });
  }

  // -------------------------------------------------------------------------
  // Particules : jets (lavage) et gouttes (égouttage)
  // -------------------------------------------------------------------------
  function systeme(n, couleur, taille, opacite) {
    const pos = new Float32Array(n * 3).fill(-999);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: couleur, size: taille, transparent: true, opacity: opacite, depthWrite: false, sizeAttenuation: true });
    const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p);
    return { p, pos, vel: new Float32Array(n * 3), vie: new Float32Array(n), n, i: 0, actif: false };
  }
  const jets = systeme(3000, 0x8fcaff, 0.02, 0.85);
  const gouttes = systeme(500, 0xd8ecff, 0.012, 0.95);
  const tmpV = new THREE.Vector3();
  function emettre_(s, p, v, vie) {
    const k = s.i; s.i = (s.i + 1) % s.n;
    s.pos.set([p.x, p.y, p.z], k * 3); s.vel.set([v.x, v.y, v.z], k * 3); s.vie[k] = vie;
  }
  function majParticules(s, dt, sol = -1) {
    for (let k = 0; k < s.n; k++) {
      if (s.vie[k] <= 0) continue;
      s.vie[k] -= dt;
      s.vel[k * 3 + 1] -= 9.8 * dt;
      s.pos[k * 3] += s.vel[k * 3] * dt; s.pos[k * 3 + 1] += s.vel[k * 3 + 1] * dt; s.pos[k * 3 + 2] += s.vel[k * 3 + 2] * dt;
      if (s.vie[k] <= 0 || s.pos[k * 3 + 1] < sol) { s.vie[k] = 0; s.pos[k * 3 + 1] = -999; }
    }
    s.p.geometry.attributes.position.needsUpdate = true;
  }
  const alea = () => Math.random() * 2 - 1;

  // -------------------------------------------------------------------------
  // Robot : IC analytique (bras 2 segments + poignet vertical), même modèle que dans Blender
  // -------------------------------------------------------------------------
  const ROB = { a: 0.72, b: 0.70, outil: 0.25, j2: [0.08, 0.32] };
  const j1w = L.J[0]?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3();
  const baseB = [j1w.x, -j1w.z, j1w.y];   // three → Blender
  function ik(T) {   // T : cible de l'outil (Blender)
    const dx = T[0] - baseB[0], dy = T[1] - baseB[1], dz = T[2] - baseB[2];
    const yaw = Math.atan2(dy, dx);
    const r = Math.hypot(dx, dy) - ROB.j2[0];
    const wz = dz + ROB.outil - ROB.j2[1];
    const D = Math.min(Math.hypot(r, wz), ROB.a + ROB.b - 1e-4);
    const al1 = Math.atan2(wz, r) + Math.acos(Math.max(-1, Math.min(1, (ROB.a ** 2 + D ** 2 - ROB.b ** 2) / (2 * ROB.a * D))));
    const ex = ROB.a * Math.cos(al1), ez = ROB.a * Math.sin(al1);
    const al2 = Math.atan2(wz - ez, r - ex);
    const th2 = Math.PI / 2 - al1, phi = -al2, th3 = phi - th2, th5 = Math.PI / 2 - phi;
    return [yaw, th2, th3, th5, yaw];
  }
  function poserRobot(q, serre) {
    const [yaw, th2, th3, th5, roll] = q;
    if (!L.J[0]) return;
    L.J[0].rotation.set(0, yaw, 0);
    L.J[1].rotation.set(0, 0, -th2);
    L.J[2].rotation.set(0, 0, -th3);
    L.J[4].rotation.set(0, 0, -th5);
    L.J[5].rotation.set(roll, 0, 0);
    L.doigts.forEach((d, i) => { if (d) d.position.z = doigtsBase[i].z * (serre ? 0.87 : 1); });
  }
  const ROBOT_REPOS = [5.0 - 0.0, 0.25, 1.5];
  poserRobot(ik(ROBOT_REPOS), false);

  // -------------------------------------------------------------------------
  // Tweens (animations pas à pas, interrompables)
  // -------------------------------------------------------------------------
  let jeton = 0;                     // incrémenté pour interrompre une séquence
  const tweens = [];
  function tween(duree, f, courbe = ease) {
    const id = jeton;
    return new Promise((res) => tweens.push({ t: 0, duree: Math.max(0.01, duree), f, courbe, res, id }));
  }
  const pause = (s) => tween(s, () => {});
  function verifier(id) { if (id !== jeton) throw new Error('interrompu'); }

  // -------------------------------------------------------------------------
  // Repères annotés (HTML + SVG), ancrés sur des objets 3D
  // -------------------------------------------------------------------------
  const calque = document.createElement('div'); calque.className = 'atp-calque';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.classList.add('atp-filets');
  calque.append(svg);
  document.querySelector('.scene').append(calque);
  const reperes = [];
  function repere(obj, localB, titre, sous, dx, dy) {
    const el = document.createElement('div'); el.className = 'atp-repere';
    el.innerHTML = `<strong></strong><span></span>`;
    el.querySelector('strong').textContent = titre; el.querySelector('span').textContent = sous ?? '';
    const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const pt = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); pt.setAttribute('r', '4.5');
    svg.append(ln, pt); calque.append(el);
    const r = { obj, local: BL(localB), el, ln, pt, dx, dy, nait: performance.now() };
    reperes.push(r);
    requestAnimationFrame(() => el.classList.add('vu'));
    return r;
  }
  function effacerReperes() {
    for (const r of reperes.splice(0)) { r.el.remove(); r.ln.remove(); r.pt.remove(); }
  }
  const v3 = new THREE.Vector3();
  function majReperes() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const compact = w < 760;
    for (const r of reperes) {
      v3.copy(r.local); r.obj.localToWorld(v3); v3.project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      const x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h;
      const k = compact ? 0.55 : 1;
      let lx = x + r.dx * k, ly = y + r.dy * k;
      const bw = r.el.offsetWidth, bh = r.el.offsetHeight;
      const gauche = compact ? 8 : Math.max(8, panneau.getBoundingClientRect().right - canvas.getBoundingClientRect().left + 12);
      lx = Math.min(Math.max(lx, gauche + bw / 2), w - bw / 2 - 80); ly = Math.min(Math.max(ly, bh / 2 + 70), h - bh / 2 - 80);
      r.el.style.transform = `translate(${lx - bw / 2}px, ${ly - bh / 2}px)`;
      r.el.style.visibility = r.ln.style.visibility = r.pt.style.visibility = vis ? '' : 'hidden';
      const ex = lx + (x < lx ? -bw / 2 : bw / 2) * (Math.abs(x - lx) > bw / 2 ? 1 : 0);
      const ey = Math.abs(x - lx) > bw / 2 ? ly : ly + (y < ly ? -bh / 2 : bh / 2);
      r.ln.setAttribute('x1', x); r.ln.setAttribute('y1', y); r.ln.setAttribute('x2', ex); r.ln.setAttribute('y2', ey);
      r.pt.setAttribute('cx', x); r.pt.setAttribute('cy', y);
    }
  }

  // -------------------------------------------------------------------------
  // Interface : catalogue, fiche, actions, étapes du cycle
  // -------------------------------------------------------------------------
  const produits = C.produits;
  const panneau = document.createElement('section');
  panneau.className = 'atp-panneau verre';
  panneau.setAttribute('aria-label', 'Gamme AT-PLAST');
  panneau.innerHTML = `
    <h3>La gamme</h3>
    <div class="atp-catalogue" role="listbox" aria-label="Produits"></div>
    <div class="atp-fiche">
      <p class="atp-famille"></p>
      <h2 class="atp-nom"></h2>
      <p class="atp-dims"></p>
      <div class="atp-variantes" role="radiogroup" aria-label="Maillage"></div>
      <ul class="atp-points"></ul>
    </div>
    <div class="atp-actions">
      <button class="atp-bouton" data-action="demo">${ICONES.demo}<span>Démonstration</span></button>
      <button class="atp-bouton atp-principal" data-action="cycle">${ICONES.cycle}<span>Cycle de lavage</span></button>
    </div>`;
  const cat = panneau.querySelector('.atp-catalogue');
  const familles = [...new Set(produits.map((p) => p.famille))];
  for (const f of familles) {
    const g = document.createElement('div'); g.className = 'atp-groupe';
    const t = document.createElement('p'); t.className = 'atp-titre-famille'; t.textContent = f; g.append(t);
    const l = document.createElement('div'); l.className = 'atp-liste';
    for (const p of produits.filter((x) => x.famille === f)) {
      const b = document.createElement('button');
      b.className = 'atp-produit'; b.dataset.id = p.id; b.setAttribute('role', 'option'); b.textContent = p.court ?? p.nom;
      b.addEventListener('click', () => { choisir(p.id); emettreEtat(); });
      l.append(b);
    }
    g.append(l); cat.append(g);
  }
  document.querySelector('.scene').append(panneau);
  const etapesEl = document.createElement('nav');
  etapesEl.className = 'atp-etapes verre'; etapesEl.hidden = true; etapesEl.setAttribute('aria-label', 'Étapes du cycle');
  etapesEl.innerHTML = `<ol></ol><button class="atp-stop" aria-label="Arrêter le cycle">${ICONES.stop}</button>`;
  document.querySelector('.scene').append(etapesEl);
  etapesEl.querySelector('.atp-stop').addEventListener('click', () => { retourProduit(); emettreEtat(); });
  const btnDemo = panneau.querySelector('[data-action="demo"]');
  const btnCycle = panneau.querySelector('[data-action="cycle"]');
  btnDemo.addEventListener('click', () => { lancerDemo(); emettreEtat(); });
  btnCycle.addEventListener('click', () => { if (mode === 'cycle') retourProduit(); else lancerCycle(); emettreEtat(); });

  let courant = null, variante = null, mode = 'presentation', etapeCourante = null;
  const produit = (id) => produits.find((p) => p.id === id);
  const gab = () => (variante?.gabarit ?? courant.gabarit);

  function majFiche() {
    const p = courant;
    panneau.querySelector('.atp-famille').textContent = p.famille;
    panneau.querySelector('.atp-nom').textContent = p.nom;
    panneau.querySelector('.atp-dims').textContent = [variante?.dims ?? p.dims, variante?.maille ?? p.maille].filter(Boolean).join('  ·  ');
    const vs = panneau.querySelector('.atp-variantes');
    vs.innerHTML = '';
    vs.hidden = !(p.variantes?.length > 1);
    for (const v of p.variantes ?? []) {
      const b = document.createElement('button');
      b.className = 'atp-variante'; b.textContent = v.libelle; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(v === variante));
      b.addEventListener('click', () => { variante = v; majFiche(); presenter(); emettreEtat(); });
      vs.append(b);
    }
    const ul = panneau.querySelector('.atp-points'); ul.innerHTML = '';
    for (const t of p.atouts ?? []) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    for (const b of cat.querySelectorAll('.atp-produit')) b.setAttribute('aria-selected', String(b.dataset.id === p.id));
    btnDemo.hidden = !p.demo;
    btnCycle.querySelector('span').textContent = mode === 'cycle' ? 'Arrêter le cycle' : 'Cycle de lavage';
    btnCycle.setAttribute('aria-pressed', String(mode === 'cycle'));
  }

  // -------------------------------------------------------------------------
  // Présentation sur le podium
  // -------------------------------------------------------------------------
  const podium = new THREE.Group(); podium.position.copy(SPOT).add(new THREE.Vector3(0, ZP, 0)); monde.add(podium);
  const vitrine = new THREE.Group(); podium.add(vitrine);
  let rotationVitrine = true;
  function viderVitrine() { while (vitrine.children.length) vitrine.remove(vitrine.children[0]); vitrine.rotation.set(0, 0.35, 0); }

  function construireVitrine() {
    viderVitrine();
    const p = courant, g = gab();
    const racine = new THREE.Group(); vitrine.add(racine);
    const ctx = { racine, items: {} };
    const scenes = {
      seul: () => { ctx.items.p = cloner(g, racine); },
      tracafix: () => { ctx.items.b = cloner('panier410_8x8', racine); ctx.items.p = cloner('tracafix', ctx.items.b); poser(ctx.items.p, 0.0, -0.1265, 0.06, Math.PI); },
      dansPanier: () => { ctx.items.b = cloner('panier410_8x8', racine); ctx.items.p = cloner(g, ctx.items.b); poser(ctx.items.p, 0, 0, 0.012); garnir(ctx.items.p, g); },
      modul: () => { ctx.items.p = cloner('modul', racine); garnirModul(ctx.items.p, 0.4); },
      horloger: () => { ctx.items.p = cloner('horloger', racine); garnirHorloger(ctx.items.p); },
    };
    (scenes[p.vitrine ?? 'seul'] ?? scenes.seul)();
    for (const r of p.reperes ?? []) {
      const cible = ctx.items[r.sur ?? 'p'] ?? racine;
      repere(cible, r.a, r.t, r.s, r.dx, r.dy);
    }
    return ctx;
  }
  function garnir(plateau, g) {   // pièces client posées dans un plateau
    if (g === 'atp13') for (let i = 0; i < 13; i++) poser(cloner('pieces_arbre', plateau), -0.18 + (i + 0.5) * 0.36 / 13, 0, 0.026, Math.PI / 2);
    const cases = { atp128: [16, 8], atp64: [8, 8], atp40: [5, 8] }[g];
    if (cases) for (let i = 0; i < cases[0]; i++) for (let j = 0; j < cases[1]; j++) {
      if ((i + j) % 2) continue;
      poser(cloner('pieces_douille', plateau), -0.1825 + (i + 0.5) * 0.365 / cases[0], -0.1 + (j + 0.5) * 0.2 / cases[1], 0.009);
    }
  }
  function trousModul() {
    const pos = (Lg) => { const m = 0.0035, p = 0.013, h = 0.010, u = Lg - 2 * m, n = Math.floor((u + (p - h)) / p), span = n * p - (p - h), s = m + (u - span) / 2;
      return [...Array(n)].map((_, i) => -Lg / 2 + s + i * p + h / 2); };
    return { xs: pos(0.359), ys: pos(0.187) };
  }
  function garnirModul(t, densite = 0.4, animer = false) {
    const { xs, ys } = trousModul();
    const out = [];
    xs.forEach((x, i) => ys.forEach((y, j) => {
      if (i % 3 !== 1 || j % 3 !== 1) return;
      const kind = x > 0.02 ? ['clip_pion_creme', 'clip_pion_bleu', 'clip_fourche_vert', 'clip_pion_rose'][(i + j) % 4] : 'clip_pion_creme';
      const c = cloner(kind, t); poser(c, x, y, 0.026, Math.PI / 4);
      out.push(c);
      if (kind === 'clip_pion_creme' && (i + j) % 2 === 0 && Math.random() < densite + 0.5) { const ca = cloner('pieces_carter', t); poser(ca, x, y, 0.048); ca.userData.carter = true; out.push(ca); }
    }));
    return out;
  }
  function garnirHorloger(t) {
    for (let r = 0; r < 6; r++) for (let q = 0; q < 25; q++) {
      if ((q + r) % 2) continue;
      const w = cloner('pieces_boitier', t);
      poser(w, -0.1375 + 0.012 + (q + 0.5) * 0.251 / 25, -0.11 + 0.012 + (r + 0.5) * 0.196 / 6, 0.03, Math.PI / 2);
      w.scale.setScalar(0.62);
    }
  }

  function cadrer(objet, k = 1.35, dir = new THREE.Vector3(0.5, 0.5, 0.95)) {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(objet);
    const s = box.getBoundingSphere(new THREE.Sphere());
    const demi = THREE.MathUtils.degToRad(camera.fov / 2);
    const horiz = Math.atan(Math.tan(demi) * Math.max(camera.aspect, 0.5));
    const dist = Math.max(0.35, s.radius / Math.sin(Math.min(demi, horiz)) * k);
    const largeur = canvas.clientWidth > 760 ? 1 : 0;
    const cible = s.center.clone();
    if (largeur) cible.x -= s.radius * 0.25;   // le panneau occupe la gauche : produit décalé à droite
    return { position: cible.clone().addScaledVector(dir.normalize(), dist).toArray(), cible: cible.toArray(), brute: true };
  }

  let vitrineCtx = null;
  function presenter(voler = true) {
    jeton++;   // les séquences en cours s'arrêtent (leurs tweens sont soldés à l'image suivante)
    effacerReperes();
    nettoyerCycle();
    mode = 'presentation'; etapesEl.hidden = true; document.body.classList.remove('atp-en-cycle');
    vitrineCtx = construireVitrine();
    rotationVitrine = true;
    majFiche();
    if (voler) allerVue(cadrer(vitrine, courant.recul ?? 1.35), false, false, 'vue', 1.3, true);
  }
  function choisir(id, varId) {
    const p = produit(id);
    if (!p) return;
    courant = p;
    variante = p.variantes?.find((v) => v.id === varId) ?? p.variantes?.[0] ?? null;
    presenter();
  }
  function retourProduit() { presenter(); }

  // -------------------------------------------------------------------------
  // Démonstrations produit (sur le podium)
  // -------------------------------------------------------------------------
  async function lancerDemo() {
    if (!courant?.demo) return;
    if (mode !== 'presentation') presenter(false);
    const id = ++jeton;
    rotationVitrine = false;
    effacerReperes();
    const depart = vitrine.rotation.y;
    tween(0.8, (k) => { vitrine.rotation.y = depart + (0.35 - depart) * k; });
    try { await DEMOS[courant.demo]?.(id); } catch (e) { if (e.message !== 'interrompu') console.error(e); }
    if (id === jeton) rotationVitrine = true;
  }
  const descendre = (o, de, vers, d = 0.6) => tween(d, (k) => { o.position.y = de + (vers - de) * k; });
  const DEMOS = {
    async anses(id) {   // anses relevées, gerbage de 3 paniers, puis anses rabattues
      const g = gab(), b = vitrineCtx.items.p;
      const anses = (o) => ['+1', '-1'].map((s) => o.getObjectByName(`VX_P_${g}_anse${s}`) ?? o.children.find((c) => c.name?.endsWith('pivot' + s))?.children[0]).filter(Boolean);
      const lever = (o, haut, d = 0.7) => Promise.all(anses(o).map((a) => {
        const q0 = a.quaternion.clone(); if (!a.userData.repli) a.userData.repli = q0.clone();
        const q1 = haut ? new THREE.Quaternion() : a.userData.repli;
        return tween(d, (k) => a.quaternion.slerpQuaternions(q0, q1, k));
      }));
      allerVue(cadrer(vitrine, 1.9), false, false, 'vue', 1.0, true);
      await lever(b, true); verifier(id);
      const pas = g.startsWith('panier300') ? 0.135 : 0.125;
      const pile = [];
      for (let k = 1; k <= 2; k++) {
        const c = cloner(g, vitrineCtx.racine); c.position.y = 0.9; pile.push(c);
        anses(c).forEach((a) => { a.userData.repli = a.quaternion.clone(); a.quaternion.identity(); });
        await descendre(c, 0.9, B(0, 0, pas * k).y, 0.7); verifier(id);
        if (k === 1) repere(c, [0.2, 0, 0.0], 'Gerbables sur anses', `Pas de gerbage : ${Math.round(pas * 1000)} mm`, 170, -60);
      }
      await pause(1.6); verifier(id);
      for (const c of pile.reverse()) { await descendre(c, c.position.y, 0.9, 0.5); c.removeFromParent(); }
      effacerReperes();
      await lever(b, false); verifier(id);
      for (const r of courant.reperes ?? []) repere(vitrineCtx.items[r.sur ?? 'p'] ?? vitrineCtx.racine, r.a, r.t, r.s, r.dx, r.dy);
    },
    async couvercle(id) {
      const cv = vitrineCtx.items.p;
      const b = cloner('panier410_8x8', vitrineCtx.racine);
      cv.removeFromParent(); vitrineCtx.racine.add(cv); cv.position.y = 0.7;
      effacerReperes();
      allerVue(cadrer(vitrine, 2.1), false, false, 'vue', 1.0, true);
      await descendre(cv, 0.7, 0.112, 0.8); verifier(id);
      repere(cv, [0.18, 0, 0.03], 'Pénétration 28 mm dans le panier', 'Utilisable anses relevées ou rabattues', 160, -70);
      const pile = [];
      for (let k = 1; k <= 2; k++) {
        const b2 = cloner('panier410_8x8', vitrineCtx.racine); b2.position.y = 0.9;
        await descendre(b2, 0.9, 0.143 * k, 0.6); verifier(id);
        const c2 = cloner('couvercle410', vitrineCtx.racine); c2.position.y = 0.9;
        await descendre(c2, 0.9, 0.143 * k + 0.112, 0.5); verifier(id);
        pile.push(b2, c2);
      }
      repere(pile[2], [-0.2, 0, 0.07], 'Gerbable sur 3 niveaux', 'Sans utiliser les anses', -180, -40);
      await pause(2.2); verifier(id);
    },
    async plateau(id) {   // le plateau (ou la grille) descend dans un panier 410 et se garnit
      const p = vitrineCtx.items.p, b = vitrineCtx.items.b;
      effacerReperes();
      for (const c of [...p.children]) if (c.userData.pid?.startsWith('pieces')) c.removeFromParent();
      p.position.y = 0.6;
      await descendre(p, 0.6, B(0, 0, 0.012).y, 0.8); verifier(id);
      garnir(p, gab());
      for (const c of p.children) if (c.userData.pid?.startsWith('pieces')) { const y = c.position.y; c.position.y = y + 0.25; descendre(c, y + 0.25, y, 0.4 + Math.random() * 0.4); }
      await pause(1.0); verifier(id);
      const cv = cloner('couvercle410', b); cv.position.y = 0.7;
      await descendre(cv, 0.7, 0.112, 0.7); verifier(id);
      repere(cv, [0.15, 0.05, 0.03], 'Charge fermée', 'Prête pour le lavage en rotation', 170, -70);
      await pause(2.0); verifier(id);
      await descendre(cv, 0.112, 0.7, 0.5); cv.removeFromParent();
      effacerReperes();
      for (const r of courant.reperes ?? []) repere(vitrineCtx.items[r.sur ?? 'p'] ?? vitrineCtx.racine, r.a, r.t, r.s, r.dx, r.dy);
    },
    async euro(id) {   // assemblage : panier, ajusteur, grille, rehausse vissée, couvercle
      effacerReperes();
      viderVitrine();
      const r = new THREE.Group(); vitrine.add(r); vitrineCtx = { racine: r, items: {} };
      const b = cloner('euro_panier', r); vitrineCtx.items.b = b;
      allerVue(cadrer(vitrine, 1.25), false, false, 'vue', 1.0, true);
      const etapes = [['euro_ajusteur', 0.02, 'Ajusteur au pas de 12 mm', 'Bloqué par lames ressorts'], ['euro_grille', 0.064, 'Grille 4 mm', 'Réduit la maille de l’ajusteur'],
        ['euro_rehausse', 0.184, 'Rehausse 86 mm', 'Vis inox · hauteur modulable 98 à 872 mm'], ['euro_couvercle', 0.258, 'Couvercle verrouillable', 'Par les anses ou par vis inox']];
      for (const [pid, z, t, s] of etapes) {
        const o = cloner(pid, b); o.position.y = 0.9;
        await descendre(o, 0.9, B(0, 0, z).y, 0.8); verifier(id);
        if (pid === gab() || courant.demoTout) { effacerReperes(); repere(o, [0.22, -0.1, 0.02], t, s, 170, -60); }
        await pause(0.6); verifier(id);
      }
      repere(b, [0.0, -0.2, 0.09], '4 logements d’étiquette 210 mm', 'Identification sur chaque face', -180, 60);
      await pause(2.4); verifier(id);
    },
    async modul(id) {   // un insert : enfoncé puis tourné d'1/8 de tour ; puis garnissage
      const t = vitrineCtx.items.p;
      effacerReperes();
      for (const c of [...t.children]) if (c.userData.pid) c.removeFromParent();
      const { xs, ys } = trousModul();
      const x = xs[Math.floor(xs.length / 2) - 2], y = ys[Math.floor(ys.length / 2)];
      const demo = cloner('clip_berceau_rouge', t); poser(demo, x, y, 0.08);
      const q = new THREE.Vector3(x, 0.026, -y);
      allerVue({ position: t.localToWorld(q.clone().add(new THREE.Vector3(0.12, 0.13, 0.2))).toArray(), cible: t.localToWorld(q.clone()).toArray(), brute: true }, false, false, 'vue', 1.0, true);
      await pause(0.6); verifier(id);
      await descendre(demo, B(0, 0, 0.08).y, B(0, 0, 0.026).y, 0.7); verifier(id);
      repere(demo, [0, 0, 0.03], 'Corps 6 pans dans l’alvéole', 'Puis 1/8 de tour pour verrouiller', 150, -80);
      await tween(0.9, (k) => { demo.rotation.y = (Math.PI / 4) * k; }); verifier(id);
      await pause(1.2); verifier(id);
      effacerReperes();
      allerVue(cadrer(vitrine, 1.4), false, false, 'vue', 1.2, true);
      const elems = garnirModul(t, 0.4);
      for (const e of elems) { const y0 = e.position.y; e.position.y += 0.12; e.visible = false; }
      for (let i = 0; i < elems.length; i++) {
        const e = elems[i]; e.visible = true; const y1 = e.position.y - 0.12; descendre(e, e.position.y, y1, 0.35);
        if (i % 3 === 0) { await pause(0.05); verifier(id); }
      }
      await pause(0.6); verifier(id);
      repere(t, [-0.12, -0.06, 0.03], 'Inserts démontables', 'Le cadre est conservé si la pièce évolue', -170, 70);
      for (let k = 1; k <= 2; k++) {
        const t2 = cloner('modul', vitrineCtx.racine); garnirModul(t2, 0.4); t2.position.y = 0.9;
        await descendre(t2, 0.9, B(0, 0, 0.072 * k).y, 0.6); verifier(id);
      }
      repere(vitrineCtx.racine, [0.18, -0.09, 0.2], 'Empilables, autoporteurs', 'Hauteurs au pas de 10 mm', 170, -60);
      await pause(2.4); verifier(id);
    },
    async horloger(id) {
      effacerReperes();
      const pile = [];
      for (let k = 1; k <= 2; k++) {
        const t = cloner('horloger', vitrineCtx.racine); garnirHorloger(t); t.position.y = 0.8;
        await descendre(t, 0.8, B(0, 0, 0.038 * k).y, 0.6); verifier(id); pile.push(t);
      }
      repere(pile[1], [0.1, -0.08, 0.035], 'Plateaux empilables', '150 pièces de Ø 10 à 30 mm par plateau', 170, -60);
      await pause(2.4); verifier(id);
    },
    async tracafix(id) {
      const f = vitrineCtx.items.p, y1 = f.position.y;
      effacerReperes();
      allerVue({ position: vitrineCtx.items.b.localToWorld(B(0.12, -0.42, 0.2)).toArray(), cible: vitrineCtx.items.b.localToWorld(B(0, -0.12, 0.09)).toArray(), brute: true }, false, false, 'vue', 1.0, true);
      f.position.y = y1 + 0.2;
      await pause(0.8); verifier(id);
      await descendre(f, y1 + 0.2, y1, 0.8); verifier(id);
      repere(f, [0, -0.01, 0.06], 'Montage sans outil', 'Paniers plastique ou acier, neufs ou en service', 170, -70);
      repere(f, [0, -0.01, 0.03], 'Tenue validée 30 000 cycles', 'Soit 15 ans d’utilisation', -180, 60);
      await pause(2.6); verifier(id);
    },
  };

  // -------------------------------------------------------------------------
  // Cycle de lavage sur la ligne
  // -------------------------------------------------------------------------
  let charge = null;
  const ETAPES = [['scan', 'Lecture étiquette'], ['entree', 'Chargement'], ['lavage', 'Lavage + rotation'], ['egouttage', 'Soufflage · égouttage'], ['robot', 'Dépose robot']];
  function majEtapes(id) {
    etapeCourante = id;
    const ol = etapesEl.querySelector('ol'); ol.innerHTML = '';
    const liste = ETAPES.filter(([k]) => k !== 'robot' || courant.charge === 'modul');
    let passe = true;
    for (const [k, t] of liste) {
      const li = document.createElement('li'); li.textContent = t;
      if (k === id) { li.className = 'en-cours'; passe = false; } else if (passe && id) li.className = 'fait';
      if (id === 'fin') li.className = 'fait';
      ol.append(li);
    }
    emettreEtat();
  }
  function nettoyerCycle() {
    if (charge) { charge.removeFromParent(); charge = null; }
    for (const k of ['porteE', 'porteS', 'presseur']) if (L[k]) L[k].position.copy(base[k]);
    if (L.pivot) L.pivot.rotation.set(0, 0, 0);
    opaciteFacade(1);
    if (matLaser) matLaser.opacity = 0;
    jets.actif = false; gouttes.actif = false;
    poserRobot(ik(ROBOT_REPOS), false);
    for (const o of robotDepose.splice(0)) o.removeFromParent();
    ecranAttente(); ihmAttente();
  }
  const robotDepose = [];

  function construireCharge() {
    const g = gab(), type = courant.charge;
    const c = new THREE.Group(); c.name = '__charge'; monde.add(c);
    let haut = 0.143, ref = courant.ref ?? 'PAN-410-8x8-NOIR', etiquette = 'TraçaFIX';
    if (variante && /^\d+x\d+$/.test(variante.id)) ref = ref.replace(/\d+x\d+/, variante.id);
    const tracafixSur = (b, H) => { const f = cloner('tracafix', b); poser(f, 0.0, H === 0.155 ? -0.0965 : -0.1265, H - 0.08, Math.PI); };
    if (type === 'euro') {
      const b = cloner('euro_panier', c);
      for (let i = 0; i < 6; i++) poser(cloner('pieces_arbre', b), -0.05, -0.13 + i * 0.05, 0.03 + (i % 2) * 0.02);
      if (g === 'euro_rehausse') { cloner('euro_rehausse', b).position.y = B(0, 0, 0.184).y; poser(cloner('euro_couvercle', b), 0, 0, 0.258); haut = 0.283; }
      else poser(cloner('euro_couvercle', b), 0, 0, 0.172), haut = 0.197;
      if (g === 'euro_ajusteur' || g === 'euro_grille') { poser(cloner('euro_ajusteur', b), 0, 0, 0.02); if (g === 'euro_grille') poser(cloner('euro_grille', b), 0, 0, 0.064); }
      etiquette = 'logement d’étiquette 210 mm';
    } else if (type === 'modul') {
      for (let k = 0; k < 3; k++) {
        const t = cloner('modul', c); poser(t, 0, 0, 0.072 * k); garnirModul(t, 0.4);
        t.userData.plateau = k;
        if (k === 0 && matEtiquette) {
          const e = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.022), matEtiquette); e.position.copy(B(0.0, -0.0995, 0.016)); t.add(e);
        }
      }
      haut = 0.072 * 2 + 0.03 + 0.02; etiquette = 'repère du plateau';
    } else if (type === 'p300') {
      const b = cloner(g, c); tracafixSur(b, 0.155); haut = 0.155;
      for (let i = 0; i < 5; i++) poser(cloner('pieces_douille', b), -0.1 + i * 0.05, 0, 0.012);
    } else {   // panier 410 garni + couvercle + TraçaFIX
      const pan = g.startsWith('panier410') ? g : 'panier410_8x8';
      const b = cloner(pan, c); tracafixSur(b, 0.140);
      if (type === 'horloger') { for (let k = 0; k < 3; k++) { const t = cloner('horloger', b); poser(t, 0, 0, 0.012 + 0.038 * k); if (k === 2) garnirHorloger(t); } }
      else if (/^atp|^grille|^croisillons/.test(g)) { const t = cloner(g, b); poser(t, 0, 0, 0.012); garnir(t, g); }
      else { const t = cloner('atp13', b); poser(t, 0, 0, 0.012); garnir(t, 'atp13'); }
      poser(cloner('couvercle410', b), 0, 0, 0.112);
    }
    c.userData = { haut, ref, etiquette };
    return c;
  }

  const posCharge = (x) => B(x, 0, ZC);
  async function deplacer(x1, duree, id) {
    const x0 = charge.position.x;
    await tween(duree, (k) => { charge.position.x = x0 + (x1 - x0) * k; });
    verifier(id);
  }
  async function porte(noeud, ouvrir, id) {
    const y0 = noeud.position.y, y1 = base[noeud === L.porteE ? 'porteE' : 'porteS'].y + (ouvrir ? 0.9 : 0);
    await tween(0.8, (k) => { noeud.position.y = y0 + (y1 - y0) * k; });
    verifier(id);
  }

  async function lancerCycle() {
    if (!courant) return;
    presenter(false);
    const id = ++jeton;
    mode = 'cycle'; majFiche();
    document.body.classList.add('atp-en-cycle');
    etapesEl.hidden = false;
    effacerReperes();
    viderVitrine();
    charge = construireCharge();
    charge.position.copy(posCharge(-6.4));
    const H = charge.userData.haut;
    try {
      // 1. lecture de l'étiquette
      majEtapes('scan');
      allerVue('ligne', false, false, 'vue', 1.4, true);
      await deplacer(-3.2, 3.0, id);
      allerVue({ position: B(-2.55, -1.35, 1.35).toArray(), cible: B(-3.25, -0.15, 1.0).toArray(), brute: true }, false, false, 'vue', 1.0, true);
      await pause(0.8); verifier(id);
      const r1 = repere(charge, [0, -0.2, 0.09], `Lecture : ${charge.userData.etiquette}`, 'Sans manipulation du panier', 230, 30);
      for (let i = 0; i < 3; i++) { await tween(0.18, (k) => { if (matLaser) matLaser.opacity = 0.85 * Math.sin(k * Math.PI); }); verifier(id); }
      dessinerEcran(ecranScan, `${charge.userData.ref} : OK`, ['Lot 24-0917 · tarage contrôlé', `Programme : ${C.programme ?? 'solvant A3 140 °C'}`, 'Rotation berceau : oui'], '#ffb80d');
      await pause(1.6); verifier(id);
      effacerReperes();
      // 2. chargement
      majEtapes('entree');
      allerVue({ position: B(-2.7, -2.3, 1.75).toArray(), cible: B(-1.0, 0, 1.0).toArray(), brute: true }, false, false, 'vue', 1.2, true);
      await deplacer(-1.85, 1.4, id);
      dessinerEcran(ecranIhm, 'CHARGEMENT', ['Porte entrée : ouverte'], '#ffb80d');
      await porte(L.porteE, true, id);
      await deplacer(0, 1.8, id);
      await porte(L.porteE, false, id);
      // 3. lavage + rotation
      majEtapes('lavage');
      allerVue({ position: B(0.35, -1.15, 1.25).toArray(), cible: B(0, 0, 0.98).toArray(), brute: true }, false, false, 'vue', 1.2, true);
      await tween(0.8, (k) => opaciteFacade(1 - 0.88 * k)); verifier(id);
      const py0 = base.presseur.y, py1 = Math.min(py0, (ZC + H) - 0.97 + 0.016);
      await tween(0.6, (k) => { L.presseur.position.y = py0 + (py1 - py0) * k; }); verifier(id);
      L.pivot.attach(charge);
      jets.actif = true;
      repere(charge, [0.2, -0.15, H * 0.6], 'Perchloréthylène 120 °C', 'Solvants A3 140 °C · hydrocarbures', 210, -150);
      const tours = 2, dureeLavage = 7.0;
      await tween(dureeLavage, (k) => {
        L.pivot.rotation.x = k * tours * Math.PI * 2;
        dessinerEcran(ecranIhm, 'LAVAGE EN COURS', [C.programme ?? 'Solvant A3 · 140 °C', `Rotation : ${Math.min(tours, Math.floor(k * tours) + 1)} / ${tours} tours`], '#ffb80d', k);
        if (k > 0.4 && reperes.length < 2) repere(charge, [-0.18, -0.15, H * 0.5], '5 faces ajourées', 'Le jet atteint chaque pièce', -220, 140);
      }, (t) => t); verifier(id);
      L.pivot.rotation.x = 0;
      jets.actif = false;
      monde.attach(charge);
      charge.position.copy(posCharge(0)); charge.rotation.set(0, 0, 0);
      await tween(0.6, (k) => { L.presseur.position.y = py1 + (py0 - py1) * k; }); verifier(id);
      effacerReperes();
      await tween(0.6, (k) => opaciteFacade(0.12 + 0.88 * k)); verifier(id);
      // 4. soufflage + égouttage
      majEtapes('egouttage');
      dessinerEcran(ecranIhm, 'DÉCHARGEMENT', ['Porte sortie : ouverte'], '#6fbf73');
      allerVue({ position: B(3.9, -2.4, 1.7).toArray(), cible: B(3.2, 0, 0.95).toArray(), brute: true }, false, false, 'vue', 1.2, true);
      await porte(L.porteS, true, id);
      await deplacer(2.0, 1.6, id);
      await porte(L.porteS, false, id);
      await deplacer(3.4, 1.4, id);
      gouttes.actif = true;
      repere(charge, [0.1, -0.15, 0.01], 'Fond surélevé', 'Égouttage rapide, pas de rétention', 180, 90);
      await pause(3.0); verifier(id);
      gouttes.actif = false;
      effacerReperes();
      ihmAttente();
      // 5. dépose robotisée (plateaux MODUL autoporteurs)
      if (courant.charge === 'modul') {
        majEtapes('robot');
        allerVue('robot', false, false, 'vue', 1.3, true);
        await deplacer(4.35, 1.3, id);
        const plateaux = charge.children.filter((o) => o.userData.plateau !== undefined).sort((a, b) => b.userData.plateau - a.userData.plateau);
        const haut = plateaux[0];
        const zHaut = ZC + 0.072 * 2 + 0.03;
        const prise = [4.35, 0, zHaut], depot = [5.6, 2.0, 0.88];
        const q = (T) => ik(T);
        const allerA = async (T, serre, d) => { const a = courant_q.slice(), b = q(T); await tween(d, (k) => { courant_q = a.map((v, i) => v + (b[i] - v) * k); poserRobot(courant_q, serre); }); verifier(id); };
        let courant_q = q(ROBOT_REPOS);
        await allerA([prise[0], prise[1], prise[2] + 0.25], false, 1.1);
        await allerA(prise, false, 0.7);
        poserRobot(courant_q, true); await pause(0.25); verifier(id);
        L.tcp.attach(haut);
        repere(haut, [0.12, -0.08, 0.03], 'Plateau positionné avec précision', 'Prise robot sans reprise manuelle', 200, -120);
        await allerA([prise[0], prise[1], prise[2] + 0.3], true, 0.8);
        await allerA([depot[0], depot[1], depot[2] + 0.3], true, 1.8);
        await allerA(depot, true, 0.8);
        monde.attach(haut); robotDepose.push(haut);
        poserRobot(courant_q, false); await pause(0.3); verifier(id);
        repere(charge, [-0.17, -0.09, 0.05], 'Autoporteur : plus besoin de panier', 'Même support de l’usinage au contrôle', -200, 90);
        await allerA([depot[0], depot[1], depot[2] + 0.3], false, 0.7);
        await allerA(ROBOT_REPOS, false, 1.0);
      }
      majEtapes('fin');
      dessinerEcran(ecranIhm, 'CYCLE TERMINÉ', ['Charge propre et égouttée'], '#6fbf73');
      await pause(2.5); verifier(id);
    } catch (e) {
      if (e.message !== 'interrompu') console.error(e);
    }
  }

  // -------------------------------------------------------------------------
  // Boucle
  // -------------------------------------------------------------------------
  const vitesse = +new URLSearchParams(location.search).get('vitesse') || 1;   // tests : accélère les séquences
  api.surImage((dt0) => {
    const dt = dt0 * vitesse;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const t = tweens[i];
      if (t.id !== jeton) { tweens.splice(i, 1); t.res(); continue; }
      t.t = Math.min(1, t.t + dt / t.duree);
      t.f(t.courbe(t.t));
      if (t.t >= 1) { tweens.splice(i, 1); t.res(); }
    }
    if (rotationVitrine && mode === 'presentation') vitrine.rotation.y += dt * 0.18;
    if (jets.actif) for (let n = 0; n < 260 * dt * 60 / 60 * 6; n++) {
      const b = buses[(Math.random() * buses.length) | 0];
      if (!b) break;
      tmpV.copy(b.dir).multiplyScalar(2.6).add(new THREE.Vector3(alea() * 0.6, alea() * 0.6, alea() * 0.6));
      emettre_(jets, b.pos, tmpV, 0.22 + Math.random() * 0.12);
    }
    majParticules(jets, dt, 0.4);
    if (gouttes.actif && charge) for (let n = 0; n < 3; n++) {
      const p = charge.localToWorld(B(alea() * 0.25, alea() * 0.15, 0.0));
      emettre_(gouttes, p, new THREE.Vector3(0, -0.2, 0), 0.6);
    }
    majParticules(gouttes, dt, B(0, 0, ZC - 0.15).y);
    if (L.feuV && L.feuO) { L.feuO.visible = jets.actif || (mode === 'cycle' && etapeCourante === 'lavage'); }
    majReperes();
  });

  // -------------------------------------------------------------------------
  // Réinitialiser (bouton du moteur), API iframe
  // -------------------------------------------------------------------------
  document.querySelector('#reinit')?.addEventListener('click', () => { setTimeout(() => presenter(), 0); });
  function emettreEtat() {
    if (window.parent === window) return;
    window.parent.postMessage({ source: 'visionneuse', type: 'atplast', produit: courant?.id, variante: variante?.id ?? null, mode, etape: etapeCourante }, '*');
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || window.parent === window) return;
    const m = e.data;
    if (!m || typeof m !== 'object') return;
    if (m.type === 'produit') choisir(m.id, m.variante);
    else if (m.type === 'cycle') lancerCycle();
    else if (m.type === 'demo') lancerDemo();
    else if (m.type === 'arreter') retourProduit();
    else return;
    emettreEtat();
  });

  // produit d'arrivée : ?produit=<id> dans l'adresse, sinon le premier du catalogue
  const q = new URLSearchParams(location.search);
  courant = produit(q.get('produit')) ?? produits[0];
  variante = courant.variantes?.find((v) => v.id === q.get('variante')) ?? courant.variantes?.[0] ?? null;
  vitrineCtx = construireVitrine();
  majFiche();
  const v0 = cadrer(vitrine, courant.recul ?? 1.35);
  config.vues.presentation = { libelle: 'Produit', position: v0.position, cible: v0.cible };
  config.vueInitiale = 'presentation';
  window.atplast = { choisir, lancerCycle, lancerDemo, presenter, ik, poserRobot, get mode() { return mode; }, get etape() { return etapeCourante; }, get charge() { return charge; }, jets };
}
