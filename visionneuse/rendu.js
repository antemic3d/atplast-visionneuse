// rendu.js — colorimétrie, environnement HDRI et lumières de la visionneuse Bienesis.
// Les valeurs viennent de canopee.config.json > « rendu » ; le panneau de réglages
// (reglages.js) les modifie en direct et les exporte au même format.

import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// Poly Haven (CC0). Les 1K sont plus nettes ; les autres (512 px) servent surtout à l'éclairage.
export const HDRI_FICHIERS = {
  spruit: { libelle: 'Prairie au lever du soleil (1K)', fichier: 'spruit_sunrise_1k.hdr.js', format: 'hdr' },
  quarry: { libelle: 'Carrière à ciel ouvert (1K)', fichier: 'quarry_01_1k.hdr.js', format: 'hdr' },
  forest: { libelle: 'Forêt', fichier: 'forest.exr.js', format: 'exr' },
  park: { libelle: 'Parc', fichier: 'park.exr.js', format: 'exr' },
  sky: { libelle: 'Ciel dégagé', fichier: 'sky.exr.js', format: 'exr' },
  sunrise: { libelle: 'Lever du soleil', fichier: 'sunrise.exr.js', format: 'exr' },
  dawn: { libelle: 'Aube', fichier: 'dawn.exr.js', format: 'exr' },
  sunset: { libelle: 'Coucher du soleil', fichier: 'sunset.exr.js', format: 'exr' },
};
export const HDRIS = { studio: 'Studio intégré', ...Object.fromEntries(Object.entries(HDRI_FICHIERS).map(([k, v]) => [k, v.libelle])) };

export const TONE_MAPPINGS = { AgX: THREE.AgXToneMapping, ACESFilmic: THREE.ACESFilmicToneMapping, Neutral: THREE.NeutralToneMapping };

// Ce qu'une ambiance change : colorimétrie, environnement et lumières. Le reste (mesures, repères,
// points d'intérêt, vigne) est commun à toutes les ambiances.
export const CLES_AMBIANCE = ['toneMapping', 'exposition', 'saturation', 'contraste', 'luminosite', 'nettete', 'grain', 'hdri', 'couleurFond', 'lumieres'];
export const partAmbiance = (r) => Object.fromEntries(CLES_AMBIANCE.filter((k) => r?.[k] !== undefined).map((k) => [k, structuredClone(r[k])]));
export const partCommune = (r) => Object.fromEntries(Object.entries(r ?? {}).filter(([k]) => !CLES_AMBIANCE.includes(k)).map(([k, v]) => [k, structuredClone(v)]));
// Couleurs des mesures communes aux deux états de la toile (seules les positions et vues diffèrent)
export const CLES_MESURES_COMMUNES = ['couleur', 'etiquetteFond', 'etiquetteTexte', 'etiquetteBordure'];
export const RENDU_DEFAUT = {
  toneMapping: 'AgX',
  exposition: 1,
  saturation: 1,
  contraste: 1,
  luminosite: 1,
  nettete: 0,
  grain: 0,
  vigne: { opacite: 1 },
  points: { fond: '#ffffff', texte: '#000000', bordure: null, police: 'Geist', taille: 13 },
  mesures: {
    epaisseur: 0.006, ecartementX: 0, ecartementY: 0, ecartementZ: 0, opaciteVigne: 0.12, couleur: '#1d1d1b',
    etiquetteFond: '#1d1d1b', etiquetteTexte: '#ffffff', etiquetteBordure: '#1d1d1b', etiquettePolice: 'Geist',
    // décalage propre à chaque famille de cotes, en m (longueur = le long du rang, largeur = en travers)
    longueurX: 0, longueurY: 0, longueurZ: 0, largeurX: 0, largeurY: 0, largeurZ: 0, hauteurX: 0, hauteurY: 0, hauteurZ: 0,
    // position des vignettes de texte par famille (m) et taille du texte (px)
    longueurEtiquetteX: 0, longueurEtiquetteY: 0, longueurEtiquetteZ: 0, largeurEtiquetteX: 0, largeurEtiquetteY: 0, largeurEtiquetteZ: 0,
    hauteurEtiquetteX: 0, hauteurEtiquetteY: 0, hauteurEtiquetteZ: 0, etiquetteTaille: 12.5,
  },
  // mesures de la toile déployée : seulement les valeurs qui diffèrent de la toile repliée
  mesuresDeploye: {},
  // repères de hauteur : réglages par niveau (niveaux.<id>.*), valeurs par défaut tirées de la config
  niveaux: {},
  hdri: { nom: 'studio', intensite: 1, rotation: 0, fond: 'ciel', flou: 0.6 },
  // fond « couleur » : teinte unie derrière le modèle (hdri.fond = 'couleur')
  couleurFond: '#f4f2ec',
  lumieres: [
    { id: 'soleil', nom: 'Soleil', type: 'soleil', couleur: '#ffffff', intensite: 1.6, position: [-3, 6, 4], ombre: true },
  ],
};

