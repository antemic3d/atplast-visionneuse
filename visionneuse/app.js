// Visionneuse 3D configurable — moteur générique (ANTEMIC).
// Un projet = trois fichiers posés ensemble dans un dossier : le modèle .glb, la
// configuration .json et (facultatif) une feuille de style .css. Les chemins écrits
// dans le JSON (modele, theme, marque.logo) sont relatifs au fichier JSON.
//
// Adresse : visionneuse/?projet=/chemin/vers/projet.json
//   options : &embed=1 (sans marque) · &etat=ouvert · &point=<id> · #reglages (équipe 3D)
// Le JSON doit être servi par le même site que la visionneuse (sécurité).
// Si le GLB porte les extras de l'add-on (scenes[0].extras.configurateur, extras.role),
// ils complètent la configuration.
//
// API iframe (postMessage) : { type:'deployer', valeur:true|false }, { type:'point', id },
//   { type:'niveau', id, valeur }, { type:'cotes', valeur } ;
//   émet { source:'visionneuse', type:'pret' | 'etat', ... }.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer, ProductStage } from './core/product-loader.js';
import { Rendu, RENDU_DEFAUT, partAmbiance, partCommune, CLES_MESURES_COMMUNES } from './rendu.js';

const params = new URLSearchParams(location.search);
if (params.get('embed') === '1') document.body.classList.add('integre');

const $ = (s) => document.querySelector(s);
const canvas = $('#vue3d');
const calque = $('#calque');

function arreter(message) {
  $('#chargement').classList.add('erreur');
  $('#chargement-texte').textContent = message;
  throw new Error(message);
}

