// Module du projet AT-PLAST (chargé par le moteur « visionneuse-3d » via config.module).
// Ajoute à l'interface du moteur :
//   - la gamme par rubriques (panier 410 et ses accessoires, panier 300, EURO 600 × 400 et ses accessoires, MODUL, horloger),
//     chacune avec ses options (maille, hauteur, accessoires, nombre de plateaux), sa fiche et ses repères annotés ;
//   - un bouton Démo par rubrique : montage pas à pas de la configuration choisie, gerbage, insert MODUL en 1/8 de tour ;
//   - l'arrêt et la reprise de la rotation du podium ;
//   - le cycle de lavage de la configuration affichée (même assemblage que le podium) : lecture de l'étiquette
//     (TraçaFIX, logement EURO, repère MODUL, ou saisie opérateur s'il n'y en a pas), chargement, lavage avec rotation
//     complète si la charge est fermée ou oscillation sinon, soufflage et égouttage, dépose robotisée des plateaux MODUL.
// Le GLB est exporté de Blender (scripts/atp_export_glb.py) : nœuds « VX_* ». Repère Blender (X, Y, Z haut)
// converti en three.js par B(x, y, z) = (x, z, −y).
// API iframe (postMessage) : { type:'rubrique', id, configuration? } · { type:'configuration', valeurs } · { type:'demo' } ·
//   { type:'cycle' } · { type:'rotation', valeur } · { type:'arreter' } ; émet { source:'visionneuse', type:'atplast', rubrique, configuration, mode, etape }.

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const attendre = (s) => new Promise((r) => setTimeout(r, s * 1000));