const CIBLE = new THREE.Vector3(0, 0.6, 0);

// fusion récursive : { niveaux: { rognage: { ligneX } } } ne remplace que la clé visée
const estObjet = (v) => v && typeof v === 'object' && !Array.isArray(v);
function fusion(base, sur) {
  const r = structuredClone(base ?? {});
  for (const [k, v] of Object.entries(sur ?? {})) r[k] = estObjet(v) && estObjet(r[k]) ? fusion(r[k], v) : structuredClone(v);
  return r;
}

export class Rendu {
  constructor(stage, renderer, canvas) {
    this.stage = stage;
    this.renderer = renderer;
    this.canvas = canvas;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.cache = new Map();   // nom -> { equirect, env }
    this.lumieres = new Map(); // id -> { spec, light }
    this.groupe = new THREE.Group();
    this.groupe.name = '__lumieres';
    stage.scene.add(this.groupe);
    this.etat = structuredClone(RENDU_DEFAUT);
    this.hdriCourante = null;
  }

  async chargerHdri(nom) {
    if (nom === 'studio') return null;
    if (this.cache.has(nom)) return this.cache.get(nom);
    const f = HDRI_FICHIERS[nom];
    if (!f) return null;
    const mod = await import(`./hdri/${f.fichier}`);
    const b64 = mod.default.slice(mod.default.indexOf(',') + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const loader = (f.format === 'hdr' ? new HDRLoader() : new EXRLoader()).setDataType(THREE.HalfFloatType);
    const d = loader.parse(bytes.buffer);
    const t = new THREE.DataTexture(d.data, d.width, d.height, d.format ?? THREE.RGBAFormat, d.type);
    t.colorSpace = d.colorSpace ?? THREE.LinearSRGBColorSpace;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.flipY = !!d.flipY;
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.needsUpdate = true;
    const env = this.pmrem.fromEquirectangular(t).texture;
    const e = { equirect: t, env };
    this.cache.set(nom, e);
    return e;
  }

  /** Applique un rendu complet ou partiel. */
  async appliquer(partiel = {}) {
    const r = this.etat = fusion(this.etat, partiel);
    // anciennes configurations : une couleur réglée pour la toile déployée devient la couleur commune
    for (const k of CLES_MESURES_COMMUNES) {
      if (r.mesuresDeploye?.[k] == null) continue;
      r.mesures = { ...r.mesures, [k]: r.mesuresDeploye[k] };
      delete r.mesuresDeploye[k];
    }
    const R = this.renderer, scene = this.stage.scene;

    R.toneMapping = TONE_MAPPINGS[r.toneMapping] ?? THREE.AgXToneMapping;
    R.toneMappingExposure = r.exposition;
    this.canvas.style.filter = (r.saturation === 1 && r.contraste === 1 && r.luminosite === 1) ? ''
      : `saturate(${r.saturation}) contrast(${r.contraste}) brightness(${r.luminosite})`;

    // environnement
    const h = r.hdri;
    if (this.hdriCourante !== h.nom) {
      const e = await this.chargerHdri(h.nom);
      scene.environment = e ? e.env : this.stage.studioEnvironment();
      this.hdriCourante = h.nom;
    }
    const rot = THREE.MathUtils.degToRad(h.rotation);
    scene.environmentIntensity = h.intensite;
    scene.environmentRotation.set(0, rot, 0);
    const e = this.cache.get(h.nom);
    if (h.fond === 'hdri' && e) {
      scene.background = e.equirect;
      scene.backgroundBlurriness = h.flou;
      scene.backgroundIntensity = h.intensite;
      scene.backgroundRotation.set(0, rot, 0);
    } else {
      scene.background = null;
      R.setClearColor(0x000000, 0);
    }
    // fond de la page derrière le canevas transparent : dégradé du thème (« ciel ») ou couleur unie
    const fondPage = this.canvas?.closest?.('.scene');
    if (fondPage) {
      if (h.fond === 'couleur') fondPage.style.background = r.couleurFond || '#f4f2ec';
      else fondPage.style.removeProperty('background');
    }

    // lumières : recréées si la liste change, mises à jour sinon
    const ids = new Set(r.lumieres.map((l) => l.id));
    for (const [id, o] of this.lumieres) if (!ids.has(id)) { o.light.removeFromParent(); o.light.dispose?.(); this.lumieres.delete(id); }
    for (const spec of r.lumieres) {
      let o = this.lumieres.get(spec.id);
      if (!o || o.spec.type !== spec.type) {
        if (o) { o.light.removeFromParent(); o.light.dispose?.(); }
        o = { spec, light: this.creer(spec.type) };
        this.groupe.add(o.light);
        if (o.light.target) this.groupe.add(o.light.target);
        this.lumieres.set(spec.id, o);
      }
      o.spec = spec;
      const L = o.light;
      L.color.set(String(spec.couleur).slice(0, 7));   // une lumière n'a pas de transparence
      L.intensity = spec.intensite;
      L.position.set(...spec.position);
      L.castShadow = !!spec.ombre;
      if (L.target) L.target.position.copy(CIBLE);
      if (L.isSpotLight) { L.angle = THREE.MathUtils.degToRad(spec.angle ?? 35); L.penumbra = 0.5; }
      if (L.isPointLight || L.isSpotLight) L.distance = 0;
    }
    this.surMesures?.(r.mesures ?? {});
    this.surNiveaux?.(r.niveaux ?? {});
    this.surPoints?.(r.points ?? {});
    this.stage.contactDirty = true;
    return r;
  }

  creer(type) {
    let L;
    if (type === 'ponctuelle') {
      L = new THREE.PointLight(0xffffff, 10);
      L.shadow.mapSize.set(1024, 1024);
    } else if (type === 'spot') {
      L = new THREE.SpotLight(0xffffff, 20);
      L.shadow.mapSize.set(1024, 1024);
    } else {
      L = new THREE.DirectionalLight(0xffffff, 1.5);
      L.shadow.mapSize.set(2048, 2048);
      Object.assign(L.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 0.5, far: 20 });
      L.shadow.bias = -0.0004;
      L.shadow.normalBias = 0.02;
    }
    return L;
  }