// ---------------------------------------------------------------------------
// Projet : configuration JSON (même origine), thème CSS, marque
// ---------------------------------------------------------------------------
const projet = params.get('projet') || document.documentElement.dataset.projet;
if (!projet) arreter('Aucun projet indiqué. Ajoutez ?projet=chemin/vers/projet.json à l’adresse.');
const configUrl = new URL(projet, location.href);
if (configUrl.origin !== location.origin) arreter('La configuration doit être hébergée sur le même site que la visionneuse.');
let config;
try {
  const res = await fetch(configUrl, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status}`);
  config = await res.json();
} catch (err) {
  arreter(`Configuration illisible (${configUrl.pathname}) : ${err.message}. Vérifiez le chemin et la syntaxe JSON.`);
}
const relatif = (chemin) => (chemin ? new URL(chemin, configUrl).href : null);

if (config.theme) {
  const lien = document.createElement('link');
  lien.rel = 'stylesheet';
  lien.href = relatif(config.theme) + (config.version ? `?v=${encodeURIComponent(config.version)}` : '');   // version : contourne le cache du navigateur
  document.head.append(lien);
}
// écran de chargement : aperçu flouté de la visionneuse (config.apercu, relatif au JSON)
if (config.apercu) {
  const url = relatif(config.apercu) + (config.apercuVersion ? `?v=${config.apercuVersion}` : '');
  $('#chargement-fond').style.backgroundImage = `url("${url}")`;
  $('#chargement').classList.add('avec-apercu');
}
{
  const m = config.marque ?? {};
  document.title = m.titrePage || [m.nom, 'Visionneuse 3D'].filter(Boolean).join(' — ');
  const logo = $('#marque-logo');
  if (m.logo) { logo.src = relatif(m.logo); logo.alt = m.nomEntreprise || ''; $('#chargement-logo').src = logo.src; }
  else { logo.hidden = true; $('.separateur')?.setAttribute('hidden', ''); $('#chargement-logo')?.setAttribute('hidden', ''); }   // masqués : l'éditeur peut en ajouter un
  if (+m.tailleLogo) logo.style.height = `${+m.tailleLogo}px`;   // hauteur du logo du bandeau, en px
  $('#marque-nom').textContent = m.nom || '';
  $('#marque-sous-titre').textContent = m.sousTitre || '';
  if (!m.logo && !m.nom) $('.marque').hidden = true;
  if (m.aideGeste === false) $('#aide-geste').remove();
}

// Rendu enregistré dans la page (claude.ai, bouton « Enregistrer ») : prioritaire sur la config
try {
  const enregistre = JSON.parse(document.getElementById('rendu-enregistre')?.textContent || 'null');
  if (enregistre) config.rendu = enregistre;
  // Ambiances (config.variantes) : celle d'ouverture fixe le rendu de départ
  else if (config.variantes?.length) {
    const v = config.variantes.find((x) => x.id === config.varianteActive) ?? config.variantes[0];
    config.rendu = { ...(config.rendu ?? {}), ...partAmbiance(v.rendu) };   // l'ambiance ne remplace que lumière et couleurs
    config.varianteCourante = v.id;
  }
} catch { /* bloc absent ou invalide */ }
const modelUrl = relatif(config.modele);
if (!modelUrl) arreter('La configuration n’indique pas de modèle (champ « modele »).');

const renderer = createRenderer(canvas);
const stage = new ProductStage(renderer, { onWarning: (m) => console.warn('[visionneuse]', m) });
const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.4;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI * 0.62;

async function fetchWithProgress(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  // Content-Length peut être la taille COMPRESSÉE (gzip/brotli, ex. GitHub Pages) alors que le
  // flux lu est décompressé : on accumule les morceaux sans préallouer, et la barre est plafonnée.
  const total = +res.headers.get('content-length') || 0;
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader();
  const morceaux = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    morceaux.push(value); n += value.length;
    if (total) $('#progression').style.width = `${Math.min(99, Math.round((n / total) * 100))}%`;
  }
  const buf = new Uint8Array(n);
  let o = 0;
  for (const m of morceaux) { buf.set(m, o); o += m.length; }
  $('#progression').style.width = '100%';
  return buf.buffer;
}

try {
  const data = await fetchWithProgress(modelUrl);
  $('#chargement-texte').textContent = 'Préparation de la scène…';
  await stage.load(data);
} catch (err) {
  $('#chargement-texte').textContent = `Impossible de charger le modèle (${err.message}).`;
  throw err;
}

// Rendu : fond transparent (ciel en CSS), studio intégré, pas d'ombre de contact (sol modélisé).
await stage.applySettings({
  ...(stage.gltf.scene.userData?.viewer ?? {}),
  background: { mode: 'TRANSPARENT' },
  ground: { contactShadow: false, opacity: 0, blur: 0 },
});

// ---------------------------------------------------------------------------
// Noms d'objets Blender → Object3D (via les associations du GLTFLoader)
// ---------------------------------------------------------------------------
const json = stage.gltf.parser.json;
const parNom = new Map();
stage.gltf.scene.traverse((o) => {
  const a = stage.gltf.parser.associations.get(o);
  if (a && a.nodes !== undefined) {
    const nom = json.nodes[a.nodes].name;
    if (nom && !parNom.has(nom)) parNom.set(nom, o);
  }
});

// Rôles : extras du GLB (role) prioritaires, sinon fichier de configuration
config.points ??= [];
config.vues ??= {};
const roles = structuredClone(config.roles ?? {});
stage.gltf.scene.traverse((o) => {
  const r = o.userData?.role;
  if (!r) return;
  const nom = [...parNom].find(([, v]) => v === o)?.[0];
  if (!nom) return;
  (roles[r] ??= []);
  if (!roles[r].includes(nom)) roles[r].push(nom);
});
const glbConfig = stage.gltf.scene.userData?.configurateur;
if (glbConfig?.niveaux) Object.assign(config.niveaux, glbConfig.niveaux);

for (const nom of config.masques ?? []) { const o = parNom.get(nom); if (o) o.visible = false; }
const sousSol = (config.sousSol ?? []).map((n) => parNom.get(n)).filter(Boolean);

function maillages(role) {
  const out = [];
  for (const nom of roles[role] ?? []) {
    const o = parNom.get(nom);
    if (!o) { console.warn(`[visionneuse] objet « ${nom} » (rôle ${role}) absent du GLB`); continue; }
    o.traverse((m) => { if (m.isMesh) out.push(m); });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Matériaux : corrections de l'export (feuilles, bois, sol) puis états
// ---------------------------------------------------------------------------
const etatInitialMat = new Map();
for (const [nom, mats] of stage.materials) {
  const o = config.materiaux?.[nom];
  for (const m of mats) {
    if (o) {
      if (o.couleur) m.color.set(o.couleur);
      // découpe nette (feuilles) : alpha de la texture en masque, sans tri de transparence
      if (o.decoupe) { m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; }
      // opaque (toile) : l'alpha de la texture est ignoré, plus aucune vue au travers
      if (o.opaque) { m.transparent = false; m.opacity = 1; m.alphaTest = 0; m.depthWrite = true; m.alphaMap = null; }
      if (o.metal !== undefined) m.metalness = o.metal;
      if (o.rugosite !== undefined) m.roughness = o.rugosite;
      m.needsUpdate = true;
    }
    etatInitialMat.set(m, {
      color: m.color.clone(), opacity: m.opacity, transparent: m.transparent,
      depthWrite: m.depthWrite, alphaTest: m.alphaTest,
    });
  }
}
function materiauxDe(meshes) {
  const s = new Set();
  for (const m of meshes) for (const mat of [].concat(m.userData.__matOrigine ?? m.material)) s.add(mat);
  return [...s];
}
const vigne = [...maillages('vigneFeuilles'), ...maillages('vigneBois')];
const vigneMats = materiauxDe(vigne);
const solMats = materiauxDe(maillages('sol'));

// Colorimétrie, environnement HDRI et lumières : canopee.config.json > rendu
const rendu = new Rendu(stage, renderer, canvas);
await rendu.appliquer(config.rendu ?? {});
for (const m of maillages('sol')) { m.castShadow = false; m.receiveShadow = true; }


// ---------------------------------------------------------------------------
// Repères de hauteur (config.niveaux) : un bouton d'outil par niveau
// ---------------------------------------------------------------------------
const E = config.niveaux?.etendue ?? { xMin: -3, xMax: 3, zMin: -0.5, zMax: 0.5 };
const niveaux = {};
const icoNiveau = '<svg viewBox="0 0 24 24"><path d="M3 8h18" stroke-dasharray="3 2.5"/><path d="M6 20V13M12 20V11M18 20V14"/></svg>';
for (const [id, n] of Object.entries(config.niveaux ?? {})) {
  if (id === 'etendue' || typeof n?.hauteur !== 'number') continue;
  const bt = document.createElement('button');
  bt.className = 'outil niveau';
  bt.dataset.niveau = id;
  bt.dataset.info = n.libelle || id;
  bt.setAttribute('aria-pressed', 'false');
  bt.innerHTML = icoNiveau;
  $('#cotes').before(bt);
  // Rectangle vertical dans l'axe du rang, du sol à la hauteur (cahier : « rectangle sur toute
  // la longueur »), bord supérieur marqué. Lisible de face comme de trois quarts.
  // Géométries unitaires : longueur, épaisseur et position se règlent ensuite (rendu.niveaux.<id>).
  const g = new THREE.Group();
  const repere = new THREE.Group();
  const plan = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: n.couleur, transparent: true, opacity: n.opacite ?? 0.3, side: THREE.DoubleSide, depthWrite: false }),
  );
  plan.renderOrder = 2;
  const ligne = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: n.couleurTrait || n.couleur }));
  ligne.renderOrder = 3;
  repere.add(plan, ligne);
  const groupeCote = new THREE.Group();
  g.add(repere, groupeCote);
  g.visible = false;
  stage.scene.add(g);
  const label = document.createElement('div');
  label.className = `repere ${id}`;
  const sp = document.createElement('span');
  sp.textContent = n.libelle;
  label.append(sp);
  if (n.libelleEnDessous) label.classList.add('dessous');
  label.hidden = true;
  calque.append(label);
  niveaux[id] = { groupe: g, repere, plan, ligne, groupeCote, label, hauteur: n.hauteur, ancre: new THREE.Vector3(), bascule: false };
}
// Valeurs de départ des réglages de repère (l'éditeur les affiche tant qu'elles n'ont pas été modifiées)
const DEFAUTS_NIVEAUX = Object.fromEntries(Object.entries(niveaux).map(([id], idx) => {
  const n = config.niveaux[id];
  return [id, {
    couleurPlan: n.couleur, opacitePlan: n.opacite ?? 0.3, couleurTrait: n.couleurTrait || n.couleur,
    epaisseurTrait: 0.014, longueur: +(E.xMax - E.xMin).toFixed(3), ligneX: 0, ligneY: 0, ligneZ: 0,
    coteCouleur: '#1d1d1b', coteEpaisseur: 0.006, coteX: +(0.3 + idx * 0.22).toFixed(3), coteY: 0, coteZ: 0,
    libelleX: 0, libelleY: 0, libelleZ: 0, libelleTaille: 13,
    libelleFond: '#ffffff', libelleTexte: '#1d1d1b', libelleBordure: '#ffffff00', libellePolice: 'Geist',
    // vignette en cm : réglages propres au repère, indépendants des mesures (null explicite = suivre les mesures)
    coteEtiquetteFond: '#1d1d1b', coteEtiquetteTexte: '#ffffff', coteEtiquetteBordure: '#1d1d1b', coteEtiquettePolice: 'Geist',
    coteEtiquetteX: 0, coteEtiquetteY: 0, coteEtiquetteZ: 0, coteEtiquetteTaille: 12.5,
  }];
}));

// ---------------------------------------------------------------------------
// Sol en coupe (ancrage)
// ---------------------------------------------------------------------------
const solBox = new THREE.Box3();
for (const m of maillages('sol')) solBox.expandByObject(m);
const coupe = new THREE.Mesh(
  new THREE.BoxGeometry(solBox.max.x - solBox.min.x, 0.85, solBox.max.z - solBox.min.z),
  new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
);
coupe.position.set((solBox.min.x + solBox.max.x) / 2, solBox.min.y - 0.425, (solBox.min.z + solBox.max.z) / 2);
coupe.visible = false;
coupe.renderOrder = 1;
stage.scene.add(coupe);

// ---------------------------------------------------------------------------
// Cotes (équerre)
// ---------------------------------------------------------------------------
const cotes = {};
// Traits en cylindres fins : leur épaisseur se règle (rendu.mesures.epaisseur, en m),
// contrairement aux lignes WebGL qui restent à 1 pixel.
const matCote = new THREE.MeshBasicMaterial({ color: '#1d1d1b', depthTest: false, transparent: true, toneMapped: false });
const geoTrait = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
const traits = [];
const axeY = new THREE.Vector3(0, 1, 0);
function trait(a, b, mat = matCote, liste = traits) {
  const d = b.clone().sub(a), m = new THREE.Mesh(geoTrait, mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(axeY, d.clone().normalize());
  m.userData.longueur = d.length();
  m.renderOrder = 10;
  m.castShadow = m.receiveShadow = false;
  liste.push(m);
  return m;
}
const mesures = {
  epaisseur: 0.006, ecartementX: 0, ecartementY: 0, ecartementZ: 0, opaciteVigne: 0.12, couleur: '#1d1d1b',
  etiquetteFond: '#1d1d1b', etiquetteTexte: '#ffffff', etiquetteBordure: '#1d1d1b', etiquettePolice: 'Geist',
};
const POLICES = { Geist: '"Geist", "Helvetica Neue", Arial, sans-serif', Helvetica: '"Helvetica Neue", Helvetica, Arial, sans-serif', Arial: 'Arial, sans-serif', Georgia: 'Georgia, "Times New Roman", serif', Système: 'system-ui, -apple-system, "Segoe UI", sans-serif', Mono: 'ui-monospace, Consolas, monospace' };
// Couleurs : #RRGGBB ou #RRGGBBAA (transparence dans les deux derniers chiffres)
function couleurAlpha(s, defaut = '#1d1d1b') {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(s ?? '').trim());
  if (!m) return { hex: s || defaut, a: 1 };
  return { hex: `#${m[1]}`, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
}
function teinter(mat, s, opacite = 1) {
  const c = couleurAlpha(s);
  mat.color.set(c.hex);
  mat.opacity = c.a * opacite;
  mat.transparent = true;
  mat.depthWrite = mat.opacity >= 0.999 && mat.userData.depthWrite !== false;
}
// Réglages des mesures selon l'état de la toile : rendu.mesures pour la toile repliée,
// complétés par rendu.mesuresDeploye (seulement les valeurs qui changent) pour la toile déployée
function mesuresPour(etatToile) {
  if (etatToile !== 'ouvert') return mesures;
  const r = { ...mesures };
  for (const [k, x] of Object.entries(rendu.etat.mesuresDeploye ?? {})) {
    if (x !== null && x !== undefined && x !== '' && !CLES_MESURES_COMMUNES.includes(k)) r[k] = x;
  }
  return r;
}
const toileDeployee = () => { try { return anim.cible === ouvertT; } catch { return false; } };
function appliquerMesures(v = {}) {
  Object.assign(mesures, v);
  for (const [etatToile, c] of Object.entries(typeof cotes === 'object' ? cotes : {})) {
    const m = mesuresPour(etatToile);
    const r = Math.max(+m.epaisseur || 0.006, 0.0005) / 2;
    for (const t of c.traits) t.scale.set(r, t.userData.longueur, r);
    teinter(c.mat, m.couleur);
    const e = new THREE.Vector3(m.ecartementX ?? 0, m.ecartementY ?? 0, m.ecartementZ ?? 0);
    const propre = (f) => new THREE.Vector3(m[`${f}X`] ?? 0, m[`${f}Y`] ?? 0, m[`${f}Z`] ?? 0);
    for (const sg of c.sous) sg.position.copy(sg.userData.decal).multiply(e).add(propre(sg.userData.famille));
    // vignette : suit son trait, plus un décalage propre à la famille (…EtiquetteX/Y/Z, en m)
    for (const l of c.labels) {
      const f = l.famille, dv = new THREE.Vector3(m[`${f}EtiquetteX`] ?? 0, m[`${f}EtiquetteY`] ?? 0, m[`${f}EtiquetteZ`] ?? 0);
      l.pos.copy(l.decal).multiply(e).add(propre(f)).add(l.base).add(dv);
      const st = l.el.style;
      st.setProperty('--cote-fond', m.etiquetteFond);
      st.setProperty('--cote-texte', m.etiquetteTexte);
      st.setProperty('--cote-bordure', m.etiquetteBordure);
      st.setProperty('--cote-police', POLICES[m.etiquettePolice] ?? POLICES.Geist);
      st.setProperty('--cote-taille', `${+m.etiquetteTaille || 12.5}px`);
    }
  }
  try { appliquerNiveaux(); } catch { /* repères pas encore prêts */ }
  const st = calque.style;   // vignettes des cotes
  st.setProperty('--cote-fond', mesures.etiquetteFond);
  st.setProperty('--cote-texte', mesures.etiquetteTexte);
  st.setProperty('--cote-bordure', mesures.etiquetteBordure);
  st.setProperty('--cote-police', POLICES[mesures.etiquettePolice] ?? POLICES.Geist);
  st.setProperty('--cote-taille', `${+mesures.etiquetteTaille || 12.5}px`);
  try { appliquerEtat(); } catch { /* au démarrage, l'état n'existe pas encore */ }
}
const CENTRE_COTES = new THREE.Vector3(0, 0.6, 0);
const sousCotes = [];
for (const [etat, liste] of Object.entries(config.cotes ?? {})) {
  const g = new THREE.Group();
  const labels = [], traitsEtat = [], sous = [];
  const mat = etat === 'ferme' ? matCote : matCote.clone();
  for (const c of liste) {
    const a = new THREE.Vector3(...c.de), b = new THREE.Vector3(...c.a);
    const dir = b.clone().sub(a).normalize();
    const perp = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const t = 0.025;
    // écartement par axe (rendu.mesures.ecartementX/Y/Z) : la cote s'éloigne du produit sur chaque
    // axe perpendiculaire à son trait (le sens dépend du côté où elle se trouve)
    const mil = a.clone().add(b).multiplyScalar(0.5);
    const axeTrait = ['x', 'y', 'z'].reduce((m, k) => (Math.abs(dir[k]) > Math.abs(dir[m]) ? k : m), 'x');
    // famille : longueur (le long du rang, X), largeur (en travers, Z), hauteur (Y) ; forçable par "famille"
    const famille = c.famille ?? { x: 'longueur', y: 'hauteur', z: 'largeur' }[axeTrait];
    const sg = new THREE.Group();
    sg.userData.famille = famille;
    sg.userData.decal = new THREE.Vector3(
      ...['x', 'y', 'z'].map((k) => (k === axeTrait ? 0 : (Math.sign(mil[k] - CENTRE_COTES[k]) || 1))));
    sg.add(trait(a, b, mat, traitsEtat),
      trait(a.clone().addScaledVector(perp, t), a.clone().addScaledVector(perp, -t), mat, traitsEtat),
      trait(b.clone().addScaledVector(perp, t), b.clone().addScaledVector(perp, -t), mat, traitsEtat));
    g.add(sg);
    sousCotes.push(sg);
    sous.push(sg);
    const el = document.createElement('div');
    el.className = 'cote';
    el.textContent = c.texte;
    el.hidden = true;
    calque.append(el);
    labels.push({ el, base: mil.clone(), pos: mil.clone(), decal: sg.userData.decal, famille });
  }
  g.visible = false;
  stage.scene.add(g);
  traits.push(...traitsEtat);
  cotes[etat] = { groupe: g, labels, traits: traitsEtat, sous, mat };
}
// Cote de hauteur sur chaque repère de niveau : du sol à la hauteur, au début du rang.
// Trait, couleur, épaisseur et positions propres à chaque repère (rendu.niveaux.<id>).
for (const n of Object.values(niveaux)) {
  const h = n.hauteur, t = 0.03;
  n.matCote = new THREE.MeshBasicMaterial({ color: '#1d1d1b', depthTest: false, transparent: true, toneMapped: false });
  n.traitsCote = [];
  const bas = new THREE.Vector3(0, 0, 0), haut = new THREE.Vector3(0, h, 0);
  n.groupeCote.add(trait(bas, haut, n.matCote, n.traitsCote),
    trait(bas.clone().setX(-t), bas.clone().setX(t), n.matCote, n.traitsCote),
    trait(haut.clone().setX(-t), haut.clone().setX(t), n.matCote, n.traitsCote));
  const el = document.createElement('div');
  el.className = 'cote cote-repere';
  el.textContent = `${Math.round(h * 100)} cm`;
  el.hidden = true;
  calque.append(el);
  n.cote = { el, pos: new THREE.Vector3() };
}
function appliquerNiveaux() {
  const reglages = rendu.etat.niveaux ?? {};
  for (const [id, n] of Object.entries(niveaux)) {
    const v = { ...DEFAUTS_NIVEAUX[id] };
    for (const [k, x] of Object.entries(reglages[id] ?? {})) if (x !== undefined && x !== '') v[k] = x;
    const L = Math.max(+v.longueur || 0.01, 0.01), h = n.hauteur, xc = (E.xMin + E.xMax) / 2;
    // repère (rectangle + trait + libellé) : centré sur le rang, puis décalé
    n.repere.position.set(xc + v.ligneX, v.ligneY, v.ligneZ);
    n.plan.scale.set(L, h, 1);
    n.plan.position.set(0, h / 2, 0);
    n.plan.material.userData.depthWrite = false;
    teinter(n.plan.material, v.couleurPlan, v.opacitePlan);
    n.plan.visible = n.plan.material.opacity > 0.001;
    const ep = Math.max(+v.epaisseurTrait || 0.001, 0.001);
    n.ligne.scale.set(L, ep, ep);
    n.ligne.position.set(0, h, 0);
    teinter(n.ligne.material, v.couleurTrait);
    n.ligne.visible = n.ligne.material.opacity > 0.001;
    // bord gauche arrondi du libellé et de la vignette en cm : couleur des traits de la cote de hauteur
    n.label.style.setProperty('--trait', couleurAlpha(v.coteCouleur || mesures.couleur).hex);
    n.cote.el.style.setProperty('--trait', couleurAlpha(v.coteCouleur || mesures.couleur).hex);
    n.ancre.set(xc + v.ligneX - L / 2 + 0.05 + (+v.libelleX || 0), h + v.ligneY + (+v.libelleY || 0), v.ligneZ + (+v.libelleZ || 0));
    n.label.style.fontSize = `${+v.libelleTaille || 13}px`;
    {   // libellé « Hauteur … » : couleurs et police propres au repère
      const sp = n.label.firstElementChild;
      sp.style.background = v.libelleFond;
      sp.style.color = v.libelleTexte;
      sp.style.border = `1.5px solid ${v.libelleBordure}`;
      n.label.style.fontFamily = POLICES[v.libellePolice] ?? POLICES.Geist;
    }
    // vignette en cm : couleurs et police propres, sinon celles des mesures (null)
    for (const [cle, prop] of [['coteEtiquetteFond', '--cote-fond'], ['coteEtiquetteTexte', '--cote-texte'], ['coteEtiquetteBordure', '--cote-bordure']]) {
      if (v[cle]) n.cote.el.style.setProperty(prop, v[cle]); else n.cote.el.style.removeProperty(prop);
    }
    if (v.coteEtiquettePolice) n.cote.el.style.setProperty('--cote-police', POLICES[v.coteEtiquettePolice] ?? POLICES.Geist);
    else n.cote.el.style.removeProperty('--cote-police');
    // cote de hauteur : X compté depuis le début du rang ; couleur et épaisseur des mesures si vides
    n.groupeCote.position.set(E.xMin + v.coteX, v.coteY, v.coteZ);
    teinter(n.matCote, v.coteCouleur || mesures.couleur);
    const r = Math.max(+(v.coteEpaisseur ?? mesures.epaisseur) || mesures.epaisseur, 0.0005) / 2;
    for (const t of n.traitsCote) t.scale.set(r, t.userData.longueur, r);
    n.cote.pos.copy(n.groupeCote.position).add(new THREE.Vector3(+v.coteEtiquetteX || 0, h / 2 + (+v.coteEtiquetteY || 0), +v.coteEtiquetteZ || 0));
    if (v.coteEtiquetteTaille) n.cote.el.style.fontSize = `${+v.coteEtiquetteTaille}px`; else n.cote.el.style.removeProperty('font-size');
  }
}
rendu.surNiveaux = appliquerNiveaux;
rendu.surMesures = appliquerMesures;
appliquerMesures(rendu.etat.mesures);
appliquerNiveaux();