const ICONES = {
  demo: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5L8 5.5Z"/></svg>',
  cycle: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>',
  tourner: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/></svg>',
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
  // Configuration : une rubrique par gamme, options (maille, accessoires) dans la rubrique
  // -------------------------------------------------------------------------
  const rubriques = C.rubriques;
  const familles = [...new Set(rubriques.map((r) => r.famille))];
  const confs = {};          // configuration retenue par rubrique (conservée quand on change de rubrique)
  for (const r of rubriques) {
    confs[r.id] = {};
    for (const o of r.options ?? []) confs[r.id][o.id] = o.defaut ?? (o.type === 'interrupteur' ? false : o.valeurs[0].id);
  }
  let rub = null, mode = 'presentation', etapeCourante = null;
  const conf = () => confs[rub.id];
  const option = (id) => rub.options?.find((o) => o.id === id);
  const valeur = (id) => { const o = option(id); return o?.valeurs?.find((v) => v.id === conf()[id]); };
  // une option peut dépendre d'une autre : { "siPas": { "separation": "croisillons" } } (désactivée sinon)
  function optionActive(o) {
    for (const [k, v] of Object.entries(o.siPas ?? {})) if (conf()[k] === v) return false;
    return true;
  }

  // -------------------------------------------------------------------------
  // Interface
  // -------------------------------------------------------------------------
  const panneau = document.createElement('section');
  panneau.className = 'atp-panneau verre';
  panneau.setAttribute('aria-label', 'Gamme AT-PLAST');
  panneau.innerHTML = `
    <h3>La gamme AT-PLAST</h3>
    <div class="atp-rubriques"></div>
    <div class="atp-actions">
      <button class="atp-bouton" data-action="rotation" aria-pressed="true">${ICONES.pause}<span>Arrêter la rotation</span></button>
      <button class="atp-bouton atp-principal" data-action="cycle">${ICONES.cycle}<span>Cycle de lavage</span></button>
    </div>`;
  const zone = panneau.querySelector('.atp-rubriques');
  const cartes = new Map();
  for (const f of familles) {
    const g = document.createElement('div'); g.className = 'atp-famille-bloc'; g.dataset.famille = f;
    g.innerHTML = `<p class="atp-titre-famille"></p>`;
    g.querySelector('p').textContent = f;
    for (const r of rubriques.filter((x) => x.famille === f)) {
      const c = document.createElement('article'); c.className = 'atp-rubrique'; c.dataset.id = r.id;
      c.innerHTML = `
        <div class="atp-entete">
          <button class="atp-choisir" aria-expanded="false"><strong></strong><span></span></button>
          <button class="atp-demo" title="Démonstration">${ICONES.demo}<span>Démo</span></button>
        </div>
        <div class="atp-corps" hidden>
          <div class="atp-options"></div>
          <ul class="atp-points"></ul>
        </div>`;
      c.querySelector('strong').textContent = r.nom;
      c.querySelector('.atp-choisir span').textContent = r.sous ?? '';
      c.querySelector('.atp-demo').setAttribute('aria-label', `Démonstration : ${r.nom}`);
      c.querySelector('.atp-choisir').addEventListener('click', () => { if (rub?.id !== r.id || mode !== 'presentation') { choisir(r.id); emettreEtat(); } });
      c.querySelector('.atp-demo').addEventListener('click', () => { if (rub?.id !== r.id) choisir(r.id, false); lancerDemo(); emettreEtat(); });
      g.append(c);
      cartes.set(r.id, c);
    }
    zone.append(g);
  }
  document.querySelector('.scene').append(panneau);
  const etapesEl = document.createElement('nav');
  etapesEl.className = 'atp-etapes verre'; etapesEl.hidden = true; etapesEl.setAttribute('aria-label', 'Étapes du cycle');
  etapesEl.innerHTML = `<ol></ol><button class="atp-stop" title="Arrêter le cycle et revenir au produit">${ICONES.stop}<span>Arrêter</span></button><span class="atp-termine">Cycle terminé</span>`;
  document.querySelector('.scene').append(etapesEl);
  etapesEl.querySelector('.atp-stop').addEventListener('click', () => { presenter(); emettreEtat(); });
  const btnRotation = panneau.querySelector('[data-action="rotation"]');
  const btnCycle = panneau.querySelector('[data-action="cycle"]');
  btnRotation.addEventListener('click', () => { rotationVitrine = !rotationVitrine; majBoutons(); });
  btnCycle.addEventListener('click', () => { if (mode === 'cycle') presenter(); else lancerCycle(); emettreEtat(); });

  function majBoutons() {
    btnRotation.setAttribute('aria-pressed', String(rotationVitrine));
    btnRotation.querySelector('span').textContent = rotationVitrine ? 'Arrêter la rotation' : 'Faire tourner';
    btnRotation.querySelector('svg').outerHTML = rotationVitrine ? ICONES.pause : ICONES.tourner;
    btnRotation.disabled = mode !== 'presentation';
    btnCycle.querySelector('span').textContent = mode === 'cycle' ? 'Arrêter le cycle' : 'Cycle de lavage';
    btnCycle.setAttribute('aria-pressed', String(mode === 'cycle'));
  }

  function majPanneau() {
    panneau.dataset.famille = rub.famille;
    for (const b of zone.querySelectorAll('.atp-famille-bloc')) b.classList.toggle('active', b.dataset.famille === rub.famille);
    for (const [id, c] of cartes) {
      const actif = id === rub.id;
      c.classList.toggle('active', actif);
      c.querySelector('.atp-choisir').setAttribute('aria-expanded', String(actif));
      c.querySelector('.atp-corps').hidden = !actif;
    }
    const c = cartes.get(rub.id);
    // dimensions de la variante choisie dans l'entête
    c.querySelector('.atp-choisir span').textContent = valeur('maille')?.dims ?? valeur('hauteur')?.dims ?? rub.sous ?? '';
    const zoneOpt = c.querySelector('.atp-options'); zoneOpt.innerHTML = '';
    let groupe = null;
    for (const o of rub.options ?? []) {
      if (o.groupe && o.groupe !== groupe) {
        groupe = o.groupe;
        const t = document.createElement('p'); t.className = 'atp-groupe-options'; t.textContent = o.groupe; zoneOpt.append(t);
      }
      const ligne = document.createElement('div'); ligne.className = 'atp-option';
      const actif = optionActive(o);
      ligne.classList.toggle('inactive', !actif);
      const lib = document.createElement('span'); lib.className = 'atp-libelle'; lib.textContent = o.libelle; ligne.append(lib);
      if (o.type === 'interrupteur') {
        const b = document.createElement('button');
        b.className = 'atp-interrupteur'; b.setAttribute('role', 'switch');
        b.setAttribute('aria-checked', String(!!conf()[o.id] && actif)); b.disabled = !actif;
        b.setAttribute('aria-label', o.libelle);
        b.addEventListener('click', () => { conf()[o.id] = !conf()[o.id]; reconfigurer(); });
        ligne.append(b);
      } else {
        const vs = document.createElement('div'); vs.className = 'atp-valeurs'; vs.setAttribute('role', 'radiogroup');
        for (const v of o.valeurs) {
          const b = document.createElement('button');
          b.className = 'atp-valeur'; b.textContent = v.libelle; b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(conf()[o.id] === v.id)); b.disabled = !actif;
          b.addEventListener('click', () => { conf()[o.id] = v.id; reconfigurer(); });
          vs.append(b);
        }
        ligne.append(vs);
      }
      zoneOpt.append(ligne);
    }
    const ul = c.querySelector('.atp-points'); ul.innerHTML = '';
    const atouts = [...(rub.atouts ?? [])];
    for (const o of rub.options ?? []) {
      if (!optionActive(o)) continue;
      if (o.type === 'interrupteur' && conf()[o.id] && o.atout) atouts.push(o.atout);
      const v = o.valeurs?.find((x) => x.id === conf()[o.id]); if (v?.atout) atouts.push(v.atout);
    }
    for (const t of atouts) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    majBoutons();
    requestAnimationFrame(() => c.closest('.atp-famille-bloc').scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  // -------------------------------------------------------------------------
  // Assemblages : la même fonction construit le podium et la charge du cycle
  // -------------------------------------------------------------------------
  function trousModul() {
    const pos = (Lg) => { const m = 0.0035, p = 0.013, h = 0.010, u = Lg - 2 * m, n = Math.floor((u + (p - h)) / p), span = n * p - (p - h), s = m + (u - span) / 2;
      return [...Array(n)].map((_, i) => -Lg / 2 + s + i * p + h / 2); };
    return { xs: pos(0.359), ys: pos(0.187) };
  }
  function garnirModul(t) {
    const { xs, ys } = trousModul();
    const g = new THREE.Group(); g.name = 'inserts'; t.add(g);
    xs.forEach((x, i) => ys.forEach((y, j) => {
      if (i % 3 !== 1 || j % 3 !== 1) return;
      const kind = x > 0.02 ? ['clip_pion_creme', 'clip_pion_bleu', 'clip_fourche_vert', 'clip_pion_rose'][(i + j) % 4] : 'clip_pion_creme';
      poser(cloner(kind, g), x, y, 0.026, Math.PI / 4);
      if (kind === 'clip_pion_creme' && (i + j) % 2 === 0) poser(cloner('pieces_carter', g), x, y, 0.048);
    }));
    return g;
  }
  function garnirHorloger(t) {
    const g = new THREE.Group(); g.name = 'boitiers'; t.add(g);
    for (let r = 0; r < 6; r++) for (let q = 0; q < 25; q++) {
      if ((q + r) % 2) continue;
      const w = cloner('pieces_boitier', g);
      poser(w, -0.1375 + 0.012 + (q + 0.5) * 0.251 / 25, -0.11 + 0.012 + (r + 0.5) * 0.196 / 6, 0.03, Math.PI / 2);
      w.scale.setScalar(0.62);
    }
    return g;
  }
  function pieces410(plateau, parent) {   // pièces client adaptées au posage choisi
    const g = new THREE.Group(); g.name = 'pieces'; parent.add(g);
    if (plateau === 'atp13') for (let i = 0; i < 13; i++) poser(cloner('pieces_arbre', g), -0.18 + (i + 0.5) * 0.36 / 13, 0, 0.026, Math.PI / 2);
    const cases = { atp128: [16, 8], atp64: [8, 8], atp40: [5, 8] }[plateau];
    if (cases) for (let i = 0; i < cases[0]; i++) for (let j = 0; j < cases[1]; j++) if (!((i + j) % 2))
      poser(cloner('pieces_douille', g), -0.1825 + (i + 0.5) * 0.365 / cases[0], -0.1 + (j + 0.5) * 0.2 / cases[1], 0.009);
    if (plateau === 'atp10x10' || plateau === 'atp4x4') for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) poser(cloner('pieces_carter', g), -0.14 + i * 0.056, -0.06 + j * 0.06, 0.008);
    return g;
  }

  // Chaque élément : { obj, titre, sous, a (repère, repère local Blender), dx, dy }, dans l'ordre de montage
  function assembler(r, cf, parent) {
    const racine = new THREE.Group(); parent.add(racine);
    const el = [];
    const res = { racine, el, etiquette: null, ref: null, rotation: 'oscillation', panier: null };
    const ajout = (obj, titre, sous, a, dx = 170, dy = -70) => { el.push({ obj, titre, sous, a, dx, dy }); return obj; };
    if (r.id === 'p410' || r.id === 'p300') {
      const m = r.options.find((o) => o.id === 'maille').valeurs.find((v) => v.id === cf.maille);
      const b = cloner(m.gabarit, racine); res.panier = b; res.ref = m.ref;
      const H = r.id === 'p410' ? m.hauteur ?? 0.14 : 0.155, W2 = r.id === 'p410' ? 0.1265 : 0.0965;
      let zSuivant = 0.037;
      if (r.id === 'p410') {
        if (cf.separation === 'croisillons') {
          const cr = poser(cloner('croisillons', b), 0, 0, 0.012);
          ajout(cr, 'Croisillons H50', 'Compartiments au pas de 20,5 mm', [0.15, -0.08, 0.05]);
          const g = new THREE.Group(); g.name = 'pieces'; b.add(g);
          for (let i = -8; i < 8; i++) for (let j = -3; j < 3; j++) if (!((i + j) % 2)) poser(cloner('pieces_douille', g), (i + 0.5) * 0.0205, (j + 0.5) * 0.0256, 0.014);
          ajout(g, 'Une pièce par compartiment', 'Aucun contact entre pièces', [0.05, 0.0, 0.03]);
          zSuivant = 0.064;
        } else if (cf.plateau !== 'aucun') {
          const v = r.options.find((o) => o.id === 'plateau').valeurs.find((x) => x.id === cf.plateau);
          const p = poser(cloner(cf.plateau, b), 0, 0, 0.012);
          ajout(p, v.titre ?? v.libelle, v.sous ?? '', [0.14, -0.07, 0.02]);
          ajout(pieces410(cf.plateau, p), 'Pièces posées', 'Protection des états de surface', [0.0, 0.0, 0.03], -180, 60);
          zSuivant = 0.057;
        } else {
          const g = new THREE.Group(); g.name = 'pieces'; b.add(g);
          for (let i = 0; i < 4; i++) poser(cloner('pieces_arbre', g), 0, -0.075 + i * 0.05, 0.021);
          ajout(g, 'Pièces en vrac', 'Sur le fond surélevé', [0.0, 0.0, 0.03], -180, 60);
        }
        if (cf.separation === 'grille' || cf.separation === 'croisillons') {
          const gr = poser(cloner('grille10x10', b), 0, 0, zSuivant);
          ajout(gr, 'Grille intercalaire 10 × 10', 'Sépare les rangs de pièces', [-0.15, -0.09, 0.0], -180, 60);
        }
        if (cf.couvercle) {
          const cv = poser(cloner('couvercle410', b), 0, 0, H - 0.028);
          ajout(cv, 'Couvercle 410', 'Charge maintenue en rotation', [0.18, 0.0, 0.03]);
          res.rotation = 'complete';
        }
      } else {
        const g = new THREE.Group(); g.name = 'pieces'; b.add(g);
        for (let i = 0; i < 5; i++) poser(cloner('pieces_douille', g), -0.1 + i * 0.05, 0, 0.012);
        ajout(g, 'Petites pièces', 'Maille fine adaptée', [0.0, 0.0, 0.03], -180, 60);
      }
      if (cf.tracafix) {
        const f = poser(cloner('tracafix', b), 0, -W2, H - 0.08, Math.PI);
        ajout(f, 'TraçaFIX', 'Document code-barres lu en entrée de ligne', [0, -0.01, 0.06], -190, 40);
        res.etiquette = 'TraçaFIX';
      }
    } else if (r.id === 'euro') {
      const h = r.options.find((o) => o.id === 'hauteur').valeurs.find((v) => v.id === cf.hauteur);
      const b = cloner(h.gabarit, racine); res.panier = b; res.ref = h.ref; res.etiquette = 'logement d’étiquette 210 mm';
      const H = h.h;
      let zP = 0.03;
      if (cf.ajusteur) {
        ajout(poser(cloner('euro_ajusteur', b), 0, 0, 0.02), 'Ajusteur au pas de 12 mm', 'Bloqué par lames ressorts', [0.27, 0.1, 0.03]);
        zP = 0.075;
      }
      if (cf.grille) {
        ajout(poser(cloner('euro_grille', b), 0, 0, cf.ajusteur ? 0.064 : 0.018), 'Grille 4 mm', cf.ajusteur ? 'Réduit la maille de l’ajusteur' : 'Grille intercalaire', [0.2, -0.1, 0.004], 170, 60);
        if (!cf.ajusteur) zP = 0.034;
      }
      const g = new THREE.Group(); g.name = 'pieces'; b.add(g);
      for (let i = 0; i < 6; i++) poser(cloner('pieces_arbre', g), -0.05, -0.13 + i * 0.05, zP);
      ajout(g, 'Pièces client', 'Arbres usinés', [0.0, 0.0, zP], -180, 60);
      let Ht = H;
      if (cf.rehausse) { ajout(poser(cloner('euro_rehausse', b), 0, 0, H), 'Rehausse 86 mm · vis inox', `Hauteur utile portée à ${Math.round((H + 0.086) * 1000)} mm`, [0.29, 0.1, 0.05]); Ht += 0.086; }
      if (cf.couvercle) { ajout(poser(cloner('euro_couvercle', b), 0, 0, Ht - 0.012), 'Couvercle verrouillable', 'Par les anses ou par vis inox', [0.2, -0.1, 0.02], -190, -60); res.rotation = 'complete'; }
    } else if (r.id === 'modul') {
      for (let k = 0; k < cf.plateaux; k++) {
        const t = poser(cloner('modul', racine), 0, 0, 0.072 * k);
        t.userData.plateau = k;
        if (k === 0 && matEtiquette) { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.022), matEtiquette); e.position.copy(B(0, -0.0995, 0.016)); t.add(e); }
        ajout(t, k === 0 ? 'Plateau MODUL' : `Plateau ${k + 1} empilé`, k === 0 ? 'Grille de posage 365 × 193' : 'Autoporteur, sans panier', [0.17, -0.09, 0.02]);
        const ins = garnirModul(t);
        if (k === 0) ajout(ins, 'Inserts verrouillés en 1/8 de tour', 'Démontables, sans outillage', [0.1, 0.05, 0.03]);
        else ins.userData.suit = t;
      }
      res.ref = 'MODUL-365x193'; res.etiquette = 'repère du plateau'; res.rotation = 'complete';
    } else if (r.id === 'horloger') {
      for (let k = 0; k < cf.plateaux; k++) {
        const t = poser(cloner('horloger', racine), 0, 0, 0.038 * k);
        ajout(t, k === 0 ? 'Plateau horloger' : `Plateau ${k + 1} empilé`, '150 emplacements 7 × 32 mm', [0.12, -0.1, 0.02]);
        const g = garnirHorloger(t); g.userData.suit = t;
      }
      res.ref = 'HORL-114983';
    }
    return res;
  }

  // -------------------------------------------------------------------------
  // Podium
  // -------------------------------------------------------------------------
  const podium = new THREE.Group(); podium.position.copy(SPOT).add(new THREE.Vector3(0, ZP, 0)); monde.add(podium);
  const vitrine = new THREE.Group(); podium.add(vitrine);
  let rotationVitrine = true, vitrineCtx = null;
  function viderVitrine() { while (vitrine.children.length) vitrine.remove(vitrine.children[0]); }
  function reperesRubrique() {
    for (const r of rub.reperes ?? []) if (vitrineCtx.panier) repere(vitrineCtx.panier, r.a, r.t, r.s, r.dx, r.dy);
    if (!vitrineCtx.panier) for (const e of vitrineCtx.el.slice(0, 2)) repere(e.obj, e.a, e.titre, e.sous, e.dx, e.dy);
  }
  function construireVitrine() {
    viderVitrine();
    vitrineCtx = assembler(rub, conf(), vitrine);
    reperesRubrique();
  }
  function cadrer(objet, k = 1.35, dir = new THREE.Vector3(0.5, 0.5, 0.95)) {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(objet);
    const s = box.getBoundingSphere(new THREE.Sphere());
    const demi = THREE.MathUtils.degToRad(camera.fov / 2);
    const horiz = Math.atan(Math.tan(demi) * Math.max(camera.aspect, 0.5));
    const dist = Math.max(0.35, s.radius / Math.sin(Math.min(demi, horiz)) * k);
    const cible = s.center.clone();
    if (canvas.clientWidth > 760) cible.x -= s.radius * 0.3;   // panneau à gauche : produit décalé à droite
    return { position: cible.clone().addScaledVector(dir.normalize(), dist).toArray(), cible: cible.toArray(), brute: true };
  }
  function presenter(voler = true) {
    jeton++;   // les séquences en cours s'arrêtent (leurs tweens sont soldés à l'image suivante)
    effacerReperes();
    nettoyerCycle();
    mode = 'presentation'; etapesEl.hidden = true; etapesEl.classList.remove('termine'); document.body.classList.remove('atp-en-cycle');
    construireVitrine();
    majPanneau();
    if (voler) allerVue(cadrer(vitrine, rub.recul ?? 1.35), false, false, 'vue', 1.3, true);
  }
  function reconfigurer() { presenter(false); emettreEtat(); }
  function choisir(id, voler = true) {
    const r = rubriques.find((x) => x.id === id);
    if (!r) return;
    rub = r;
    presenter(voler);
  }

  // -------------------------------------------------------------------------
  // Démonstration de la rubrique : montage pas à pas de la configuration choisie, puis geste propre à la gamme
  // -------------------------------------------------------------------------
  const descendre = (o, de, vers, d = 0.6) => tween(d, (k) => { o.position.y = de + (vers - de) * k; });
  async function lancerDemo() {
    if (!rub) return;
    if (mode !== 'presentation') presenter(false);
    const id = ++jeton;
    effacerReperes();
    const tournait = rotationVitrine;
    rotationVitrine = false; majBoutons();
    const r0 = vitrine.rotation.y % (Math.PI * 2);
    tween(0.8, (k) => { vitrine.rotation.y = r0 + (0.35 - r0) * k; });
    try {
      allerVue(cadrer(vitrine, (rub.recul ?? 1.35) * 1.25), false, false, 'vue', 1.0, true);
      const els = vitrineCtx.el;
      const suiveurs = [];
      vitrineCtx.racine.traverse((o) => { if (o.userData.suit) suiveurs.push(o); });
      for (const e of els) e.obj.visible = false;
      for (const s of suiveurs) s.visible = false;
      if (rub.id === 'modul') await demoInsert(id);
      await pause(0.5); verifier(id);
      for (const e of els) {
        const y1 = e.obj.position.y;
        e.obj.visible = true;
        for (const s of suiveurs) if (s.userData.suit === e.obj) s.visible = true;
        await descendre(e.obj, y1 + 0.35, y1, 0.7); verifier(id);
        effacerReperes();
        repere(e.obj, e.a, e.titre, e.sous, e.dx, e.dy);
        await pause(1.1); verifier(id);
      }
      effacerReperes();
      if (rub.id === 'p410' || rub.id === 'p300') await demoGerbage(id);
      reperesRubrique();
    } catch (e) { if (e.message !== 'interrompu') console.error(e); }
    if (id === jeton) { rotationVitrine = tournait; majBoutons(); }
  }
  async function demoInsert(id) {   // un insert MODUL enfoncé puis tourné d'1/8 de tour, sur un plateau nu
    const t = cloner('modul', vitrineCtx.racine);
    const { xs, ys } = trousModul();
    const x = xs[Math.floor(xs.length / 2) - 2], y = ys[Math.floor(ys.length / 2)];
    const demo = poser(cloner('clip_berceau_rouge', t), x, y, 0.08);
    const q = new THREE.Vector3(x, 0.026, -y);
    allerVue({ position: t.localToWorld(q.clone().add(new THREE.Vector3(0.12, 0.13, 0.2))).toArray(), cible: t.localToWorld(q.clone()).toArray(), brute: true }, false, false, 'vue', 1.0, true);
    await pause(1.0); verifier(id);
    await descendre(demo, 0.08, 0.026, 0.7); verifier(id);
    repere(demo, [0, 0, 0.03], 'Corps 6 pans dans l’alvéole', 'Puis 1/8 de tour pour verrouiller', 150, -80);
    await tween(0.9, (k) => { demo.rotation.y = (Math.PI / 4) * k; }); verifier(id);
    await pause(1.4); verifier(id);
    effacerReperes();
    t.removeFromParent();
    allerVue(cadrer(vitrine, (rub.recul ?? 1.35) * 1.25), false, false, 'vue', 1.0, true);
  }
  async function demoGerbage(id) {   // paniers gerbés : sur le couvercle s'il y en a un, sinon sur les anses relevées
    const b = vitrineCtx.panier, g = b.userData.pid, cf = conf();
    const avecCouvercle = rub.id === 'p410' && cf.couvercle;
    const H = rub.id === 'p410' ? 0.14 : 0.155;
    const anses = (o) => ['+1', '-1'].map((s) => o.getObjectByName(`VX_P_${g}_anse${s}`)).filter(Boolean);
    const lever = (o, haut, d = 0.7) => Promise.all(anses(o).map((a) => {
      const q0 = a.quaternion.clone(); if (!a.userData.repli) a.userData.repli = q0.clone();
      const q1 = haut ? new THREE.Quaternion() : a.userData.repli;
      return tween(d, (k) => a.quaternion.slerpQuaternions(q0, q1, k));
    }));
    allerVue(cadrer(vitrine, 2.1), false, false, 'vue', 1.0, true);
    const pas = avecCouvercle ? H + 0.003 : (rub.id === 'p300' ? 0.135 : 0.125);
    if (!avecCouvercle) { await lever(b, true); verifier(id); }
    const pile = [];
    for (let k = 1; k <= 2; k++) {
      const c = cloner(g, vitrineCtx.racine); pile.push(c);
      if (!avecCouvercle) anses(c).forEach((a) => { a.userData.repli = a.quaternion.clone(); a.quaternion.identity(); });
      await descendre(c, 0.9, pas * k, 0.7); verifier(id);
      if (avecCouvercle) { const cv = cloner('couvercle410', c); poser(cv, 0, 0, H - 0.028); }
      if (k === 1) repere(c, [0.2, 0, 0.0], avecCouvercle ? 'Gerbable sur le couvercle' : 'Gerbable sur les anses', avecCouvercle ? 'Jusqu’à 3 niveaux sans les anses' : `Pas de gerbage : ${Math.round(pas * 1000)} mm`, 170, -60);
    }
    await pause(1.8); verifier(id);
    for (const c of pile.reverse()) { await descendre(c, c.position.y, 0.9, 0.45); c.removeFromParent(); }
    effacerReperes();
    if (!avecCouvercle) { await lever(b, false); verifier(id); }
    allerVue(cadrer(vitrine, rub.recul ?? 1.35), false, false, 'vue', 1.0, true);
  }

  // -------------------------------------------------------------------------
  // Cycle de lavage de la configuration affichée
  // -------------------------------------------------------------------------
  let charge = null;
  const ETAPES = [['scan', 'Lecture étiquette'], ['entree', 'Chargement'], ['lavage', 'Lavage'], ['egouttage', 'Soufflage · égouttage'], ['robot', 'Dépose robot']];
  function majEtapes(id) {
    etapeCourante = id;
    const ol = etapesEl.querySelector('ol'); ol.innerHTML = '';
    const liste = ETAPES.filter(([k]) => k !== 'robot' || rub.id === 'modul');
    let passe = true;
    for (const [k, t0] of liste) {
      const t = k === 'lavage' ? (charge?.userData.rotation === 'complete' ? 'Lavage + rotation' : 'Lavage + oscillation') : t0;
      const li = document.createElement('li'); li.textContent = t;
      if (k === id) { li.className = 'en-cours'; passe = false; } else if ((passe && id) || id === 'fin') li.className = 'fait';
      ol.append(li);
    }
    emettreEtat();
  }
  const robotDepose = [];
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
  function construireCharge() {
    const c = new THREE.Group(); c.name = '__charge'; monde.add(c);
    const a = assembler(rub, conf(), c);
    c.userData = { ref: a.ref, etiquette: a.etiquette, rotation: a.rotation };
    c.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c);
    c.userData.haut = box.max.y - box.min.y;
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
    if (!rub) return;
    presenter(false);
    const id = ++jeton;
    mode = 'cycle'; etapesEl.classList.remove('termine'); majBoutons();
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
      // plan large : le panier et l'écran du lecteur (résultat de la lecture) sont dans le cadre
      allerVue({ position: B(-2.55, -1.75, 1.5).toArray(), cible: B(-3.4, -0.3, 1.12).toArray(), brute: true }, false, false, 'vue', 1.0, true);
      await pause(0.8); verifier(id);
      if (charge.userData.etiquette) {
        repere(charge, [0, -0.2, 0.09], `Lecture : ${charge.userData.etiquette}`, 'Sans manipulation du panier', 230, 30);
        for (let i = 0; i < 3; i++) { await tween(0.18, (k) => { if (matLaser) matLaser.opacity = 0.85 * Math.sin(k * Math.PI); }); verifier(id); }
        dessinerEcran(ecranScan, `${charge.userData.ref} : OK`, ['Lot 24-0917 · tarage contrôlé', `Programme : ${C.programme ?? 'solvant A3 140 °C'}`,
          charge.userData.rotation === 'complete' ? 'Rotation berceau : oui' : 'Charge ouverte : oscillation'], '#ffb80d');
      } else {
        for (let i = 0; i < 2; i++) { await tween(0.25, (k) => { if (matLaser) matLaser.opacity = 0.85 * Math.sin(k * Math.PI); }); verifier(id); }
        dessinerEcran(ecranScan, 'AUCUNE ÉTIQUETTE', ['Saisie opérateur requise', `Référence : ${charge.userData.ref}`, 'Conseil : TraçaFIX sur le panier'], '#ff8a3d');
        repere(charge, [0, -0.1, 0.09], 'Pas d’étiquette lisible', 'Ajoutez le TraçaFIX dans la configuration', 230, 30);
      }
      await pause(1.8); verifier(id);
      effacerReperes();
      // 2. chargement
      majEtapes('entree');
      allerVue({ position: B(-2.7, -2.3, 1.75).toArray(), cible: B(-1.0, 0, 1.0).toArray(), brute: true }, false, false, 'vue', 1.2, true);
      await deplacer(-1.85, 1.4, id);
      dessinerEcran(ecranIhm, 'CHARGEMENT', ['Porte entrée : ouverte'], '#ffb80d');
      await porte(L.porteE, true, id);
      await deplacer(0, 1.8, id);
      await porte(L.porteE, false, id);
      // 3. lavage : rotation complète si la charge est fermée, oscillation sinon
      majEtapes('lavage');
      allerVue({ position: B(0.55, -1.45, 1.32).toArray(), cible: B(0, 0, 0.98).toArray(), brute: true }, false, false, 'vue', 1.2, true);
      await tween(0.8, (k) => opaciteFacade(1 - 0.88 * k)); verifier(id);
      const py0 = base.presseur.y, py1 = Math.min(py0, (ZC + H) - 0.97 + 0.016);
      await tween(0.6, (k) => { L.presseur.position.y = py0 + (py1 - py0) * k; }); verifier(id);
      L.pivot.attach(charge);
      jets.actif = true;
      const complete = charge.userData.rotation === 'complete';
      repere(charge, [0.2, -0.15, Math.min(H * 0.6, 0.12)], 'Perchloréthylène 120 °C', 'Solvants A3 140 °C · hydrocarbures', 210, -150);
      const tours = 2, dureeLavage = 7.0;
      await tween(dureeLavage, (k) => {
        L.pivot.rotation.x = complete ? k * tours * Math.PI * 2 : Math.sin(k * Math.PI * 6) * 0.5 * Math.sin(k * Math.PI);
        dessinerEcran(ecranIhm, 'LAVAGE EN COURS', [C.programme ?? 'Solvant A3 · 140 °C',
          complete ? `Rotation : ${Math.min(tours, Math.floor(k * tours) + 1)} / ${tours} tours` : 'Oscillation ± 30° (charge ouverte)'], '#ffb80d', k);
        if (k > 0.4 && reperes.length < 2) {
          if (complete) repere(charge, [-0.18, -0.15, H * 0.5], 'Charge fermée : rotation complète', 'Le jet atteint chaque pièce', -220, 140);
          else repere(charge, [-0.18, -0.15, H * 0.5], 'Sans couvercle : oscillation', 'La rotation complète demande un couvercle', -220, 140);
        }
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
      repere(charge, [0.1, -0.15, 0.01], rub.id === 'p410' || rub.id === 'p300' || rub.id === 'euro' ? 'Fond surélevé' : 'Plateaux ajourés', 'Égouttage rapide, pas de rétention', 180, 90);
      await pause(2.2); verifier(id);
      gouttes.actif = false;
      effacerReperes();
      ihmAttente();
      // 5. dépose robotisée (plateaux MODUL autoporteurs)
      if (rub.id === 'modul') {
        majEtapes('robot');
        allerVue({ position: B(6.3, -1.0, 2.9).toArray(), cible: B(5.0, 1.1, 0.95).toArray(), brute: true }, false, false, 'vue', 1.3, true);
        await deplacer(4.35, 1.3, id);
        const plateaux = [];
        charge.traverse((o) => { if (o.userData.plateau !== undefined) plateaux.push(o); });
        plateaux.sort((a, b) => b.userData.plateau - a.userData.plateau);   // du haut vers le bas
        let q = ik(ROBOT_REPOS);
        const allerA = async (T, serre, d) => { const a = q.slice(), b = ik(T); await tween(d, (k) => { q = a.map((v, i) => v + (b[i] - v) * k); poserRobot(q, serre); }); verifier(id); };
        const depot = [5.6, 2.0, 0.88];
        for (let n = 0; n < plateaux.length; n++) {   // plateau par plateau, restitués empilés sur la table
          const p = plateaux[n];
          const prise = [4.35, 0, ZC + 0.072 * p.userData.plateau + 0.03];
          const pose = [depot[0], depot[1], depot[2] + 0.072 * n];
          await allerA([prise[0], prise[1], prise[2] + 0.25], false, n ? 0.8 : 1.1);
          await allerA(prise, false, 0.6);
          poserRobot(q, true); await pause(0.2); verifier(id);
          L.tcp.attach(p);
          if (n === 0) repere(p, [0.12, -0.08, 0.03], 'Plateau positionné avec précision', 'Prise robot sans reprise manuelle', 200, -120);
          await allerA([prise[0], prise[1], prise[2] + 0.3], true, 0.6);
          await allerA([pose[0], pose[1], pose[2] + 0.3], true, 1.4);
          await allerA(pose, true, 0.6);
          monde.attach(p); robotDepose.push(p);
          poserRobot(q, false); await pause(0.2); verifier(id);
          if (n === 0) { effacerReperes(); repere(p, [-0.17, -0.09, 0.03], 'Autoporteur : plus besoin de panier', 'Même support de l\u2019usinage au contrôle', -200, 90); }
          await allerA([pose[0], pose[1], pose[2] + 0.3], false, 0.5);
        }
        await allerA(ROBOT_REPOS, false, 1.0);
      }
      majEtapes('fin');
      dessinerEcran(ecranIhm, 'CYCLE TERMINÉ', ['Charge propre et égouttée'], '#6fbf73');
      // cycle terminé : la scène reste en place, plus rien à arrêter ; « Cycle de lavage » le relance
      mode = 'termine';
      etapesEl.classList.add('termine');
      majBoutons();
      emettreEtat();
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
    if (jets.actif) for (let n = 0; n < 1560 * dt; n++) {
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
    if (L.feuO) L.feuO.visible = jets.actif || (mode === 'cycle' && etapeCourante === 'lavage');
    majReperes();
  });

  // -------------------------------------------------------------------------
  // Réinitialiser (bouton du moteur), API iframe
  // -------------------------------------------------------------------------
  document.querySelector('#reinit')?.addEventListener('click', () => { setTimeout(() => { rotationVitrine = true; presenter(); }, 0); });
  function emettreEtat() {
    if (window.parent === window) return;
    window.parent.postMessage({ source: 'visionneuse', type: 'atplast', rubrique: rub?.id, configuration: rub ? { ...conf() } : null, mode, etape: etapeCourante }, '*');
  }
  function appliquerConfig(c) {
    for (const [k, v] of Object.entries(c ?? {})) if (k in conf()) conf()[k] = v;
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || window.parent === window) return;
    const m = e.data;
    if (!m || typeof m !== 'object') return;
    if (m.type === 'rubrique') { if (m.configuration && rubriques.some((r) => r.id === m.id)) { rub = rubriques.find((r) => r.id === m.id); appliquerConfig(m.configuration); } choisir(m.id); }
    else if (m.type === 'configuration') { appliquerConfig(m.valeurs); presenter(false); }
    else if (m.type === 'demo') lancerDemo();
    else if (m.type === 'cycle') lancerCycle();
    else if (m.type === 'rotation') { rotationVitrine = !!m.valeur; majBoutons(); }
    else if (m.type === 'arreter') presenter();
    else return;
    emettreEtat();
  });

  // rubrique d'arrivée : ?rubrique=<id> (et ?<option>=<valeur>), sinon la première
  const q = new URLSearchParams(location.search);
  rub = rubriques.find((r) => r.id === q.get('rubrique')) ?? rubriques[0];
  for (const o of rub.options ?? []) if (q.has(o.id)) conf()[o.id] = o.type === 'interrupteur' ? q.get(o.id) === '1' : (o.valeurs.find((v) => String(v.id) === q.get(o.id))?.id ?? conf()[o.id]);
  construireVitrine();
  majPanneau();
  const v0 = cadrer(vitrine, rub.recul ?? 1.35);
  config.vues.presentation = { libelle: 'Produit', position: v0.position, cible: v0.cible };
  config.vueInitiale = 'presentation';
  window.atplast = { choisir, lancerCycle, lancerDemo, presenter, confs, get rubrique() { return rub?.id; }, get mode() { return mode; }, get etape() { return etapeCourante; }, get charge() { return charge; }, get rotation() { return rotationVitrine; } };
}