  // ---- Post-traitement : netteté et grain (comme les filtres de Sketchfab) ----------
  // Une passe plein écran, seulement si l'un des deux réglages est actif ; sinon rendu direct.
  initPost() {
    if (this.post) return this.post;
    const mat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, res: { value: new THREE.Vector2(1, 1) }, nettete: { value: 0 }, grain: { value: 0 }, temps: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tex; uniform vec2 res; uniform float nettete, grain, temps; varying vec2 vUv;
        vec3 tm(vec3 x) {
          #ifdef TONE_MAPPING
            return toneMapping(x);
          #else
            return x;
          #endif
        }
        float bruit(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec2 px = 1.0 / res;
          vec4 c = texture2D(tex, vUv);
          vec3 col = tm(c.rgb);
          if (nettete > 0.0) {
            vec3 v = tm(texture2D(tex, vUv + vec2(px.x, 0.0)).rgb) + tm(texture2D(tex, vUv - vec2(px.x, 0.0)).rgb)
                   + tm(texture2D(tex, vUv + vec2(0.0, px.y)).rgb) + tm(texture2D(tex, vUv - vec2(0.0, px.y)).rgb);
            col = clamp(col + nettete * (4.0 * col - v), 0.0, 1.0);
          }
          gl_FragColor = vec4(col, c.a);
          #include <colorspace_fragment>
          if (grain > 0.0) {
            float g = bruit(floor(vUv * res) + fract(temps) * 97.0) - 0.5;
            gl_FragColor.rgb += g * grain * gl_FragColor.a;
          }
        }`,
      depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.post = { mat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), rt, taille: new THREE.Vector2() };
    return this.post;
  }

  /** Rendu de l'image : direct, ou via la passe netteté / grain. */
  rendre(scene, camera) {
    const R = this.renderer, n = this.etat.nettete ?? 0, g = this.etat.grain ?? 0;
    if (n <= 0 && g <= 0) { R.render(scene, camera); return; }
    const p = this.initPost();
    R.getDrawingBufferSize(p.taille);
    if (p.rt.width !== p.taille.x || p.rt.height !== p.taille.y) p.rt.setSize(p.taille.x, p.taille.y);
    R.setRenderTarget(p.rt);
    R.clear();
    R.render(scene, camera);
    R.setRenderTarget(null);
    const u = p.mat.uniforms;
    u.tex.value = p.rt.texture; u.res.value.copy(p.taille); u.nettete.value = n; u.grain.value = g;
    u.temps.value = (u.temps.value + 0.618) % 1000;
    R.render(p.scene, p.cam);
  }

  /** Valeurs exportables (format de canopee.config.json > rendu). */
  exporter() {
    const r = structuredClone(this.etat);
    const arr = (v) => v.map((x) => Math.round(x * 1000) / 1000);
    for (const l of r.lumieres) l.position = arr(l.position);
    return r;
  }
}