// Points d'intérêt (rendu.points) : fond, texte, bordure, police des repères 3D et de leurs étiquettes
function appliquerPoints(v = {}) {
  const st = calque.style;
  for (const [cle, vari] of [['fond', '--pt-fond'], ['texte', '--pt-texte'], ['bordure', '--pt-bordure']]) {
    if (v[cle]) st.setProperty(vari, v[cle]); else st.removeProperty(vari);
  }
  if (v.police) st.setProperty('--pt-police', POLICES[v.police] ?? POLICES.Geist); else st.removeProperty('--pt-police');
  if (+v.taille) st.setProperty('--pt-taille', `${+v.taille}px`); else st.removeProperty('--pt-taille');
}
rendu.surPoints = appliquerPoints;
appliquerPoints(rendu.etat.points);

// ---------------------------------------------------------------------------
// Déploiement : le clip du GLB va de « déployé » (t = 0) à « fermé » (t = durée)
// ---------------------------------------------------------------------------
const A = config.animation ?? {};
const clip = stage.findClip(A.clip) ?? stage.clips[0] ?? new THREE.AnimationClip('vide', 1, []);
if (!stage.clips.length || A.bascule === false) $('.etat-dispositif').hidden = true;
const libelles = { ferme: 'Fermé', ouvert: 'Ouvert', ...(A.libelles ?? {}) };
$('.option[data-v="ferme"]').textContent = libelles.ferme;
$('.option[data-v="ouvert"]').textContent = libelles.ouvert;
const action = stage.mixer.clipAction(clip);
action.setLoop(THREE.LoopOnce, 1);
action.clampWhenFinished = true;
action.play();
action.paused = true;
const fermeT = A.sens === 'fermeture' ? clip.duration : 0;
const ouvertT = clip.duration - fermeT;
const anim = { t: (params.get('etat') || A.etatInitial) === 'ouvert' ? ouvertT : fermeT, cible: null };
anim.cible = anim.t;
function poserTemps(t) { action.time = Math.min(Math.max(t, 0), clip.duration - 1e-4); stage.mixer.update(0); }
poserTemps(anim.t);
/** 0 = fermé, 1 = déployé */
const ouverture = () => 1 - Math.abs(anim.t - ouvertT) / clip.duration;

const bascule = $('#deploiement');
function deployer(oui) {
  const avant = anim.cible;
  anim.cible = oui ? ouvertT : fermeT;
  majBascule();
  emettre();
  if (avant !== anim.cible) {
    try { appliquerEtat(); if (etat.cotes && verrou.source !== 'point') entrerMesures(); } catch { /* démarrage */ }
    window.dispatchEvent(new CustomEvent('visionneuse:deploiement', { detail: !!oui }));
  }
}
function majBascule() {
  const ouvertCible = anim.cible === ouvertT;
  bascule.setAttribute('aria-checked', String(ouvertCible));
  bascule.dataset.enCours = anim.t !== anim.cible ? '1' : '0';
}
bascule.addEventListener('click', () => deployer(anim.cible !== ouvertT));
majBascule();

// ---------------------------------------------------------------------------
// Points clés
// ---------------------------------------------------------------------------
const etat = { point: null, cotes: false };
const surbrillanceMats = new Map();
const pastilles = new Map();
const listePoints = $('#liste-points');
if (!config.cotes || !Object.keys(config.cotes).length) $('#cotes').hidden = true;

// (re)construit pastilles et liste à partir de config.points ; l'éditeur l'appelle après chaque modification
function construirePoints() {
  for (const { el } of pastilles.values()) el.remove();
  pastilles.clear();
  listePoints.innerHTML = '';
  $('.parcours').hidden = !config.points?.length;
  (config.points ?? []).forEach((p, i) => {
    p.numero = i + 1;   // numérotation dans l'ordre de la liste
    p.ancre ??= { point: [0, 1, 0] };
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `<span class="num"></span><span></span>`;
    btn.children[0].textContent = p.numero;
    btn.children[1].textContent = p.court || p.titre || `Point ${p.numero}`;
    btn.title = p.etat === 'ouvert' ? `${p.titre} (${libelles.ouvert.toLowerCase()})` : (p.titre ?? '');
    btn.addEventListener('click', () => activerPoint(etat.point === p.id ? null : p.id));
    li.append(btn);
    listePoints.append(li);

    const el = document.createElement('button');
    el.className = 'pastille';
    el.textContent = p.numero;
    const etiq = document.createElement('span');
    etiq.className = 'etiquette';
    etiq.textContent = p.titre ?? '';
    el.append(etiq);
    el.title = p.titre ?? '';
    el.addEventListener('click', () => activerPoint(etat.point === p.id ? null : p.id));
    calque.append(el);
    const noeud = p.ancre.noeud ? parNom.get(p.ancre.noeud) : null;
    pastilles.set(p.id, { p, el, btn, noeud, decalage: new THREE.Vector3(...(p.ancre.decalage ?? [0, 0, 0])), point: new THREE.Vector3(...(p.ancre.point ?? [0, 0, 0])) });
  });
  if (etat.point && !config.points.some((x) => x.id === etat.point)) etat.point = null;
  try { appliquerEtat(); } catch { /* premier appel : l'état n'est pas encore prêt */ }
}
construirePoints();

function surbrillance(role, oui) {
  const couleur = new THREE.Color(config.surbrillance?.[role] ?? '#2fae66');
  for (const m of maillages(role)) {
    if (oui) {
      if (m.userData.__matOrigine) continue;
      m.userData.__matOrigine = m.material;
      const clone = (mat) => {
        const c = mat.clone();
        c.color = couleur.clone();
        if (c.emissive) { c.emissive = couleur.clone(); c.emissiveIntensity = 0.55; c.emissiveMap = null; }
        c.map = null;
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(clone) : clone(m.material);
      surbrillanceMats.set(m, m.material);
    } else if (m.userData.__matOrigine) {
      for (const c of [].concat(m.material)) c.dispose();
      m.material = m.userData.__matOrigine;
      delete m.userData.__matOrigine;
      surbrillanceMats.delete(m);
    }
  }
}

function appliquerEtat() {
  const p = config.points.find((x) => x.id === etat.point);
  const effets = new Set(p?.effets ?? []);

  // vigne : transparente par défaut (comme les slides), opaque pour le rognage
  // opacité de la vigne : rendu.vigne.opacite hors mesures (1 par défaut), rendu.mesures.opaciteVigne
  // quand les cotes sont affichées ; le point « vigneOpaque » force 1 hors mesures
  const opaciteVigne = etat.cotes ? mesuresPour(toileDeployee() ? 'ouvert' : 'ferme').opaciteVigne
    : (effets.has('vigneOpaque') ? 1 : (rendu.etat.vigne?.opacite ?? 1));
  const opaque = opaciteVigne >= 0.999;
  for (const m of vigneMats) {
    const i = etatInitialMat.get(m);
    if (!i) continue;
    m.color.copy(i.color);
    if (opaque) {
      m.opacity = i.opacity; m.transparent = i.transparent; m.depthWrite = i.depthWrite; m.alphaTest = i.alphaTest;
    } else {
      m.opacity = opaciteVigne;
      m.transparent = true; m.depthWrite = false; m.alphaTest = i.alphaTest > 0 ? Math.min(0.1, opaciteVigne * 0.5) : 0;
    }
    m.needsUpdate = true;
  }
  for (const m of vigne) m.castShadow = true;   // la vigne porte ses ombres, opaque ou translucide

  // niveaux
  for (const [id, n] of Object.entries(niveaux)) {
    const on = n.bascule || effets.has(`niveau:${id}`);
    n.groupe.visible = on;
    n.label.hidden = !on;
    document.querySelector(`.niveau[data-niveau="${id}"]`)?.setAttribute('aria-pressed', String(on));
  }

  // surbrillances
  for (const role of Object.keys(roles)) surbrillance(role, effets.has(`surbrillance:${role}`));

  // sol en coupe
  const enCoupe = effets.has('solCoupe');
  coupe.visible = enCoupe;
  for (const o of sousSol) o.visible = enCoupe;
  for (const m of solMats) {
    const i = etatInitialMat.get(m);
    m.transparent = enCoupe || i.transparent; m.opacity = enCoupe ? 0.3 : i.opacity; m.depthWrite = !enCoupe; m.needsUpdate = true;
  }

  // interface
  for (const { p: q, el, btn } of pastilles.values()) {
    el.classList.toggle('active', q.id === etat.point);
    btn.setAttribute('aria-pressed', String(q.id === etat.point));
  }
  const fiche = $('#fiche');
  fiche.hidden = !p;
  if (p) {
    const idx = config.points.indexOf(p);
    $('#fiche-num').textContent = `${idx + 1} / ${config.points.length}`;
    $('#fiche-titre').textContent = p.titre;
    $('#fiche-sous-titre').textContent = p.sousTitre ?? '';
    $('#fiche-texte').textContent = p.texte;
  }
  $('#cotes').setAttribute('aria-pressed', String(etat.cotes));
  emettre();
}

function activerPoint(id) {
  etat.point = id;
  const p = config.points.find((x) => x.id === id);
  if (p?.etat === 'ouvert' && anim.cible !== ouvertT) deployer(true);
  appliquerEtat();
  if (p?.vue) allerVue(p.vue, false, !!p.vueBloquee, 'point');
  else if (verrou.source === 'point') { bloquerCamera(false); if (etat.cotes) entrerMesures(); }
  window.dispatchEvent(new CustomEvent('visionneuse:point', { detail: id }));
}

// ---------------------------------------------------------------------------
// Vues et transitions de caméra
// ---------------------------------------------------------------------------
const vol = { de: null, vers: null, t: 1, duree: 0.9 };
// Un module de projet peut recaler les vues (taille variable du produit) sans modifier config.vues
let transformerVue = null, inverserVue = null;
function vueCible(id) {
  // une vue est un nom de config.vues, ou une vue propre au point : { position, cible }
  const v = typeof id === 'object' && id ? id : config.vues[id];
  if (!v) return null;
  let r;
  if (v.cibleNoeud && parNom.get(v.cibleNoeud)) {
    const c = parNom.get(v.cibleNoeud).getWorldPosition(new THREE.Vector3());
    r = { position: c.clone().add(new THREE.Vector3(...v.decalage)), cible: c };
  } else r = { position: new THREE.Vector3(...v.position), cible: new THREE.Vector3(...v.cible) };
  return transformerVue && !v.brute ? transformerVue(r, id) : r;
}
// Verrou de caméra : ni rotation, ni déplacement, ni zoom (vue « bloquée » d'un point ou du mode Mesure)
const verrou = { actif: false, source: null };
function bloquerCamera(oui, source = null) {
  verrou.actif = !!oui;
  verrou.source = oui ? source : null;
  controls.enableRotate = controls.enablePan = controls.enableZoom = !oui;
  document.body.classList.toggle('camera-bloquee', !!oui);
}
// bloquee : true / false ; non précisé = réglage "bloquee" de la vue nommée, sinon libre
// duree (s) : durée du vol ; doux : courbe plus lente au départ et à l'arrivée (vues des mesures)
function allerVue(id, immediat = false, bloquee, source = 'vue', duree = 0.9, doux = false) {
  const v = vueCible(id);
  if (!v) return;
  const fige = bloquee ?? (typeof id === 'string' && config.vues?.[id]?.bloquee === true);
  bloquerCamera(fige, source);
  // écran en portrait : on recule pour garder le même cadrage horizontal
  const k = id?.brute ? 1 : camera.aspect < 1.2 ? Math.min(2.3, 1.2 / camera.aspect) : 1;   // brute : vue déjà cadrée
  v.position.sub(v.cible).multiplyScalar(k).add(v.cible);
  if (immediat) {
    camera.position.copy(v.position); controls.target.copy(v.cible); controls.update(); vol.t = 1; return;
  }
  vol.de = { position: camera.position.clone(), cible: controls.target.clone() };
  vol.vers = v;
  vol.duree = Math.max(0.1, +duree || 0.9);
  vol.doux = doux;
  vol.t = 0;
}
const barreVues = $('#vues');
for (const id of config.barreVues ?? Object.keys(config.vues)) {
  const b = document.createElement('button');
  b.textContent = config.vues[id].libelle;
  b.addEventListener('click', () => { allerVue(id); fermerVues(); });
  barreVues.append(b);
}
// Ambiances : menu visible dès qu'il y en a au moins deux (client compris)
const boiteAmbiances = $('#ambiances'), btnAmbiances = $('#btn-ambiances');
function fermerAmbiances() { boiteAmbiances.hidden = true; btnAmbiances.setAttribute('aria-expanded', 'false'); }
async function choisirAmbiance(id) {
  const v = config.variantes?.find((x) => x.id === id);
  if (!v) return;
  const commun = partCommune(rendu.etat);   // mesures, repères, points, vigne : inchangés d'une ambiance à l'autre
  rendu.etat = structuredClone(RENDU_DEFAUT);
  await rendu.appliquer({ ...commun, ...partAmbiance(v.rendu) });
  config.varianteCourante = id;
  majAmbiances();
  window.dispatchEvent(new CustomEvent('visionneuse:rendu', { detail: { ambiance: id } }));
}
function majAmbiances() {
  const liste = config.variantes ?? [];
  $('#ambiances-conteneur').hidden = liste.length < 2;
  boiteAmbiances.replaceChildren(...liste.map((v) => {
    const b = document.createElement('button');
    b.textContent = v.nom;
    if (v.id === config.varianteCourante) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => { choisirAmbiance(v.id); fermerAmbiances(); });
    return b;
  }));
}
btnAmbiances.addEventListener('click', (e) => {
  e.stopPropagation();
  const ouvrir = boiteAmbiances.hidden;
  boiteAmbiances.hidden = !ouvrir;
  btnAmbiances.setAttribute('aria-expanded', String(ouvrir));
});
document.addEventListener('click', (e) => { if (!boiteAmbiances.hidden && !boiteAmbiances.contains(e.target)) fermerAmbiances(); });
majAmbiances();

const btnVues = $('#btn-vues');
function fermerVues() { barreVues.hidden = true; btnVues.setAttribute('aria-expanded', 'false'); }
btnVues.addEventListener('click', (e) => {
  e.stopPropagation();
  const ouvrir = barreVues.hidden;
  barreVues.hidden = !ouvrir;
  btnVues.setAttribute('aria-expanded', String(ouvrir));
});
document.addEventListener('click', (e) => { if (!barreVues.hidden && !barreVues.contains(e.target)) fermerVues(); });

// fiche : précédent, suivant, fermer
const indexPoint = () => config.points.findIndex((x) => x.id === etat.point);
const allerPoint = (d) => {
  const n = config.points.length, i = indexPoint();
  activerPoint(config.points[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + n) % n].id);
};
$('#prec').addEventListener('click', () => allerPoint(-1));
$('#suiv').addEventListener('click', () => allerPoint(1));
$('#fermer-fiche').addEventListener('click', () => activerPoint(null));
window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) return;
  if (e.key === 'ArrowRight') allerPoint(1);
  else if (e.key === 'ArrowLeft') allerPoint(-1);
  else if (e.key === 'Escape') { activerPoint(null); fermerVues(); }
});

controls.addEventListener('start', () => { vol.t = 1; $('#aide-geste')?.classList.add('cachee'); });

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------
for (const b of document.querySelectorAll('.niveau')) {
  b.addEventListener('click', () => {
    const n = niveaux[b.dataset.niveau];
    const p = config.points.find((x) => x.id === etat.point);
    const parPoint = p?.effets.includes(`niveau:${b.dataset.niveau}`);
    if (parPoint && !n.bascule) { activerPoint(null); n.bascule = false; }
    else n.bascule = !n.bascule;
    appliquerEtat();
  });
}
// Mode Mesure : vue dédiée (config.vueMesures.vue, sinon la vue actuelle), caméra bloquée par défaut
// vue avant le clic sur Mesure : la caméra y revient quand on quitte le mode
let vueAvantMesures = null;
const dureeMesures = () => +config.vueMesures?.duree || 2;
function entrerMesures() {
  // vue propre à la toile déployée : config.vueMesures.deploye { vue }, sinon celle de la toile repliée
  const base = config.vueMesures ?? {};
  const vm = toileDeployee() && base.deploye ? { ...base, ...base.deploye } : base;
  const fige = vm.bloquee !== false;
  if (vm.vue) allerVue(vm.vue, false, fige, 'mesures', dureeMesures(), true);
  else bloquerCamera(fige, 'mesures');
}
$('#cotes').addEventListener('click', () => {
  etat.cotes = !etat.cotes;
  appliquerEtat();
  if (etat.cotes) {
    // en plein vol, la vue « d'avant » est la destination du vol en cours
    const p = vol.t < 1 ? vol.vers : { position: camera.position, cible: controls.target };
    vueAvantMesures = { position: p.position.toArray(), cible: p.cible.toArray(), brute: true };
    entrerMesures();
  } else {
    if (verrou.source === 'mesures') bloquerCamera(false);
    if (vueAvantMesures) allerVue(vueAvantMesures, false, false, 'vue', dureeMesures(), true);
    vueAvantMesures = null;
  }
});
$('#reinit').addEventListener('click', () => {
  vueAvantMesures = null;
  for (const n of Object.values(niveaux)) n.bascule = false;
  etat.cotes = false;
  activerPoint(null);
  deployer(false);
  allerVue(config.vueInitiale);
});
$('#plein-ecran').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});

// ---------------------------------------------------------------------------
// API iframe
// ---------------------------------------------------------------------------
function emettre(type = 'etat') {
  if (window.parent === window) return;
  window.parent.postMessage({
    source: 'visionneuse', type, deploye: anim.cible === ouvertT, point: etat.point,
    niveaux: Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, n.groupe.visible])), cotes: etat.cotes,
  }, '*');
}
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || window.parent === window) return; // seule la page hôte pilote
  const m = e.data;
  if (!m || typeof m !== 'object') return;
  if (m.type === 'deployer') deployer(!!m.valeur);
  else if (m.type === 'point') activerPoint(m.id ?? null);
  else if (m.type === 'niveau' && niveaux[m.id]) { niveaux[m.id].bascule = !!m.valeur; appliquerEtat(); }
  else if (m.type === 'cotes') { etat.cotes = !!m.valeur; appliquerEtat(); }
});

// ---------------------------------------------------------------------------
// Boucle
// ---------------------------------------------------------------------------
const v3 = new THREE.Vector3();
function projeter(pos, el, decX = 0) {
  v3.copy(pos).project(camera);
  const visible = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
  if (!visible) { el.style.display = 'none'; return false; }
  el.style.display = '';
  const w = canvas.clientWidth, h = canvas.clientHeight;
  el.style.left = `${(v3.x * 0.5 + 0.5) * w + decX}px`;
  el.style.top = `${(-v3.y * 0.5 + 0.5) * h}px`;
  return true;
}

function redimensionner() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(redimensionner).observe(canvas);
redimensionner();

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
// Modules de projet (config.module) : fonctions appelées à chaque image, avant le rendu
const surImage = [];
const horloge = new THREE.Timer();
renderer.setAnimationLoop(() => {
  horloge.update();
  const dt = Math.min(horloge.getDelta(), 0.1);

  if (anim.t !== anim.cible) {
    const pas = dt * (A.vitesse ?? 1);
    anim.t = anim.t < anim.cible ? Math.min(anim.t + pas, anim.cible) : Math.max(anim.t - pas, anim.cible);
    poserTemps(anim.t);
    if (anim.t === anim.cible) majBascule();
  }

  if (vol.t < 1) {
    vol.t = Math.min(1, vol.t + dt / vol.duree);
    const k = vol.doux ? (1 - Math.cos(Math.PI * vol.t)) / 2 : ease(vol.t);   // sinus : départ et arrivée tout en douceur
    // trajectoire en arc autour de la cible : direction interpolée sur la sphère, distance interpolée
    // linéairement (une interpolation droite des positions rapproche la caméra à mi-parcours : zoom puis dézoom)
    controls.target.lerpVectors(vol.de.cible, vol.vers.cible, k);
    const a = vol.de.position.clone().sub(vol.de.cible), b = vol.vers.position.clone().sub(vol.vers.cible);
    const la = a.length(), lb = b.length();
    if (la > 1e-6 && lb > 1e-6 && a.dot(b) / (la * lb) > -0.999) {
      const q = new THREE.Quaternion().setFromUnitVectors(a.clone().divideScalar(la), b.clone().divideScalar(lb));
      const dir = a.divideScalar(la).applyQuaternion(new THREE.Quaternion().slerp(q, k));
      camera.position.copy(controls.target).addScaledVector(dir, la + (lb - la) * k);
    } else camera.position.lerpVectors(vol.de.position, vol.vers.position, k);
  }
  controls.update();
  stage.update(dt);
  for (const f of surImage) f(dt);
  rendu.rendre(stage.scene, camera);

  // calque HTML
  const ouv = ouverture();
  for (const { p, el, btn, noeud, decalage, point } of pastilles.values()) {
    const pos = noeud ? noeud.getWorldPosition(new THREE.Vector3()).add(decalage) : point;
    const dispo = p.etat !== 'ouvert' || ouv > 0.97;
    el.classList.toggle('masquee', !dispo);
    btn.classList.toggle('indisponible', !dispo);
    projeter(pos, el);
  }
  for (const n of Object.values(niveaux)) {
    if (!n.label.hidden) projeter(n.ancre, n.label);
    if (n.cote) { n.cote.el.hidden = n.label.hidden; if (!n.label.hidden) projeter(n.cote.pos, n.cote.el); }
  }
  for (const [k, c] of Object.entries(cotes)) {
    const on = etat.cotes && (k === 'ferme' ? ouv < 0.03 : ouv > 0.97);
    c.groupe.visible = on;
    for (const l of c.labels) { l.el.hidden = !on; if (on) projeter(l.pos, l.el); }
  }
});

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------
// Module propre au projet (config.module, relatif au JSON, même site) : reçoit l'API de la visionneuse.
// Il peut modifier la scène, config.vues et les pastilles avant le premier cadrage.
if (config.module) {
  const urlModule = new URL(config.module, configUrl);
  if (config.version) urlModule.searchParams.set('v', config.version);   // même version pour le module et ses imports
  if (urlModule.origin !== location.origin) arreter('Le module du projet doit être hébergé sur le même site que la visionneuse.');
  try {
    const mod = await import(urlModule.href);
    await mod.demarrer?.({
      THREE, stage, scene: stage.scene, renderer, rendu, camera, controls, canvas, calque, config, parNom, maillages,
      pastilles, etat, appliquerEtat, activerPoint, allerVue, bloquerCamera, verrou, projeter, relatif,
      surImage: (f) => surImage.push(f),
      transformerVue: (f, inverse) => { transformerVue = f; inverserVue = inverse ?? null; },
      volEnCours: () => vol.t < 1,
    });
  } catch (err) {
    console.error('[visionneuse] module du projet', err);
    arreter(`Module du projet illisible (${config.module}) : ${err.message}`);
  }
}
appliquerEtat();
allerVue(config.vueInitiale, true);
if (params.get('point')) activerPoint(params.get('point'));
$('#chargement').classList.add('fini');
window.visionneuse = { vueBrute: (v) => (inverserVue ? inverserVue(v) : v), majAmbiances, choisirAmbiance, configUrl: configUrl.href, poserTemps, majBascule, stage, camera, controls, config, parNom, deployer, activerPoint, allerVue, anim, etat, niveaux, defautsNiveaux: DEFAUTS_NIVEAUX, construirePoints, pastilles, bloquerCamera, verrou, entrerMesures, toileDeployee, mesuresPour };
window.visionneuse.rendu = rendu;

// Panneau de réglage du rendu (équipe 3D) : #reglages dans l'adresse, jamais dans le paquet client
const reglagesDemandes = () => location.hash.includes('reglages') || params.get('reglages') === '1';
let reglagesOuverts = false;
// Sur claude.ai : réservé au propriétaire et aux éditeurs (un lien en lecture seule n'y a jamais accès).
// Site autonome (paquet client) : bloqué par "reglagesAutorises": false dans la config.
async function peutRegler() {
  if (config.reglagesAutorises === false) return false;
  if (!window.claude?.use) return true;
  const u = await Promise.race([window.claude.use('user'), new Promise((r) => setTimeout(() => r(null), 15000))]);
  if (!u) return false;
  return !!((await u.isOwner()) || (await u.canEdit()));
}
async function ouvrirSiDemande() {
  if (reglagesOuverts || !reglagesDemandes()) return;
  reglagesOuverts = true;
  if (!(await peutRegler())) { reglagesOuverts = false; return; }
  const { ouvrirReglages } = await import(`./reglages.js${config.version ? `?v=${encodeURIComponent(config.version)}` : ''}`);   // version : pas d'éditeur périmé en cache
  ouvrirReglages({ rendu, camera, controls, canvas, stage, config });
}
window.addEventListener('hashchange', ouvrirSiDemande);
await ouvrirSiDemande();
window.visionneusePrete = true;
emettre('pret');
