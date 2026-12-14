// reglages.js — panneau de réglage du rendu, réservé à l'équipe 3D.
// Ouvert seulement avec « #reglages » dans l'adresse (ou ?reglages=1 en local),
// et jamais si canopee.config.json contient "reglagesAutorises": false (paquet client).
// Les réglages en cours sont gardés dans ce navigateur ; « Copier les réglages »
// donne le bloc JSON à intégrer dans canopee.config.json > « rendu ».

import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { HDRIS, TONE_MAPPINGS, RENDU_DEFAUT } from './rendu.js';

const CLE = 'bienesis-canopee-rendu';

const CSS = `
.reglages{--rg:var(--accent,var(--vert,#156d42));--rg-texte:var(--accent-texte,#fff);color:#000;position:absolute;top:76px;left:18px;width:300px;max-height:calc(100% - 110px);overflow:auto;z-index:6;
  background:rgba(255,255,255,.96);border-radius:10px;box-shadow:0 6px 24px rgba(15,81,49,.16);padding:14px 14px 12px;font-size:13px}
.reglages [hidden]{display:none!important}
.reglages .histo{margin:2px 0 4px}
.reglages button:disabled{opacity:.4;cursor:default}
.scene:has(.reglages:not(.ferme)) .fiche{left:336px}
.reglages h2{margin:0 0 2px;font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#000}
.reglages .aide{margin:0 0 8px;color:#000;font-size:12px}
.reglages fieldset{border:0;border-top:1px solid #e3e8e0;margin:8px 0 0;padding:8px 0 0}
.reglages legend{font-weight:700;color:#000;padding:0;margin-bottom:4px}
.reglages label{display:grid;grid-template-columns:92px 1fr 62px;gap:6px;align-items:center;margin:5px 0}
.reglages label.ligne{grid-template-columns:92px 1fr}
.reglages input[type=range]{width:100%;accent-color:var(--rg)}
.reglages input.saisie{width:100%;font:inherit;font-size:12.5px;padding:3px 4px;border:1px solid #cfd8cc;border-radius:6px;text-align:right;font-variant-numeric:tabular-nums;color:#000;background:#fff}
.reglages input.saisie:focus{border-color:var(--rg);outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--rg) 25%,transparent)}
.reglages{color-scheme:light}
.reglages select,.reglages option{color:#000;background-color:#fff}
.reglages select,.reglages input[type=text],.reglages input[type=number]{color:#000;font:inherit;padding:4px 6px;border:1px solid #cfd8cc;border-radius:6px;background:#fff;width:100%}
.reglages input[type=color]{width:100%;height:28px;border:1px solid #cfd8cc;border-radius:6px;padding:0 2px;background:#fff}
.reglages .couleur{display:grid;grid-template-columns:44px 1fr;gap:5px;align-items:center}
.reglages .couleur input[type=color]{height:28px}
.reglages .couleur input.hexa{font:inherit;font-size:12.5px;font-variant-numeric:tabular-nums;text-transform:uppercase;padding:3px 6px;letter-spacing:.02em}
.reglages .couleur input.hexa:focus{border-color:var(--rg);outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--rg) 25%,transparent)}
.reglages .couleur .opacite{grid-column:1/-1;display:grid;grid-template-columns:44px 1fr 56px;gap:5px;align-items:center}
.reglages .couleur .opacite small{font-size:11px;color:#000}
.reglages .vue-mesure{margin:2px 0 6px;padding-left:8px;border-left:2px solid color-mix(in srgb,var(--rg) 35%,#fff)}
.reglages .rg-logo-apercu{display:flex;align-items:center;justify-content:center;min-height:54px;margin:2px 0 6px;border:1px dashed #cfd8cc;border-radius:8px;background:#fafaf7}
.reglages .rg-logo-apercu img{max-height:46px;max-width:100%}
.reglages .segment-toile{display:flex;align-items:center;gap:4px;margin:2px 0 4px}
.reglages .segment-toile span{font-size:12px;color:#000;margin-right:6px}
.reglages .segment-toile button{flex:1}
.reglages .segment-toile button[aria-pressed="true"]{background:var(--rg);border-color:var(--rg);color:#fff}
.reglages button.actif{outline:3px solid color-mix(in srgb,var(--rg) 35%,transparent)}
.reglages textarea[data-pt]{height:auto;font:inherit;font-size:12.5px;margin:0;padding:4px 6px;color:#000}
.reglages details.sous{margin:4px 0;padding:2px 0 2px 8px;border-left:2px solid color-mix(in srgb,var(--rg) 35%,#fff)}
.reglages details.sous summary{cursor:pointer;font-weight:600;color:#000;padding:3px 0}
.reglages details.sous summary span{font-weight:400;color:#444}
.reglages .sous-titre{margin:8px 0 2px;font-size:12px;font-weight:600;color:#000}
.reglages .xyz{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.reglages .boutons{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.reglages button{font:inherit;color:var(--rg);background:#fff;border:1px solid var(--rg);border-radius:6px;padding:5px 9px;cursor:pointer;font-weight:500}
.reglages button:hover{background:color-mix(in srgb,var(--rg) 10%,#fff)}
.reglages button:active{background:color-mix(in srgb,var(--rg) 18%,#fff)}
.reglages button.principal{color:var(--rg-texte);background:var(--rg);border-color:var(--rg);font-weight:700}
.reglages button.principal:hover{background:color-mix(in srgb,var(--rg) 85%,#000)}
.reglages textarea{width:100%;height:120px;font:11px/1.35 ui-monospace,Consolas,monospace;margin-top:6px;border:1px solid #cfd8cc;border-radius:6px}
.reglages .statut{min-height:16px;margin-top:4px;color:#000;font-weight:700}
.reglages .replier{float:right;font-size:14px;line-height:1;padding:2px 7px}
.reglages.ferme > :not(h2){display:none}
`;

export function ouvrirReglages({ rendu, camera, controls, canvas, stage, config }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  // brouillon gardé dans ce navigateur (par projet) : rendu en cours + ambiances
  const cleProjet = `${CLE}:${window.visionneuse?.configUrl || location.pathname}`;
  const pointsDuJson = structuredClone(config.points ?? []);   // points du JSON, avant reprise du brouillon
  try {
    const b = JSON.parse(localStorage.getItem(cleProjet) || 'null');
    if (b?.rendu) {
      rendu.appliquer(b.rendu);
      if (Array.isArray(b.variantes)) { config.variantes = b.variantes; config.varianteActive = b.varianteActive; config.varianteCourante = b.varianteCourante; }
    }
    if (Array.isArray(b?.points)) {
      // Fusion à trois voies : brouillon (modifs de l'éditeur), JSON actuel, JSON d'origine du brouillon (b.basePoints).
      // Un champ changé dans le JSON depuis le brouillon prend la valeur du JSON ; un champ modifié dans l'éditeur garde
      // la sienne ; un champ absent du brouillon est repris du JSON. Brouillon ancien (sans base) d'une autre version :
      // ses points sont ignorés, le JSON fait foi.
      const duJson = new Map((config.points ?? []).map((x) => [x.id, x]));
      const base = new Map((b.basePoints ?? []).map((x) => [x.id, x]));
      const memeVersion = (b.version ?? null) === (config.version ?? null);
      if (memeVersion || b.basePoints) {
        for (const q of b.points) {
          const j = duJson.get(q.id), o = base.get(q.id);
          for (const [k, val] of Object.entries(j ?? {})) {
            const changeDansJson = o && JSON.stringify(o[k]) !== JSON.stringify(val);
            if (!(k in q) || changeDansJson) q[k] = structuredClone(val);
          }
        }
        config.points = b.points; window.visionneuse?.construirePoints?.();
      }
    }
    if (b?.vueMesures) config.vueMesures = b.vueMesures;
    if (b?.marque && typeof b.marque === 'object') config.marque = { ...(config.marque ?? {}), ...b.marque };   // appliqué au bandeau plus bas
    // caméras modifiées dans l'éditeur : reprises seulement si le brouillon vient de la même version du projet
    // (une version plus récente du JSON peut avoir changé le sens des champs)
    if (b?.vues && typeof b.vues === 'object' && (b.version ?? null) === (config.version ?? null)) {
      for (const [id, vue] of Object.entries(b.vues)) config.vues[id] = { ...(config.vues?.[id] ?? {}), ...vue };
    }
  } catch { /* stockage indisponible */ }

  const basePoints = structuredClone(pointsDuJson);
  // historique : chaque modification validée est mémorisée (Annuler / Rétablir, Ctrl+Z / Ctrl+Y)
  const hist = { pile: [], i: -1, minuteur: null };
  const instantane = () => JSON.stringify({ rendu: rendu.exporter(), variantes: config.variantes ?? [], varianteActive: config.varianteActive ?? null, points: config.points ?? [], vueMesures: config.vueMesures ?? null });
  function memoriser() {
    clearTimeout(hist.minuteur);
    hist.minuteur = setTimeout(() => {
      const s = instantane();
      if (s === hist.pile[hist.i]) return;
      hist.pile.length = hist.i + 1;
      hist.pile.push(s);
      if (hist.pile.length > 100) hist.pile.shift();
      hist.i = hist.pile.length - 1;
      majHisto();
    }, 350);
  }
  const sauver = (avecHisto = true) => {
    try {
      localStorage.setItem(cleProjet, JSON.stringify({ rendu: rendu.exporter(), variantes: config.variantes ?? [], varianteActive: config.varianteActive ?? null, varianteCourante: config.varianteCourante ?? null, points: config.points ?? [], vueMesures: config.vueMesures ?? null, vues: config.vues ?? null, version: config.version ?? null, basePoints, marque: config.marque ?? null }));
    } catch { /* */ }
    if (avecHisto) memoriser();
  };

  const el = document.createElement('aside');
  el.className = 'reglages';
  // curseur + saisie manuelle ; data-k accepte des chemins profonds (niveaux.rognage.ligneX)
  const curseur = (k, t, min, max, pas) => `<label>${t} <input type="range" data-k="${k}" min="${min}" max="${max}" step="${pas}"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>`;
  const niveauxIds = Object.keys(window.visionneuse?.defautsNiveaux ?? {});
  const libelleNiveau = (id) => config?.niveaux?.[id]?.libelle || id;
  el.innerHTML = `
    <h2>Réglages du rendu <button class="replier" title="Replier">–</button></h2>
    <p class="aide">Visible seulement avec #reglages. Les clients ne voient pas ce panneau.</p>
    <div class="boutons histo">
      <button id="rg-annuler" title="Annuler (Ctrl+Z)" disabled>↶ Annuler</button>
      <button id="rg-retablir" title="Rétablir (Ctrl+Y)" disabled>↷ Rétablir</button>
    </div>
    <fieldset id="rg-marque"><legend>Bandeau : logo et texte</legend>
      <div class="rg-logo-apercu"><img id="rg-logo-img" alt=""></div>
      <div class="boutons"><button id="rg-logo-choisir" class="principal">Changer le logo…</button><button id="rg-logo-retirer">Retirer</button></div>
      <input type="file" id="rg-logo-fichier" accept="image/svg+xml,image/png,image/jpeg,image/webp" hidden>
      <label>Taille du logo (px) <input type="range" id="rg-logo-taille" min="12" max="120" step="1"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label class="ligne">Texte principal <input type="text" id="rg-marque-nom"></label>
      <label class="ligne">Sous-titre <input type="text" id="rg-marque-sous-titre"></label>
      <p class="aide">Le logo choisi est enregistré dans la configuration (image intégrée) : il suit la publication et le téléchargement.</p>
    </fieldset>
    <fieldset><legend>Ambiances</legend>
      <label class="ligne">Ambiance <select id="rg-variantes"></select></label>
      <label class="ligne">Nom <input type="text" id="rg-v-renom" placeholder="Nom de l'ambiance" aria-label="Renommer l'ambiance choisie"></label>
      <div class="boutons">
        <button id="rg-v-maj">Mettre à jour</button>
        <button id="rg-v-ouverture">Ambiance d'ouverture</button>
        <button id="rg-v-suppr">Supprimer</button>
      </div>
      <label class="ligne">Nouvelle <input type="text" id="rg-v-nom" placeholder="Nom, ex. Midi"></label>
      <div class="boutons"><button id="rg-v-ajout">Enregistrer comme nouvelle ambiance</button></div>
      <p class="aide">Une ambiance mémorise la colorimétrie, l'environnement (HDRI) et les lumières ; mesures, repères, points d'intérêt et vigne sont communs à toutes les ambiances. Le client passe de l'une à l'autre avec le bouton soleil des outils ; ★ = ambiance affichée à l'ouverture.</p>
    </fieldset>
    <fieldset><legend>Colorimétrie</legend>
      <label class="ligne">Tone mapping <select data-k="toneMapping">${Object.keys(TONE_MAPPINGS).map((k) => `<option>${k}</option>`).join('')}</select></label>
      <label>Exposition <input type="range" data-k="exposition" min="0.2" max="3" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Saturation <input type="range" data-k="saturation" min="0" max="2" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Contraste <input type="range" data-k="contraste" min="0.5" max="1.6" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Luminosité <input type="range" data-k="luminosite" min="0.5" max="1.6" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Netteté <input type="range" data-k="nettete" min="0" max="1" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Grain <input type="range" data-k="grain" min="0" max="0.2" step="0.005"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
    </fieldset>
    <fieldset><legend>Environnement (HDRI)</legend>
      <label class="ligne">HDRI <select data-k="hdri.nom">${Object.entries(HDRIS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Intensité <input type="range" data-k="hdri.intensite" min="0" max="3" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Rotation <input type="range" data-k="hdri.rotation" min="0" max="360" step="1"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label class="ligne">Fond <select data-k="hdri.fond"><option value="ciel">Dégradé du thème</option><option value="couleur">Couleur unie</option><option value="hdri">HDRI</option></select></label>
      <label class="ligne" id="rg-couleur-fond">Couleur du fond <input type="color" data-k="couleurFond"></label>
      <label>Flou du fond <input type="range" data-k="hdri.flou" min="0" max="1" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
    </fieldset>
    <fieldset id="rg-points"><legend>Points d'intérêt : contenu, emplacement, vue</legend>
      <label class="ligne">Point <select id="rg-pt"></select></label>
      <div class="boutons">
        <button id="rg-pt-ajout">+ Nouveau point</button>
        <button id="rg-pt-haut" title="Monter dans la liste">↑</button><button id="rg-pt-bas" title="Descendre dans la liste">↓</button>
        <button id="rg-pt-suppr">Supprimer</button>
      </div>
      <div id="rg-pt-detail">
        <label class="ligne">Titre <input type="text" data-pt="titre"></label>
        <label class="ligne">Nom court <input type="text" data-pt="court" placeholder="Bouton du bas"></label>
        <label class="ligne">Sous-titre <input type="text" data-pt="sousTitre"></label>
        <label class="ligne">Texte <textarea data-pt="texte" rows="4"></textarea></label>
        <label class="ligne">Visible <select data-pt="etat"><option value="tous">Replié et déployé</option><option value="ferme">Replié seulement</option><option value="ouvert">Déployé seulement</option></select></label>
        <p class="sous-titre">Emplacement</p>
        <div class="boutons"><button id="rg-pt-placer" class="principal">Placer d'un clic sur le modèle</button></div>
        <label class="ligne">Flèches <input type="checkbox" id="rg-pt-fleches" checked style="justify-self:start"></label>
        <div class="xyz"><input type="text" inputmode="decimal" data-pt-xyz="0" aria-label="X"><input type="text" inputmode="decimal" data-pt-xyz="1" aria-label="Y"><input type="text" inputmode="decimal" data-pt-xyz="2" aria-label="Z"></div>
        <p class="aide" id="rg-pt-ancre"></p>
        <p class="sous-titre">Vue caméra</p>
        <label class="ligne">Vue <select id="rg-pt-vue"></select></label>
        <label class="ligne">Bloquer <span><input type="checkbox" id="rg-pt-bloquee"> caméra figée sur cette vue</span></label>
        <div class="boutons"><button id="rg-pt-actuelle" class="principal">Utiliser la vue actuelle</button><button id="rg-pt-apercu">Aperçu</button></div>
        <div class="boutons"><button id="rg-pt-pivot">Définir le pivot : cliquer le modèle</button></div>
        <p class="aide">Cadre la vue à la souris (clic droit pour déplacer le pivot), puis « Utiliser la vue actuelle ». Ou « Définir le pivot » puis clic sur le modèle : le point cliqué devient le pivot, la caméra garde sa position. Échap annule.</p>
        <label class="ligne">Effets <input type="text" data-pt="effets" placeholder="vigneOpaque, niveau:rognage"></label>
        <p class="aide" id="rg-pt-effets"></p>
        <div id="rg-pt-champs"></div>
      </div>
      <div class="statut" id="rg-pt-statut"></div>
    </fieldset>
    <fieldset id="rg-cameras" hidden><legend>Caméras du projet</legend>
      <div id="rg-cameras-liste"></div>
      <p class="aide">Cadre la vue à la souris (clic droit pour déplacer le pivot), puis « Utiliser la vue actuelle ». Aperçu : y emmène la caméra. Figer : le visiteur ne peut ni tourner ni zoomer sur cette vue.</p>
      <div class="statut" id="rg-cameras-statut"></div>
    </fieldset>
    <fieldset><legend>Points d'intérêt : apparence</legend>
      <label class="ligne">Fond <input type="color" data-k="points.fond"></label>
      <label class="ligne">Texte <input type="color" data-k="points.texte"></label>
      <label class="ligne">Bordure <input type="color" data-k="points.bordure"></label>
      <label class="ligne">Police <select data-k="points.police"><option>Geist</option><option>Helvetica</option><option>Arial</option><option>Georgia</option><option>Système</option><option>Mono</option></select></label>
      ${curseur('points.taille', 'Taille du texte', 8, 32, 0.5)}
      <p class="aide">Repères numérotés dans la vue 3D et leurs étiquettes. Le point actif garde la couleur du thème.</p>
    </fieldset>
    <fieldset><legend>Végétation</legend>
      <label>Opacité de la vigne <input type="range" data-k="vigne.opacite" min="0" max="1" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <p class="aide">Hors mesures (1 = opaque).</p>
    </fieldset>
    <fieldset id="rg-mesures"><legend>Mesures</legend>
      <div class="segment-toile" role="group" aria-label="Réglages pour la toile">
        <span>Toile</span><button data-toile="ferme" aria-pressed="true">Repliée</button><button data-toile="ouvert" aria-pressed="false">Déployée</button>
      </div>
      <p class="aide" id="rg-toile-aide"></p>
      <div class="boutons" id="rg-toile-raz-bloc" hidden><button id="rg-toile-raz">Reprendre les valeurs de la toile repliée</button></div>
      <label>Épaisseur du trait <input type="range" data-k="mesures.epaisseur" min="0.001" max="0.03" step="0.001"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Écartement X <input type="range" data-k="mesures.ecartementX" min="-0.1" max="0.3" step="0.005"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Écartement Y <input type="range" data-k="mesures.ecartementY" min="-0.1" max="0.3" step="0.005"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label>Écartement Z <input type="range" data-k="mesures.ecartementZ" min="-0.1" max="0.3" step="0.005"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <label class="ligne">Couleur du trait <input type="color" data-k="mesures.couleur"></label>
      <label>Opacité de la vigne <input type="range" data-k="mesures.opaciteVigne" min="0" max="1" step="0.01"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <p class="aide">Appliqués quand « Dimensions » est actif. Épaisseur et écartement en mètres (0.006 = 6 mm). L'écartement éloigne toutes les cotes du produit sur chaque axe (X le long du rang, Y en hauteur, Z en travers).</p>
      ${[['longueur', 'Traits de longueur', 'le long du rang'], ['largeur', 'Traits de largeur', 'en travers du rang'], ['hauteur', 'Traits de hauteur', 'verticaux']].map(([f, t, d]) => `
      <details class="sous"><summary>${t} <span>(${d})</span></summary>
        ${['X', 'Y', 'Z'].map((a) => curseur(`mesures.${f}${a}`, `Position ${a}`, -1, 1, 0.005)).join('')}
        <p class="sous-titre">Vignettes de texte</p>
        ${['X', 'Y', 'Z'].map((a) => curseur(`mesures.${f}Etiquette${a}`, `Position ${a}`, -1, 1, 0.005)).join('')}
      </details>`).join('')}
      <p class="sous-titre">Vues des mesures</p>
      ${[['ferme', 'Toile repliée'], ['ouvert', 'Toile déployée']].map(([t, nom]) => `
      <div class="vue-mesure">
        <label class="ligne">${nom} <select class="rg-vm-vue" data-vm="${t}"></select></label>
        <div class="boutons"><button class="principal rg-vm-pivot" data-vm="${t}">Définir : cliquer le pivot</button><button class="rg-vm-apercu" data-vm="${t}">Aperçu</button></div>
      </div>`).join('')}
      <label class="ligne">Figer <span><input type="checkbox" id="rg-vm-bloquee"> caméra immobile en mode Mesure</span></label>
      <label>Durée du mouvement (s) <input type="range" id="rg-vm-duree" min="0.5" max="5" step="0.1"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
      <p class="aide">Quand on déploie ou replie la toile en mode Mesure, la caméra glisse d'une vue à l'autre ; en quittant Mesure, elle revient sur la vue d'avant. La durée règle ces deux mouvements.</p>
      <div class="statut" id="rg-vm-statut"></div>
      <p class="aide">Décalage propre à chaque famille, en mètres, ajouté à l'écartement. Les positions des vignettes déplacent le texte seul, sans bouger le trait.</p>
      <label class="ligne">Vignette : fond <input type="color" data-k="mesures.etiquetteFond"></label>
      <label class="ligne">Vignette : texte <input type="color" data-k="mesures.etiquetteTexte"></label>
      <label class="ligne">Vignette : bordure <input type="color" data-k="mesures.etiquetteBordure"></label>
      ${curseur('mesures.etiquetteTaille', 'Vignette : taille', 8, 32, 0.5)}
      <label class="ligne">Vignette : police <select data-k="mesures.etiquettePolice"><option>Geist</option><option>Helvetica</option><option>Arial</option><option>Georgia</option><option>Système</option><option>Mono</option></select></label>
    </fieldset>
    ${niveauxIds.length ? `<fieldset><legend>Repères de hauteur</legend>
      ${niveauxIds.map((id) => { const k = `niveaux.${id}`; return `
      <details class="sous"><summary>${libelleNiveau(id)}</summary>
        <p class="sous-titre">Trait et rectangle</p>
        <label class="ligne">Couleur du trait <input type="color" data-k="${k}.couleurTrait"></label>
        ${curseur(`${k}.epaisseurTrait`, 'Épaisseur du trait', 0.001, 0.05, 0.001)}
        ${curseur(`${k}.longueur`, 'Longueur', 0.1, 10, 0.01)}
        ${['X', 'Y', 'Z'].map((a) => curseur(`${k}.ligne${a}`, `Position ${a}`, -4, 4, 0.005)).join('')}
        <label class="ligne">Couleur du rectangle <input type="color" data-k="${k}.couleurPlan"></label>
        ${curseur(`${k}.opacitePlan`, 'Opacité du rectangle', 0, 1, 0.01)}
        <p class="sous-titre">Libellé</p>
        ${curseur(`${k}.libelleX`, 'Position X', -4, 4, 0.005)}
        ${curseur(`${k}.libelleY`, 'Position Y', -2, 2, 0.005)}
        ${curseur(`${k}.libelleZ`, 'Position Z', -2, 2, 0.005)}
        ${curseur(`${k}.libelleTaille`, 'Taille du texte', 8, 32, 0.5)}
        <label class="ligne">Fond <input type="color" data-k="${k}.libelleFond"></label>
        <label class="ligne">Texte <input type="color" data-k="${k}.libelleTexte"></label>
        <label class="ligne">Bordure <input type="color" data-k="${k}.libelleBordure"></label>
        <label class="ligne">Police <select data-k="${k}.libellePolice"><option>Geist</option><option>Helvetica</option><option>Arial</option><option>Georgia</option><option>Système</option><option>Mono</option></select></label>
        <p class="sous-titre">Cote de hauteur</p>
        <label class="ligne">Couleur <input type="color" data-k="${k}.coteCouleur"></label>
        ${curseur(`${k}.coteEpaisseur`, 'Épaisseur', 0.001, 0.03, 0.001)}
        ${curseur(`${k}.coteX`, 'Position X', -1, 8, 0.005)}
        ${curseur(`${k}.coteY`, 'Position Y', -1, 1, 0.005)}
        ${curseur(`${k}.coteZ`, 'Position Z', -2, 2, 0.005)}
        <p class="sous-titre">Vignette de la cote</p>
        ${curseur(`${k}.coteEtiquetteX`, 'Position X', -2, 2, 0.005)}
        ${curseur(`${k}.coteEtiquetteY`, 'Position Y', -2, 2, 0.005)}
        ${curseur(`${k}.coteEtiquetteZ`, 'Position Z', -2, 2, 0.005)}
        ${curseur(`${k}.coteEtiquetteTaille`, 'Taille du texte', 8, 32, 0.5)}
        <label class="ligne">Fond <input type="color" data-k="${k}.coteEtiquetteFond"></label>
        <label class="ligne">Texte <input type="color" data-k="${k}.coteEtiquetteTexte"></label>
        <label class="ligne">Bordure <input type="color" data-k="${k}.coteEtiquetteBordure"></label>
        <label class="ligne">Police <select data-k="${k}.coteEtiquettePolice"><option>Geist</option><option>Helvetica</option><option>Arial</option><option>Georgia</option><option>Système</option><option>Mono</option></select></label>
        <div class="boutons"><button data-raz-niveau="${id}">Valeurs d'origine</button></div>
      </details>`; }).join('')}
      <p class="aide">Positions en mètres. Trait : décalage par rapport au centre du rang. Cote : X compté depuis le début du rang. Chaque repère a ses propres couleurs, épaisseur et vignettes, indépendantes des mesures et de l'autre repère.</p>
    </fieldset>` : ''}
    <fieldset><legend>Lumières</legend>
      <label class="ligne">Lumière <select id="rg-liste"></select></label>
      <div class="boutons">
        <button data-ajout="soleil">+ Soleil</button><button data-ajout="ponctuelle">+ Ponctuelle</button><button data-ajout="spot">+ Spot</button>
        <button id="rg-suppr">Supprimer</button>
      </div>
      <div id="rg-lum">
        <label class="ligne">Nom <input type="text" data-l="nom"></label>
        <label class="ligne">Couleur <input type="color" data-l="couleur"></label>
        <label>Intensité <input type="range" data-l="intensite" min="0" max="10" step="0.05"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
        <label data-spot>Angle <input type="range" data-l="angle" min="5" max="80" step="1"><input type="text" inputmode="decimal" class="saisie" aria-label="Valeur"></label>
        <label class="ligne">Ombre <input type="checkbox" data-l="ombre" style="justify-self:start"></label>
        <label class="ligne">Position <span class="xyz"><input type="number" step="0.05" data-p="0"><input type="number" step="0.05" data-p="1"><input type="number" step="0.05" data-p="2"></span></label>
        <p class="aide">Déplacez la lumière avec les flèches dans la vue 3D.</p>
      </div>
    </fieldset>
    <fieldset id="rg-pub" hidden><legend id="rg-pub-titre">Démo client</legend>
      <label class="ligne"><span id="rg-jeton-libelle">Jeton GitHub</span> <input type="password" id="rg-jeton" placeholder="github_pat_…" autocomplete="off"></label>
      <div class="boutons">
        <button class="principal" id="rg-publier-gh">Enregistrer sur la démo client</button>
        <button id="rg-oublier">Oublier le jeton</button>
        <button id="rg-invitation">Copier le lien d'invitation</button>
      </div>
      <div class="boutons"><button class="principal" id="rg-lien-client">Copier le lien client</button></div>
      <div class="boutons"><button id="rg-apercu">Utiliser cette vue comme image de chargement</button></div>
      <p class="aide" id="rg-pub-aide">Met à jour le lien client (rendu et ambiances) en 1 à 2 minutes. Le jeton reste dans ce navigateur.
        Le lien d'invitation contient le jeton : à envoyer en privé à votre associé ; en l'ouvrant, son éditeur l'enregistre.
        Le lien client ouvre la démo en lecture seule, sans éditeur : c'est celui à envoyer au client.
        L'image de chargement est une capture de la vue actuelle, affichée floutée pendant le chargement (éditeur et client).</p>
    </fieldset>
    <fieldset><legend>Enregistrer et publier</legend>
      <div class="boutons">
        <button class="principal" id="rg-telecharger">Télécharger la configuration</button>
      </div>
      <p class="aide">Fichier JSON complet (rendu compris) : il remplace le JSON du projet sur le serveur.</p>
      <div class="boutons" data-claude>
        <button class="principal" id="rg-enregistrer">1. Enregistrer les réglages</button>
        <button class="principal" id="rg-publier">2. Publier</button>
      </div>
      <p class="aide" data-claude>Enregistrer fige ce rendu dans la page pour tous les visiteurs. Publier donne le lien en lecture seule à envoyer au client : il voit ce rendu, jamais ce panneau.</p>
      <div class="boutons">
        <button id="rg-copier">Copier les réglages</button>
        <button id="rg-defaut">Valeurs par défaut</button>
        <button id="rg-config">Revenir à la config</button>
      </div>
      <div class="statut" id="rg-statut"></div>
      <textarea id="rg-json" readonly></textarea>
    </fieldset>`;
  canvas.parentElement.append(el);
  const $ = (s) => el.querySelector(s);
  const etat = () => rendu.etat;

  // ---- couleurs : sélecteur + code hexadécimal + opacité (stockée en #RRGGBBAA) ----
  // Le sélecteur garde data-k / data-l ; le champ hexa et le curseur d'opacité le pilotent.
  for (const c of el.querySelectorAll('input[type=color]')) {
    const bloc = document.createElement('span');
    bloc.className = 'couleur';
    c.replaceWith(bloc);
    const hex = Object.assign(document.createElement('input'), { type: 'text', className: 'hexa', spellcheck: false, maxLength: 9, placeholder: '#RRGGBB' });
    hex.setAttribute('aria-label', 'Code hexadécimal');
    bloc.append(c, hex);
    if (c.dataset.k) {   // les lumières n'ont pas de transparence
      const a = Object.assign(document.createElement('input'), { type: 'range', className: 'alpha', min: 0, max: 100, step: 1, value: 100 });
      a.setAttribute('aria-label', 'Opacité');
      const pc = Object.assign(document.createElement('input'), { type: 'text', className: 'saisie alpha-saisie', inputMode: 'numeric' });
      pc.setAttribute('aria-label', 'Opacité en %');
      const ligne = document.createElement('span');
      ligne.className = 'opacite';
      ligne.append(Object.assign(document.createElement('small'), { textContent: 'Opacité' }), a, pc);
      bloc.append(ligne);
    }
  }
  const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
  // valeur complète d'un sélecteur : #RRGGBB, suivi de AA si l'opacité est inférieure à 100 %
  function valeurCouleur(c) {
    const a = c.parentElement.querySelector('input.alpha');
    const pc = a ? +a.value : 100;
    if (pc >= 100) return c.value;
    // octet exact saisi en hexa conservé tant que le curseur n'a pas bougé
    const aa = c.dataset.aa && Math.round(parseInt(c.dataset.aa, 16) / 2.55) === pc ? c.dataset.aa : hex2(pc * 2.55);
    return c.value + aa;
  }
  // affiche une valeur (#RGB, #RRGGBB ou #RRGGBBAA) dans le sélecteur, le champ hexa et l'opacité
  function poserCouleur(c, v) {
    const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(v ?? ''));
    if (!m) return;
    c.value = `#${m[1]}`.toLowerCase();
    const a = c.parentElement.querySelector('input.alpha');
    const pc = m[2] ? Math.round(parseInt(m[2], 16) / 2.55) : 100;
    c.dataset.aa = m[2] ? m[2].toLowerCase() : '';
    if (a) { a.value = pc; const s = a.parentElement.querySelector('.alpha-saisie'); if (document.activeElement !== s) s.value = `${pc} %`; }
    const h = c.parentElement.querySelector('input.hexa');
    if (document.activeElement !== h) h.value = (c.value + (a && pc < 100 ? (m[2] || hex2(pc * 2.55)) : '')).toUpperCase();
  }
  // lecture d'un code saisi : #abc, abc, #aabbcc, #aabbccdd (le # est facultatif)
  function lireHexa(t) {
    let h = String(t).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3,4}$/i.test(h)) h = [...h].map((x) => x + x).join('');
    return /^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(h) ? `#${h.toLowerCase()}` : null;
  }
  let choisie = etat().lumieres[0]?.id ?? null;

  // ---- gizmo de déplacement et repères de lumières ----
  const tc = new TransformControls(camera, canvas);
  tc.setSize(0.8);
  stage.scene.add(tc.getHelper());
  tc.addEventListener('dragging-changed', (e) => { controls.enabled = !e.value; });
  tc.addEventListener('objectChange', () => {
    const l = etat().lumieres.find((x) => x.id === choisie);
    if (!l || !tc.object) return;
    l.position = tc.object.position.toArray();
    majLumiere(false);
    sauver();
  });
  const marqueurs = new Map();
  function majMarqueurs() {
    for (const [id, m] of marqueurs) if (!rendu.lumieres.has(id)) { m.removeFromParent(); marqueurs.delete(id); }
    for (const [id, o] of rendu.lumieres) {
      let m = marqueurs.get(id);
      if (!m || m.parent !== o.light) {
        m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ toneMapped: false }));
        m.castShadow = false;
        o.light.add(m);
        marqueurs.set(id, m);
      }
      m.material.color.set(o.spec.couleur);
    }
    const o = rendu.lumieres.get(choisie);
    if (o) tc.attach(o.light); else tc.detach();
  }

  // ---- liaisons ----
  const chemin = (o, k) => k.split('.').reduce((x, p) => x?.[p], o);
  const lire = (k) => {
    let v = chemin(etat(), k);
    // toile déployée : une valeur non modifiée reprend celle de la toile repliée
    if ((v === undefined || v === null || v === '') && k.startsWith('mesuresDeploye.')) v = chemin(etat(), `mesures.${k.slice(15)}`);
    if ((v === undefined || v === null) && k.startsWith('niveaux.')) {   // repère jamais modifié : valeurs de départ
      v = chemin({ niveaux: window.visionneuse?.defautsNiveaux ?? {} }, k);
      if (v === null && k.endsWith('.coteCouleur')) v = etat().mesures?.couleur;
      if (v === null && k.endsWith('.coteEpaisseur')) v = etat().mesures?.epaisseur;
      if (v === null && k.endsWith('.coteEtiquetteTaille')) v = etat().mesures?.etiquetteTaille ?? 12.5;
      for (const [c, d] of [['Fond', 'etiquetteFond'], ['Texte', 'etiquetteTexte'], ['Bordure', 'etiquetteBordure'], ['Police', 'etiquettePolice']]) {
        if (v === null && k.endsWith(`.coteEtiquette${c}`)) v = etat().mesures?.[d];
      }
    }
    return v;
  };
  const partiel = (k, v) => k.split('.').reduceRight((acc, p) => ({ [p]: acc }), v);
  const decimales = (r) => ((String(r?.step ?? '1').split('.')[1] || '').length);
  const afficher = (range, v) => {
    const s = range?.parentElement.querySelector('input.saisie');
    if (s && document.activeElement !== s) s.value = Number(v).toFixed(decimales(range));
  };

  function remplir() {
    for (const i of el.querySelectorAll('[data-k]')) {
      let v = lire(i.dataset.k);
      if (i.type === 'color' && !v) {
        const cs = getComputedStyle(document.documentElement);
        v = (cs.getPropertyValue('--accent').trim() || cs.getPropertyValue('--vert').trim() || '#156d42');
        if (!/^#[0-9a-f]{6}$/i.test(v)) v = '#156d42';
      }
      if (i.type === 'color') { poserCouleur(i, v); continue; }
      i.value = v;
      if (i.type === 'range') afficher(i, v);
    }
    const liste = $('#rg-liste');
    liste.innerHTML = '';
    for (const l of etat().lumieres) {
      const o = document.createElement('option');
      o.value = l.id; o.textContent = `${l.nom} (${l.type})`;
      liste.append(o);
    }
    if (!etat().lumieres.some((l) => l.id === choisie)) choisie = etat().lumieres[0]?.id ?? null;
    liste.value = choisie ?? '';
    remplirLumiere();
    majMarqueurs();
    $('#rg-json').value = JSON.stringify({ rendu: rendu.exporter() }, null, 2);
    remplirAmbiances();
    if (typeof remplirPoints === 'function') try { remplirPoints(); } catch { /* section pas encore prête */ }
  }
  function remplirLumiere() {
    const l = etat().lumieres.find((x) => x.id === choisie);
    $('#rg-lum').hidden = !l;
    if (!l) return;
    const int = $('[data-l="intensite"]');
    int.max = l.type === 'soleil' ? 10 : 200;
    int.step = l.type === 'soleil' ? 0.05 : 0.5;
    $('[data-spot]').hidden = l.type !== 'spot';
    for (const i of el.querySelectorAll('[data-l]')) {
      const v = l[i.dataset.l] ?? (i.dataset.l === 'angle' ? 35 : '');
      if (i.type === 'checkbox') i.checked = !!v; else if (i.type === 'color') poserCouleur(i, v); else i.value = v;
      if (i.type === 'range') afficher(i, v);
    }
    for (const i of el.querySelectorAll('[data-p]')) i.value = l.position[+i.dataset.p].toFixed(2);
  }
  async function majLumiere(rafraichir = true) {
    await rendu.appliquer({ lumieres: etat().lumieres });
    majMarqueurs();
    if (rafraichir) remplir(); else { remplirLumiere(); $('#rg-json').value = JSON.stringify({ rendu: rendu.exporter() }, null, 2); }
  }

  el.addEventListener('input', async (e) => {
    const i = e.target;
    if (i.classList.contains('saisie') || i.classList.contains('hexa')) return;   // saisies : appliquées à la validation (change)
    if (i.classList.contains('alpha')) {   // opacité d'une couleur : on repasse par son sélecteur
      i.parentElement.querySelector('.alpha-saisie').value = `${i.value} %`;
      i.closest('.couleur').querySelector('input[type=color]').dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (i.type === 'color') poserCouleur(i, valeurCouleur(i));
    if (i.type === 'range') afficher(i, i.value);
    if (i.dataset.k) {
      const v = i.type === 'color' ? valeurCouleur(i) : i.tagName === 'SELECT' ? i.value : parseFloat(i.value);
      await rendu.appliquer(partiel(i.dataset.k, v));
      $('#rg-json').value = JSON.stringify({ rendu: rendu.exporter() }, null, 2);
      sauver();
    } else if (i.dataset.l || i.dataset.p !== undefined) {
      const l = etat().lumieres.find((x) => x.id === choisie);
      if (!l) return;
      if (i.dataset.p !== undefined) l.position[+i.dataset.p] = parseFloat(i.value) || 0;
      else if (i.type === 'checkbox') l[i.dataset.l] = i.checked;
      else if (i.type === 'range') l[i.dataset.l] = parseFloat(i.value);
      else l[i.dataset.l] = i.value;
      if (i.dataset.l === 'nom') {   // pas de re-rendu pendant la saisie : on garde le curseur
        const opt = [...$('#rg-liste').options].find((o) => o.value === l.id);
        if (opt) opt.textContent = `${l.nom} (${l.type})`;
      }
      await majLumiere(false);
      sauver();
    } else if (i.id === 'rg-variantes') {
      if (i.value) window.visionneuse?.choisirAmbiance?.(i.value);
    } else if (i.id === 'rg-liste') {
      choisie = i.value;
      remplirLumiere();
      majMarqueurs();
    }
  });

  // saisie manuelle d'une valeur : Entrée ou sortie du champ ; bornée par le curseur
  el.addEventListener('change', (e) => {
    const s = e.target;
    if (s.classList?.contains('hexa')) {   // code hexadécimal saisi
      const c = s.closest('.couleur').querySelector('input[type=color]');
      const v = lireHexa(s.value);
      if (!v) { s.value = valeurCouleur(c).toUpperCase(); return; }
      const a = s.closest('.couleur').querySelector('input.alpha');
      poserCouleur(c, a ? v : v.slice(0, 7));
      c.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (s.classList?.contains('alpha-saisie')) {   // opacité saisie en %
      const a = s.parentElement.querySelector('input.alpha');
      const v = parseFloat(String(s.value).replace(',', '.'));
      if (!Number.isNaN(v)) a.value = Math.min(Math.max(Math.round(v), 0), 100);
      s.value = `${a.value} %`;
      a.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (!s.classList?.contains('saisie')) return;
    const r = s.parentElement.querySelector('input[type=range]');
    const v = parseFloat(String(s.value).replace(',', '.'));
    if (!r || Number.isNaN(v)) { if (r) s.value = Number(r.value).toFixed(decimales(r)); return; }
    r.value = Math.min(Math.max(v, +r.min), +r.max);
    s.value = Number(r.value).toFixed(decimales(r));
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target.classList?.contains('saisie') || e.target.classList?.contains('hexa'))) e.target.blur(); });

  // ---- configuration complète (édition) ou JSON client (export appliqué) ----
  function construireConfig(pourClient) {
    const complet = structuredClone(config ?? {});
    complet.rendu = rendu.exporter();
    delete complet.varianteCourante;
    if (!complet.variantes?.length) delete complet.variantes;
    if (String(complet.modele).startsWith('/_blob/')) complet.modele = complet.modeleFichier || 'modele.glb';   // copie claude.ai
    delete complet.modeleFichier; delete complet.lienLecture;
    if (pourClient && complet.export) {   // version édition → JSON client
      const ex = complet.export;
      if (ex.modele) complet.modele = ex.modele;
      if (ex.theme) complet.theme = ex.theme;
      if (ex.module) complet.module = ex.module;
      if (ex.logo && !String(complet.marque?.logo ?? '').startsWith('data:')) complet.marque = { ...(complet.marque ?? {}), logo: ex.logo };
      if (ex.apercu && complet.apercu) complet.apercu = ex.apercu;
      if (ex.reglagesAutorises !== undefined) complet.reglagesAutorises = ex.reglagesAutorises;
      delete complet.export; delete complet.publication;
    }
    return complet;
  }

  // ---- historique ----
  function majHisto() {
    $('#rg-annuler').disabled = hist.i <= 0;
    $('#rg-retablir').disabled = hist.i >= hist.pile.length - 1;
  }
  async function allerHisto(d) {
    const j = hist.i + d;
    if (j < 0 || j >= hist.pile.length) return;
    clearTimeout(hist.minuteur);
    hist.i = j;
    const s = JSON.parse(hist.pile[j]);
    rendu.etat = structuredClone(RENDU_DEFAUT);
    await rendu.appliquer(s.rendu);
    config.variantes = s.variantes; config.varianteActive = s.varianteActive;
    if (Array.isArray(s.points)) { config.points = s.points; window.visionneuse?.construirePoints?.(); }
    if (s.vueMesures) config.vueMesures = s.vueMesures; else delete config.vueMesures;
    sauver(false);
    remplir();
    window.visionneuse?.majAmbiances?.();
    majHisto();
  }
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.target.closest?.('input[type=text], input[type=password], textarea')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); allerHisto(-1); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); allerHisto(1); }
  });

  // ---- ambiances ----
  function remplirAmbiances() {
    const sel = $('#rg-variantes');
    const liste = config.variantes ?? [];
    sel.replaceChildren(...liste.map((v) => {
      const o = document.createElement('option');
      o.value = v.id;
      o.textContent = (v.id === config.varianteActive ? '★ ' : '') + v.nom;
      return o;
    }));
    if (!liste.length) { const o = document.createElement('option'); o.textContent = 'Aucune ambiance enregistrée'; o.value = ''; sel.append(o); }
    sel.value = config.varianteCourante ?? liste[0]?.id ?? '';
    for (const id of ['#rg-v-maj', '#rg-v-ouverture', '#rg-v-suppr', '#rg-v-renom']) $(id).disabled = !liste.length;
    const choisie = liste.find((v) => v.id === sel.value);
    if (document.activeElement !== $('#rg-v-renom')) $('#rg-v-renom').value = choisie?.nom ?? '';
  }
  // renommer l'ambiance choisie : validé par Entrée ou en quittant le champ
  $('#rg-v-renom').addEventListener('change', (e) => {
    const v = config.variantes?.find((x) => x.id === $('#rg-variantes').value);
    const nom = e.target.value.trim();
    if (!v) return;
    if (!nom) { e.target.value = v.nom; return; }
    if (nom === v.nom) return;
    const ancien = v.nom;
    v.nom = nom;
    sauver(); remplirAmbiances(); window.visionneuse?.majAmbiances?.();
    $('#rg-statut').textContent = `Ambiance « ${ancien} » renommée en « ${nom} ».`;
  });
  $('#rg-v-renom').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  window.addEventListener('visionneuse:rendu', () => { remplir(); sauver(); });

  // ---- publication GitHub (démo client) ----
  const pub = config.publication;
  // deux destinations : dépôt GitHub (démo ANTEMIC, jeton) ou site du client (module d'édition, mot de passe)
  const surSite = !!pub?.serveur;
  // un jeton par dépôt : plusieurs démos servies depuis le même site (antemic3d.github.io) ne partagent pas leur jeton
  const CLE_JETON = surSite ? `visionneuse-mdp:${location.host}` : `visionneuse-jeton-github:${pub?.depot ?? ''}`;
  if (!surSite && pub?.depot === 'antemic3d/visionneuse-3d') {   // reprise du jeton enregistré avant le rangement par dépôt
    try { const ancien = localStorage.getItem('visionneuse-jeton-github'); if (ancien && !localStorage.getItem(CLE_JETON)) localStorage.setItem(CLE_JETON, ancien); } catch { /* */ }
  }
  $('#rg-pub').hidden = !(pub?.depot || surSite);
  if (surSite) {
    $('#rg-pub-titre').textContent = 'Site';
    $('#rg-jeton-libelle').textContent = 'Mot de passe';
    $('#rg-jeton').placeholder = 'mot de passe de l\u2019éditeur';
    $('#rg-publier-gh').textContent = 'Enregistrer sur le site';
    $('#rg-oublier').textContent = 'Oublier le mot de passe';
    $('#rg-invitation').hidden = true;
    $('#rg-pub-aide').textContent = 'Met à jour le site immédiatement (réglages, ambiances, points). La version précédente est gardée en sauvegarde sur le serveur. '
      + 'Le mot de passe reste dans ce navigateur. Le lien client ouvre la visionneuse en lecture seule, sans éditeur. '
      + 'L\u2019image de chargement est une capture de la vue actuelle, affichée floutée pendant le chargement.';
  }
  // lien d'invitation : #reglages&jeton=… → jeton enregistré dans ce navigateur, puis effacé de l'adresse
  {
    const m = location.hash.match(/[#&]jeton=([^&]+)/);
    if (m) {
      try { localStorage.setItem(CLE_JETON, decodeURIComponent(m[1])); } catch { /* */ }
      history.replaceState(null, '', location.pathname + location.search + '#reglages');
      setTimeout(() => { $('#rg-statut').textContent = 'Jeton de l\u2019équipe enregistré dans ce navigateur : « Enregistrer sur la démo client » est prêt.'; }, 0);
    }
  }
  try { $('#rg-jeton').value = localStorage.getItem(CLE_JETON) || ''; } catch { /* */ }
  const b64 = (txt) => { const o = new TextEncoder().encode(txt); let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
  // lien de lecture seule : même visionneuse, JSON client de "publication" (chemins du dépôt)
  function lienClient() {
    const pub = config?.publication;
    if (!pub?.client) return null;
    const cfg = new URL(window.visionneuse?.configUrl || location.href, location.href);
    const racine = pub.edition && cfg.pathname.endsWith(`/${pub.edition}`)
      ? cfg.pathname.slice(0, -pub.edition.length) : new URL('../', location.href).pathname;
    const cible = (racine + pub.client).split('/');
    const ici = location.pathname.split('/').slice(0, -1);
    let n = 0;
    while (n < ici.length && n < cible.length - 1 && ici[n] === cible[n]) n++;
    const rel = [...Array(ici.length - n).fill('..'), ...cible.slice(n)].join('/');
    return `${location.origin}${location.pathname}?projet=${rel}`;
  }
  // capture de la vue 3D (sans interface) en JPEG, largeur max l
  function capturerVue(l) {
    rendu.rendre(stage.scene, camera);   // le tampon WebGL n'est lisible que juste après le rendu
    const src = canvas, k = Math.min(1, l / src.width);
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    const ctx = c.getContext('2d');
    // le canevas 3D est transparent : on peint d'abord le fond de scène (couleur ou dégradé du thème)
    const st = getComputedStyle(document.querySelector('.scene') ?? document.body);
    const arrets = [...(st.backgroundImage || '').matchAll(/(rgba?\([^)]+\)|#[0-9a-f]{3,8})\s*([\d.]+%)?/gi)];
    if (arrets.length > 1) {
      const g = ctx.createRadialGradient(c.width / 2, 0, 0, c.width / 2, 0, Math.hypot(c.width, c.height) * 0.9);
      arrets.forEach((m, i) => g.addColorStop(m[2] ? parseFloat(m[2]) / 100 : i / (arrets.length - 1), m[1]));
      ctx.fillStyle = g;
    } else ctx.fillStyle = arrets[0]?.[1] || st.backgroundColor || '#eef3f4';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }
  // chemin relatif de "vers" vu depuis le dossier du fichier "depuis" (chemins du dépôt)
  function relatifDepuis(depuis, vers) {
    const a = depuis.split('/').slice(0, -1), bb = vers.split('/');
    let n = 0;
    while (n < a.length && n < bb.length - 1 && a[n] === bb[n]) n++;
    return [...Array(a.length - n).fill('..'), ...bb.slice(n)].join('/');
  }
  // écrit un fichier sur la destination de publication (site du client ou dépôt GitHub)
  async function ecrire(cle, chemin, contenu, message, enBase64 = false) {
    if (!surSite) return ecrireGithub(cle, chemin, contenu, message, enBase64);
    const url = new URL(pub.serveur, new URL(window.visionneuse?.configUrl || location.href, location.href));
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ motDePasse: cle, chemin, contenu, base64: enBase64 }), signal: AbortSignal.timeout(30000) });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.erreur || `le serveur répond ${res.status}${res.status === 404 ? ' (enregistrer.php introuvable)' : ''}`);
  }
  async function ecrireGithub(jeton, chemin, contenu, message, enBase64 = false) {
    const api = `https://api.github.com/repos/${pub.depot}/contents/${chemin.split('/').map(encodeURIComponent).join('/')}`;
    const tetes = { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json' };
    const lu = await fetch(`${api}?ref=${encodeURIComponent(pub.branche || 'main')}`, { headers: tetes, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (lu.status === 401) throw new Error('jeton refusé (vérifiez-le ou créez-en un nouveau)');
    if (lu.status === 403 || lu.status === 404) throw new Error(`accès refusé au dépôt ${pub.depot} (droit « Contents : read and write » requis)`);
    const sha = lu.ok ? (await lu.json()).sha : undefined;
    const res = await fetch(api, { method: 'PUT', headers: tetes, body: JSON.stringify({ message, content: enBase64 ? contenu : b64(contenu), sha, branch: pub.branche || 'main' }), signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`${res.status} ${(await res.json().catch(() => ({}))).message || ''}`.trim());
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('replier')) { el.classList.toggle('ferme'); b.textContent = el.classList.contains('ferme') ? '+' : '–'; return; }
    if (b.dataset.razNiveau) {   // repère : retour aux valeurs de la config
      if (rendu.etat.niveaux) delete rendu.etat.niveaux[b.dataset.razNiveau];
      await rendu.appliquer({});
      sauver(); remplir();
      return;
    }
    if (b.dataset.ajout) {
      const t = b.dataset.ajout;
      const id = `${t}-${Date.now().toString(36)}`;
      const noms = { soleil: 'Soleil', ponctuelle: 'Ponctuelle', spot: 'Spot' };
      const n = etat().lumieres.filter((l) => l.type === t).length + 1;
      etat().lumieres.push({
        id, nom: `${noms[t]} ${n}`, type: t, couleur: '#ffffff',
        intensite: t === 'soleil' ? 1 : 15, position: t === 'soleil' ? [3, 5, 3] : [0.6, 1.8, 0.8], ombre: false,
        ...(t === 'spot' ? { angle: 35 } : {}),
      });
      choisie = id;
      await majLumiere();
      sauver();
    } else if (b.id === 'rg-suppr') {
      etat().lumieres = etat().lumieres.filter((l) => l.id !== choisie);
      choisie = etat().lumieres[0]?.id ?? null;
      await majLumiere();
      sauver();
    } else if (b.id === 'rg-copier') {
      const txt = JSON.stringify({ rendu: rendu.exporter() }, null, 2);
      $('#rg-json').value = txt;
      try { await navigator.clipboard.writeText(txt); $('#rg-statut').textContent = 'Copié. Collez-le dans la discussion avec Claude.'; }
      catch { $('#rg-json').select(); $('#rg-statut').textContent = 'Copie refusée : sélectionnez le texte ci-dessous (Ctrl+C).'; }
    } else if (b.id === 'rg-annuler') { allerHisto(-1);
    } else if (b.id === 'rg-retablir') { allerHisto(1);
    } else if (b.id === 'rg-v-ajout') {
      const nom = $('#rg-v-nom').value.trim();
      if (!nom) { $('#rg-v-nom').focus(); $('#rg-statut').textContent = 'Donnez un nom à la nouvelle ambiance.'; return; }
      config.variantes ??= [];
      const id = `amb-${Date.now().toString(36)}`;
      config.variantes.push({ id, nom, rendu: rendu.exporter() });
      config.varianteActive ??= id;
      config.varianteCourante = id;
      $('#rg-v-nom').value = '';
      sauver(); remplirAmbiances(); window.visionneuse?.majAmbiances?.();
      $('#rg-statut').textContent = `Ambiance « ${nom} » enregistrée.`;
    } else if (b.id === 'rg-v-maj') {
      const v = config.variantes?.find((x) => x.id === $('#rg-variantes').value);
      if (!v) return;
      v.rendu = rendu.exporter();
      sauver(); $('#rg-statut').textContent = `Ambiance « ${v.nom} » mise à jour avec le rendu affiché.`;
    } else if (b.id === 'rg-v-ouverture') {
      const v = config.variantes?.find((x) => x.id === $('#rg-variantes').value);
      if (!v) return;
      config.varianteActive = v.id;
      sauver(); remplirAmbiances(); $('#rg-statut').textContent = `« ${v.nom} » s'affichera à l'ouverture.`;
    } else if (b.id === 'rg-v-suppr') {
      const id = $('#rg-variantes').value;
      const v = config.variantes?.find((x) => x.id === id);
      if (!v) return;
      config.variantes = config.variantes.filter((x) => x.id !== id);
      if (config.varianteActive === id) config.varianteActive = config.variantes[0]?.id ?? null;
      if (config.varianteCourante === id) config.varianteCourante = config.varianteActive;
      sauver(); remplirAmbiances(); window.visionneuse?.majAmbiances?.();
      $('#rg-statut').textContent = `Ambiance « ${v.nom} » supprimée (Annuler pour revenir).`;
    } else if (b.id === 'rg-invitation') {
      const jeton = $('#rg-jeton').value.trim();
      if (!jeton) { $('#rg-jeton').focus(); $('#rg-statut').textContent = 'Collez d\u2019abord le jeton GitHub, puis copiez le lien.'; return; }
      const lien = `${location.origin}${location.pathname}${location.search}#reglages&jeton=${encodeURIComponent(jeton)}`;
      $('#rg-json').value = lien;
      try { await navigator.clipboard.writeText(lien); $('#rg-statut').textContent = 'Lien d\u2019invitation copié : envoyez-le en privé (il donne le droit de publier).'; }
      catch { $('#rg-json').select(); $('#rg-statut').textContent = 'Copiez le lien ci-dessous (Ctrl+C) et envoyez-le en privé.'; }
    } else if (b.id === 'rg-lien-client') {
      const lien = lienClient();
      if (!lien) { $('#rg-statut').textContent = 'Lien client introuvable : « publication.client » manque dans la configuration.'; return; }
      $('#rg-json').value = lien;
      try { await navigator.clipboard.writeText(lien); $('#rg-statut').textContent = 'Lien client copié. Pensez à enregistrer vos réglages avant de l\u2019envoyer.'; }
      catch { $('#rg-json').select(); $('#rg-statut').textContent = 'Copiez le lien client ci-dessous (Ctrl+C).'; }
    } else if (b.id === 'rg-oublier') {
      try { localStorage.removeItem(CLE_JETON); } catch { /* */ }
      $('#rg-jeton').value = '';
      $('#rg-statut').textContent = surSite ? 'Mot de passe effacé de ce navigateur.' : 'Jeton effacé de ce navigateur.';
    } else if (b.id === 'rg-publier-gh') {
      const jeton = $('#rg-jeton').value.trim();
      if (!jeton) { $('#rg-jeton').focus(); $('#rg-statut').textContent = surSite ? 'Saisissez d\u2019abord le mot de passe de l\u2019éditeur.' : 'Collez d\u2019abord votre jeton GitHub.'; return; }
      try { localStorage.setItem(CLE_JETON, jeton); } catch { /* */ }
      b.disabled = true;
      $('#rg-statut').textContent = surSite ? 'Enregistrement sur le site…' : 'Publication sur la démo client…';
      try {
        const msg = 'Démo client : réglages enregistrés depuis l\u2019éditeur';
        await ecrire(jeton, pub.client, JSON.stringify(construireConfig(true), null, 2) + '\n', msg);
        if (pub.edition) await ecrire(jeton, pub.edition, JSON.stringify(construireConfig(false), null, 2) + '\n', msg);
        $('#rg-statut').textContent = surSite ? 'Enregistré : le site est à jour (rechargez la page client pour le voir).'
          : 'Enregistré : la démo client sera à jour dans 1 à 2 minutes.';
      } catch (err) {
        $('#rg-statut').textContent = `Échec de l\u2019enregistrement : ${err.name === 'TimeoutError' ? (surSite ? 'le serveur ne répond pas' : 'GitHub ne répond pas') : err.message}.`;
      } finally { b.disabled = false; }
    } else if (b.id === 'rg-apercu') {   // capture de la vue → image de chargement floutée
      const jeton = $('#rg-jeton').value.trim();
      if (!jeton) { $('#rg-jeton').focus(); $('#rg-statut').textContent = surSite ? 'Saisissez d\u2019abord le mot de passe de l\u2019éditeur.' : 'Collez d\u2019abord votre jeton GitHub.'; return; }
      b.disabled = true;
      try {
        const jpeg = capturerVue(1280);
        const dossier = pub.client.split('/').slice(0, -1).join('/');
        const nom = config.export?.apercu || 'apercu.jpg';
        $('#rg-statut').textContent = 'Envoi de l\u2019image de chargement…';
        await ecrire(jeton, `${dossier}/${nom}`, jpeg.split(',')[1], 'Démo client : image de chargement', true);
        // chemin de l'image vu depuis le JSON en cours (édition) ; version pour contourner le cache
        if (!config.apercu) config.apercu = config.export ? `${relatifDepuis(pub.edition || pub.client, `${dossier}/${nom}`)}` : nom;
        config.export = config.export ? { ...config.export, apercu: nom } : config.export;
        config.apercuVersion = Date.now();
        sauver();
        document.querySelector('#chargement-fond')?.style.setProperty('background-image', `url("${jpeg}")`);
        b.disabled = false;
        $('#rg-publier-gh').click();   // republie les JSON pour qu'ils pointent vers la nouvelle image
        return;
      } catch (err) {
        $('#rg-statut').textContent = `Échec de l\u2019envoi de l\u2019image : ${err.name === 'TimeoutError' ? 'GitHub ne répond pas' : err.message}.`;
      } finally { b.disabled = false; }
    } else if (b.id === 'rg-telecharger') {
      const complet = construireConfig(true);
      const txt = JSON.stringify(complet, null, 2);
      const nom = (window.visionneuse?.configUrl || 'projet.json').split('/').pop().split('?')[0] || 'projet.json';
      $('#rg-json').value = txt;
      const dl = await window.claude?.use?.('downloads');
      if (dl) {   // page claude.ai : téléchargement accordé par la plateforme
        try { await dl.save({ filename: nom, data: txt }); $('#rg-statut').textContent = `« ${nom} » téléchargé.`; }
        catch { $('#rg-statut').textContent = 'Téléchargement refusé : copiez le texte ci-dessous.'; }
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
      a.download = nom;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      $('#rg-statut').textContent = `« ${nom} » téléchargé : remplacez le fichier du projet sur le serveur.`;
    } else if (b.id === 'rg-enregistrer') {
      const statut = $('#rg-statut');
      const art = await window.claude?.use?.('artifact');
      if (!art) { statut.textContent = 'Enregistrement direct indisponible ici : utilisez « Copier les réglages » et collez-les à Claude.'; return; }
      try {
        statut.textContent = 'Enregistrement…';
        let html = '';
        for (const u of ['index.html', './']) {
          const res = await fetch(u, { cache: 'no-store' });
          if (res.ok) { html = await res.text(); if (html.includes('id="rendu-enregistre"')) break; }
        }
        if (!html.includes('id="rendu-enregistre"')) throw new Error('page source introuvable');
        const json = JSON.stringify(rendu.exporter()).replace(/</g, '\\u003c');
        html = html.replace(/(<script type="application\/json" id="rendu-enregistre">)[\s\S]*?(<\/script>)/, `$1${json}$2`);
        try { localStorage.removeItem(CLE); localStorage.removeItem(cleProjet); } catch { /* */ }
        await art.publish(html);
        statut.textContent = 'Enregistré : la page se recharge avec ce rendu.';
      } catch (err) {
        const m = String(err?.message || err);
        statut.textContent = /not_writer|not_granted/.test(m) ? 'Vous n\u2019avez pas le droit de modifier cette page.'
          : /conflict/.test(m) ? 'La page a changé entre-temps : rechargez puis enregistrez à nouveau.'
          : `Échec de l\u2019enregistrement (${m}).`;
      }
    } else if (b.id === 'rg-publier') {
      const lien = config?.lienLecture || location.href.split('#')[0];
      $('#rg-json').value = `Lien à envoyer au client (lecture seule) :\n${lien}\n\nSur claude.ai : bouton Partager de la page > accès « Lecture » (ou lien public).\nLes visiteurs en lecture ne peuvent pas ouvrir les réglages, même avec #reglages.\nPensez à « 1. Enregistrer les réglages » avant de partager.`;
      try { await navigator.clipboard.writeText(lien); $('#rg-statut').textContent = 'Lien en lecture seule copié.'; }
      catch { $('#rg-statut').textContent = 'Lien ci-dessous (copie automatique refusée).'; }
    } else if (b.id === 'rg-defaut') {
      rendu.etat = structuredClone(RENDU_DEFAUT);
      await rendu.appliquer({});
      sauver(); remplir();
    } else if (b.id === 'rg-config') {
      try { localStorage.removeItem(cleProjet); localStorage.removeItem(CLE); } catch { /* */ }
      location.reload();
    }
  });

  // claude.ai : Enregistrer / Publier ; ailleurs : téléchargement du JSON
  const surClaude = !!window.claude?.use;
  for (const n of el.querySelectorAll('[data-claude]')) n.hidden = !surClaude;

  // ---- points d'intérêt : contenu, emplacement (clic ou flèches), vue caméra (clic sur le pivot) ----
  const V = window.visionneuse;
  let ptChoisi = config.points?.[0]?.id ?? null;
  let modeClic = null;   // 'placer' | 'pivot'
  const arrondi = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
  const pointCourant = () => config.points?.find((x) => x.id === ptChoisi);
  const statutPt = (t) => { $('#rg-pt-statut').textContent = t; };
  const porteur = new THREE.Object3D();
  stage.scene.add(porteur);
  const tcPt = new TransformControls(camera, canvas);
  tcPt.setSize(0.7);
  stage.scene.add(tcPt.getHelper());
  tcPt.addEventListener('dragging-changed', (e) => { controls.enabled = !e.value; if (!e.value) sauverPts(false); });
  const positionPastille = (id) => {
    const e = V?.pastilles?.get(id);
    if (!e) return null;
    return e.noeud ? e.noeud.getWorldPosition(new THREE.Vector3()).add(e.decalage) : e.point.clone();
  };
  tcPt.addEventListener('objectChange', () => {
    const p = pointCourant(), e = V?.pastilles?.get(ptChoisi);
    if (!p || !e) return;
    if (e.noeud) { e.decalage.copy(porteur.position).sub(e.noeud.getWorldPosition(new THREE.Vector3())); p.ancre.decalage = arrondi(e.decalage); }
    else { e.point.copy(porteur.position); p.ancre.point = arrondi(porteur.position); }
    remplirXyz(p);
  });
  function majGizmoPt() {
    const pos = ptChoisi && $('#rg-pt-fleches').checked ? positionPastille(ptChoisi) : null;
    if (pos) { porteur.position.copy(pos); tcPt.attach(porteur); } else tcPt.detach();
  }
  function remplirXyz(p) {
    const v = p.ancre.noeud ? (p.ancre.decalage ?? [0, 0, 0]) : (p.ancre.point ?? [0, 0, 0]);
    for (const i of el.querySelectorAll('[data-pt-xyz]')) if (document.activeElement !== i) i.value = (+v[+i.dataset.ptXyz]).toFixed(3);
    $('#rg-pt-ancre').textContent = p.ancre.noeud
      ? `Suit la pièce « ${p.ancre.noeud} » : X, Y, Z = décalage en m. « Placer d'un clic » le détache de la pièce.`
      : 'Position X, Y, Z en mètres (X le long du rang, Y en hauteur, Z en travers).';
  }
  function remplirPoints() {
    const sel = $('#rg-pt');
    sel.innerHTML = '';
    for (const p of config.points ?? []) {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = `${p.numero}. ${p.court || p.titre || p.id}`;
      sel.append(o);
    }
    if (!config.points?.some((x) => x.id === ptChoisi)) ptChoisi = config.points?.[0]?.id ?? null;
    sel.value = ptChoisi ?? '';
    const p = pointCourant();
    $('#rg-pt-detail').hidden = !p;
    for (const id of ['rg-pt-haut', 'rg-pt-bas', 'rg-pt-suppr']) $(`#${id}`).disabled = !p;
    if (!p) { tcPt.detach(); remplirVueMesures(); return; }
    for (const i of el.querySelectorAll('[data-pt]')) {
      if (document.activeElement === i) continue;
      const v = p[i.dataset.pt];
      i.value = i.dataset.pt === 'effets' ? (v ?? []).join(', ') : (v ?? (i.dataset.pt === 'etat' ? 'tous' : ''));
    }
    remplirXyz(p);
    // champs propres au projet (config.champsPoints : [{ cle, libelle, min, max, pas, defaut, aide }])
    const zone = $('#rg-pt-champs');
    zone.innerHTML = '';
    for (const c of config.champsPoints ?? []) {
      const herite = c.heriteDe ? c.heriteDe.split('.').reduce((o, k) => o?.[k], config) : undefined;
      const val = p[c.cle] ?? herite ?? c.defaut ?? '';
      const lab = document.createElement('label');   // même présentation que les curseurs du rendu
      lab.innerHTML = `<span></span> <input type="range" data-pt-num="${c.cle}" min="${c.min ?? 0}" max="${c.max ?? 1}" step="${c.pas ?? 0.01}"><input type="text" class="saisie" inputmode="decimal" data-pt-num="${c.cle}" aria-label="Valeur">`;
      lab.firstChild.textContent = c.libelle ?? c.cle;
      for (const i of lab.querySelectorAll('input')) i.value = val;
      zone.append(lab);
      if (c.aide) { const a = document.createElement('p'); a.className = 'aide'; a.textContent = c.aide; zone.append(a); }
    }
    const vs = $('#rg-pt-vue');
    vs.innerHTML = optionsVues('Aucune (la caméra ne bouge pas)');
    vs.value = p.vue && typeof p.vue === 'object' ? '__perso' : (p.vue ?? '');
    $('#rg-pt-bloquee').checked = !!p.vueBloquee;
    $('#rg-pt-bloquee').disabled = !p.vue;
    remplirVueMesures();
    const roles = Object.keys(config.roles ?? {}).map((r) => `surbrillance:${r}`);
    $('#rg-pt-effets').textContent = `Séparés par des virgules : vigneOpaque, solCoupe, ${Object.keys(V?.niveaux ?? {}).map((n) => `niveau:${n}`).join(', ')}${roles.length ? `, ${roles.join(', ')}` : ''}.`;
    majGizmoPt();
  }
  const optionsVues = (vide) => `<option value="">${vide}</option>`
    + Object.entries(config.vues ?? {}).map(([k, v]) => `<option value="${k}">Vue « ${v.libelle ?? k} »</option>`).join('')
    + '<option value="__perso">Vue propre (pivot cliqué)</option>';
  let toileEdit = 'ferme';
  const COULEURS_COMMUNES = ['couleur', 'etiquetteFond', 'etiquetteTexte', 'etiquetteBordure'];
  // vue des mesures : une par état de toile (vueMesures.vue = repliée, vueMesures.deploye.vue = déployée)
  function remplirVueMesures() {
    const base = config.vueMesures ?? {};
    for (const sel of el.querySelectorAll('.rg-vm-vue')) {
      const ouvert = sel.dataset.vm === 'ouvert';
      sel.innerHTML = optionsVues(ouvert ? 'Même vue que la toile repliée' : 'Aucune (la caméra reste où elle est)');
      const v = ouvert ? base.deploye?.vue : base.vue;
      sel.value = v && typeof v === 'object' ? '__perso' : (v ?? '');
    }
    $('#rg-vm-bloquee').checked = base.bloquee !== false;
    const d = $('#rg-vm-duree');
    d.value = base.duree ?? 2;
    if (document.activeElement !== d.nextElementSibling) d.nextElementSibling.value = (+d.value).toFixed(1);
  }
  function majVueMesures(modif, toile = 'ferme') {
    config.vueMesures = { vue: null, bloquee: true, ...(config.vueMesures ?? {}) };
    if (toile === 'ouvert') config.vueMesures.deploye = { ...(config.vueMesures.deploye ?? {}), ...modif };
    else Object.assign(config.vueMesures, modif);
    sauver();
    remplirVueMesures();
    if (V?.etat?.cotes) V.entrerMesures?.();
  }
  // met la toile dans l'état voulu et le mode Mesure en marche (pour cadrer ou prévisualiser)
  function preparerMesure(toile) {
    if (V?.toileDeployee?.() !== (toile === 'ouvert')) V?.deployer?.(toile === 'ouvert');
    if (!V?.etat?.cotes) document.querySelector('#cotes')?.click();
  }
  let toilePivot = 'ferme';
  function sauverPts(reconstruire = true) {
    if (reconstruire) V?.construirePoints?.();
    remplirPoints();
    sauver();
  }
  function choisirPoint(id) {
    ptChoisi = id;
    remplirPoints();
  }
  function modeCanvas(m) {
    modeClic = m;
    if (m === 'pivot' || m === 'pivotMesures') V?.bloquerCamera?.(false);   // cadrage libre avant le clic
    for (const b of el.querySelectorAll('.rg-vm-pivot')) b.classList.toggle('actif', m === 'pivotMesures' && b.dataset.vm === toilePivot);
    $('#rg-vm-statut').textContent = m === 'pivotMesures'
      ? `Toile ${toilePivot === 'ouvert' ? 'déployée' : 'repliée'} : cadre la vue, puis clique sur le modèle, ce point deviendra le pivot (Échap pour annuler).` : '';
    canvas.style.cursor = m ? 'crosshair' : '';
    $('#rg-pt-placer').classList.toggle('actif', m === 'placer');
    $('#rg-pt-pivot').classList.toggle('actif', m === 'pivot');
    statutPt(m === 'placer' ? 'Clique sur le modèle pour placer le point (Échap pour annuler).'
      : m === 'pivot' ? 'Clique sur le modèle : ce point deviendra le pivot de la caméra (Échap pour annuler).' : '');
  }
  // un clic (sans glisser) sur le modèle, hors pièces masquées
  const ray = new THREE.Raycaster();
  let appui = null;
  canvas.addEventListener('pointerdown', (e) => { appui = modeClic ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!modeClic || !appui || Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 5) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const visible = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const hit = ray.intersectObject(stage.root, true).find((h) => visible(h.object));
    if (!hit) { statutPt('Aucune pièce sous le clic : vise le modèle.'); return; }
    if (modeClic === 'pivotMesures') {
      modeCanvas(null);
      majVueMesures({ vue: { position: arrondi(camera.position), cible: arrondi(hit.point) } }, toilePivot);
      $('#rg-vm-statut').textContent = `Vue de la toile ${toilePivot === 'ouvert' ? 'déployée' : 'repliée'} enregistrée.`;
      return;
    }
    const p = pointCourant();
    if (!p) return;
    if (modeClic === 'placer') {
      p.ancre = { point: arrondi(hit.point) };
      modeCanvas(null);
      sauverPts();
      statutPt('Point placé. Ajuste avec les flèches ou les champs X, Y, Z.');
    } else {
      { const b = V?.vueBrute?.({ position: camera.position.clone(), cible: hit.point.clone() }) ?? { position: camera.position, cible: hit.point };
        p.vue = { position: arrondi(b.position), cible: arrondi(b.cible) }; }
      modeCanvas(null);
      sauverPts(false);
      V?.allerVue?.(p.vue, false, !!p.vueBloquee, 'point');
      statutPt('Vue enregistrée : pivot sur le point cliqué, caméra à sa position actuelle.');
    }
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modeClic) modeCanvas(null); });

  $('#rg-pt').addEventListener('change', (e) => { choisirPoint(e.target.value); V?.activerPoint?.(ptChoisi); });
  $('#rg-pt-fleches').addEventListener('change', majGizmoPt);
  el.addEventListener('input', (e) => {
    const i = e.target, p = pointCourant();
    if (!p) return;
    if (i.dataset.ptNum) {
      const c = (config.champsPoints ?? []).find((x) => x.cle === i.dataset.ptNum);
      const n = parseFloat(String(i.value).replace(',', '.'));
      if (!Number.isFinite(n)) return;
      const v = Math.min(c?.max ?? Infinity, Math.max(c?.min ?? -Infinity, n));
      p[i.dataset.ptNum] = v;
      if (V?.etat?.point !== p.id) V?.activerPoint?.(p.id);
      for (const j of el.querySelectorAll(`[data-pt-num="${i.dataset.ptNum}"]`)) if (j !== i) j.value = v;
      sauver();
      return;
    }
    if (i.dataset.pt) {
      if (i.dataset.pt === 'effets') p.effets = i.value.split(',').map((x) => x.trim()).filter(Boolean);
      else p[i.dataset.pt] = i.value;
      V?.construirePoints?.();
      const opt = [...$('#rg-pt').options].find((o) => o.value === p.id);
      if (opt) opt.textContent = `${p.numero}. ${p.court || p.titre || p.id}`;
      sauver();
    }
  });
  el.addEventListener('change', (e) => {
    const i = e.target, p = pointCourant();
    if (!p || i.dataset.ptXyz === undefined) return;
    const k = p.ancre.noeud ? 'decalage' : 'point';
    const v = parseFloat(String(i.value).replace(',', '.'));
    p.ancre[k] = [...(p.ancre[k] ?? [0, 0, 0])];
    if (!Number.isNaN(v)) p.ancre[k][+i.dataset.ptXyz] = v;
    sauverPts();
  });
  $('#rg-pt-vue').addEventListener('change', (e) => {
    const p = pointCourant();
    if (!p) return;
    if (e.target.value === '__perso') { if (!(p.vue && typeof p.vue === 'object')) modeCanvas('pivot'); return; }
    p.vue = e.target.value || null;
    sauverPts(false);
    if (p.vue) V?.allerVue?.(p.vue, false, !!p.vueBloquee, 'point');
  });
  $('#rg-pt-pivot').addEventListener('click', () => modeCanvas(modeClic === 'pivot' ? null : 'pivot'));
  $('#rg-pt-actuelle').addEventListener('click', () => {
    const p = pointCourant();
    if (!p) return;
    const b = V?.vueBrute?.({ position: camera.position.clone(), cible: controls.target.clone() }) ?? { position: camera.position, cible: controls.target };
    p.vue = { position: arrondi(b.position), cible: arrondi(b.cible) };
    sauverPts(false);
    if (V?.etat?.point !== p.id) V?.activerPoint?.(p.id);
    statutPt('Vue du point enregistrée : position et pivot actuels de la caméra.');
  });
  $('#rg-pt-bloquee').addEventListener('change', (e) => {
    const p = pointCourant();
    if (!p) return;
    p.vueBloquee = e.target.checked;
    sauverPts(false);
    if (p.vue && V?.etat?.point === p.id) V.allerVue(p.vue, false, p.vueBloquee, 'point');
  });
  // Mesures : réglages de la toile repliée (rendu.mesures) ou déployée (rendu.mesuresDeploye)
  function basculerToile(t, deployerVue = true) {
    toileEdit = t;
    for (const i of $('#rg-mesures').querySelectorAll('[data-k]')) {
      const cle = i.dataset.k.replace(/^mesures(Deploye)?\./, '');
      // couleurs du trait et des vignettes : communes aux deux états
      i.dataset.k = (t === 'ouvert' && !COULEURS_COMMUNES.includes(cle) ? 'mesuresDeploye.' : 'mesures.') + cle;
    }
    for (const b of $('#rg-mesures').querySelectorAll('[data-toile]')) b.setAttribute('aria-pressed', String(b.dataset.toile === t));
    $('#rg-toile-aide').textContent = t === 'ouvert'
      ? 'Réglages de la toile déployée. Une valeur non modifiée reprend celle de la toile repliée ; les couleurs du trait et des vignettes sont communes aux deux états.'
      : 'Réglages de la toile repliée. Ils servent aussi de base à la toile déployée.';
    $('#rg-toile-raz-bloc').hidden = t !== 'ouvert';
    remplir();
    remplirVueMesures();
    if (deployerVue && V?.deployer && V.toileDeployee?.() !== (t === 'ouvert')) V.deployer(t === 'ouvert');
  }
  for (const b of $('#rg-mesures').querySelectorAll('[data-toile]')) b.addEventListener('click', (e) => { e.preventDefault(); basculerToile(b.dataset.toile); });
  window.addEventListener('visionneuse:deploiement', (e) => { if ((e.detail ? 'ouvert' : 'ferme') !== toileEdit) basculerToile(e.detail ? 'ouvert' : 'ferme', false); });
  $('#rg-toile-raz').addEventListener('click', async (e) => {
    e.preventDefault();
    rendu.etat.mesuresDeploye = {};
    if (config.vueMesures?.deploye) delete config.vueMesures.deploye;
    await rendu.appliquer({});
    sauver(); remplir(); remplirVueMesures();
    if (V?.etat?.cotes) V.entrerMesures?.();
    $('#rg-statut').textContent = 'La toile déployée reprend les mesures de la toile repliée.';
  });
  basculerToile(V?.toileDeployee?.() ? 'ouvert' : 'ferme', false);

  for (const sel of el.querySelectorAll('.rg-vm-vue')) {
    sel.addEventListener('change', () => {
      const t = sel.dataset.vm;
      if (sel.value === '__perso') { toilePivot = t; preparerMesure(t); modeCanvas('pivotMesures'); return; }
      majVueMesures({ vue: sel.value || null }, t);
      preparerMesure(t);
    });
  }
  $('#rg-vm-bloquee').addEventListener('change', (e) => {
    majVueMesures({ bloquee: e.target.checked });
    if (config.vueMesures.deploye) delete config.vueMesures.deploye.bloquee;   // un seul réglage pour les deux vues
    sauver();
  });
  $('#rg-vm-duree').addEventListener('input', (e) => {
    config.vueMesures = { vue: null, bloquee: true, ...(config.vueMesures ?? {}), duree: +e.target.value };
    e.target.nextElementSibling.value = (+e.target.value).toFixed(1);
    sauver();
  });
  for (const b of el.querySelectorAll('.rg-vm-pivot')) {
    b.addEventListener('click', () => {
      if (modeClic === 'pivotMesures' && toilePivot === b.dataset.vm) { modeCanvas(null); return; }
      toilePivot = b.dataset.vm;
      preparerMesure(toilePivot);
      modeCanvas('pivotMesures');
    });
  }
  for (const b of el.querySelectorAll('.rg-vm-apercu')) {
    b.addEventListener('click', () => { preparerMesure(b.dataset.vm); V?.entrerMesures?.(); });
  }
  $('#rg-pt-placer').addEventListener('click', () => modeCanvas(modeClic === 'placer' ? null : 'placer'));
  $('#rg-pt-apercu').addEventListener('click', () => { const p = pointCourant(); if (p) V?.activerPoint?.(p.id); });
  $('#rg-pt-ajout').addEventListener('click', () => {
    config.points ??= [];
    const id = `point-${Date.now().toString(36)}`;
    config.points.push({ id, titre: 'Nouveau point', court: 'Nouveau', texte: '', etat: 'tous', effets: [], ancre: { point: arrondi(controls.target) }, vue: null });
    ptChoisi = id;
    sauverPts();
    modeCanvas('placer');
  });
  $('#rg-pt-suppr').addEventListener('click', () => {
    const i = config.points.findIndex((x) => x.id === ptChoisi);
    if (i < 0) return;
    config.points.splice(i, 1);
    ptChoisi = config.points[Math.min(i, config.points.length - 1)]?.id ?? null;
    sauverPts();
    statutPt('Point supprimé (Annuler pour le récupérer).');
  });
  for (const [id, d] of [['rg-pt-haut', -1], ['rg-pt-bas', 1]]) {
    $(`#${id}`).addEventListener('click', () => {
      const i = config.points.findIndex((x) => x.id === ptChoisi), j = i + d;
      if (i < 0 || j < 0 || j >= config.points.length) return;
      [config.points[i], config.points[j]] = [config.points[j], config.points[i]];
      sauverPts();
    });
  }
  // un clic sur une pastille dans la vue sélectionne aussi le point dans l'éditeur
  window.addEventListener('visionneuse:point', (e) => { if (e.detail && e.detail !== ptChoisi) choisirPoint(e.detail); });
  remplirPoints();

  // ---- adaptation au projet : sans toile animée ni végétation, ces réglages disparaissent ----
  {
    const aToile = (stage.clips?.length ?? 0) > 0 && config.animation?.bascule !== false;
    const aVigne = Object.keys(config.roles ?? {}).some((r) => /vigne/i.test(r));
    const cacher = (n) => { if (n) n.hidden = true; };
    if (!aToile) {
      cacher(el.querySelector('.segment-toile'));
      cacher($('#rg-toile-aide')); cacher($('#rg-toile-raz-bloc'));
      cacher(el.querySelector('.rg-vm-vue[data-vm="ouvert"]')?.closest('.vue-mesure'));
      const lab = el.querySelector('.rg-vm-vue[data-vm="ferme"]')?.closest('label');
      if (lab?.firstChild) lab.firstChild.textContent = 'Vue ';
      cacher(el.querySelector('[data-pt="etat"]')?.closest('label'));
      for (const a of el.querySelectorAll('#rg-mesures .aide')) if (/toile/i.test(a.textContent)) a.textContent = 'En quittant le mode Mesure, la caméra revient sur la vue d\'avant ; la durée règle ce mouvement.';
    }
    const aEffets = Object.keys(config.roles ?? {}).length || Object.keys(V?.niveaux ?? {}).length || (config.sousSol ?? []).length;
    if (!aEffets) { cacher(el.querySelector('[data-pt="effets"]')?.closest('label')); cacher($('#rg-pt-effets')); }
    if (!aVigne) {
      cacher(el.querySelector('[data-k="vigne.opacite"]')?.closest('fieldset'));
      cacher(el.querySelector('[data-k="mesures.opaciteVigne"]')?.closest('label'));
      const ph = el.querySelector('[data-pt="effets"]');
      if (ph) ph.placeholder = 'solCoupe, surbrillance:…';
      for (const a of el.querySelectorAll('.aide')) a.textContent = a.textContent.replace(/,? ?(et )?vigne/g, '').replace(/ le long du rang/g, '').replace(/ en travers du rang/g, '').replace(/ en travers/g, '');
    }
    // fond : la couleur n'apparaît que pour « Couleur unie »
    const majFond = () => { $('#rg-couleur-fond').hidden = lire('hdri.fond') !== 'couleur'; };
    majFond();
    el.querySelector('[data-k="hdri.fond"]').addEventListener('change', () => setTimeout(majFond, 0));
  }

  // ---- caméras propres au projet (config.vuesEditables : [{ id, libelle }] → config.vues[id]) ----
  {
    const liste = config.vuesEditables ?? [];
    const zone = $('#rg-cameras-liste');
    $('#rg-cameras').hidden = !liste.length;
    for (const c of liste) {
      const d = document.createElement('div');
      d.className = 'vue-mesure';
      d.innerHTML = `<p class="sous-titre"></p>
        <div class="boutons"><button class="principal" data-cam-def>Utiliser la vue actuelle</button><button data-cam-apercu>Aperçu</button></div>
        <label class="ligne">Figer <span><input type="checkbox" data-cam-fige> caméra immobile</span></label>
        ${(c.champs ?? []).map((ch) => `<label><span></span> <input type="range" data-cam-num="${ch.cle}" min="${ch.min ?? 0}" max="${ch.max ?? 1}" step="${ch.pas ?? 0.01}"><input type="text" class="saisie" inputmode="decimal" data-cam-num="${ch.cle}" aria-label="Valeur"></label>`).join('')}`;
      (c.champs ?? []).forEach((ch, n) => {
        const lab = d.querySelectorAll('label:not(.ligne)')[n];
        lab.firstChild.textContent = ch.libelle ?? ch.cle;
        for (const i of lab.querySelectorAll('input')) i.value = config.vues?.[c.id]?.[ch.cle] ?? ch.defaut ?? '';
      });
      d.addEventListener('input', (e) => {
        const i = e.target, cle = i.dataset?.camNum;
        if (!cle) return;
        const ch = c.champs.find((x) => x.cle === cle);
        const n = parseFloat(String(i.value).replace(',', '.'));
        if (!Number.isFinite(n)) return;
        const val = Math.min(ch.max ?? Infinity, Math.max(ch.min ?? -Infinity, n));
        config.vues ??= {};
        config.vues[c.id] = { ...(config.vues[c.id] ?? {}), [cle]: val };
        if (c.id === config.vueInitiale && V?.etat?.point) V?.activerPoint?.(null);   // la vue standard se voit sans point ouvert
        for (const j of d.querySelectorAll(`[data-cam-num="${cle}"]`)) if (j !== i) j.value = val;
        sauver();
      });
      d.querySelector('.sous-titre').textContent = c.libelle ?? c.id;
      const fige = d.querySelector('[data-cam-fige]');
      fige.checked = config.vues?.[c.id]?.bloquee === true;
      d.querySelector('[data-cam-def]').addEventListener('click', () => {
        const b = V?.vueBrute?.({ position: camera.position.clone(), cible: controls.target.clone() }) ?? { position: camera.position, cible: controls.target };
        config.vues ??= {};
        config.vues[c.id] = { ...(config.vues[c.id] ?? {}), libelle: config.vues[c.id]?.libelle ?? c.libelle ?? c.id, position: arrondi(b.position), cible: arrondi(b.cible) };
        sauver();
        $('#rg-cameras-statut').textContent = `« ${c.libelle ?? c.id} » : vue enregistrée.`;
        window.dispatchEvent(new CustomEvent('visionneuse:vues', { detail: c.id }));
      });
      d.querySelector('[data-cam-apercu]').addEventListener('click', () => V?.allerVue?.(c.id, false, false, 'apercu'));
      fige.addEventListener('change', () => {
        config.vues ??= {};
        config.vues[c.id] = { ...(config.vues[c.id] ?? {}), bloquee: fige.checked };
        sauver();
        $('#rg-cameras-statut').textContent = fige.checked ? 'Caméra figée pendant cette séquence.' : 'Caméra libre pendant cette séquence.';
      });
      zone.append(d);
    }
  }

  // ---- bandeau : logo (image intégrée en data:), taille, textes ----
  {
    config.marque ??= {};
    const M = config.marque;
    const logoDom = document.querySelector('#marque-logo'), sep = document.querySelector('.marque .separateur');
    const relatifAuJson = (c) => (c && !String(c).startsWith('data:') && V?.configUrl ? new URL(c, V.configUrl).href : c);
    function appliquerMarque() {
      const src = relatifAuJson(M.logo);
      $('#rg-logo-img').src = src || '';
      if (logoDom) {
        if (src) { logoDom.src = src; logoDom.hidden = false; sep?.removeAttribute('hidden'); } else { logoDom.hidden = true; sep?.setAttribute('hidden', ''); }
        if (+M.tailleLogo) logoDom.style.height = `${+M.tailleLogo}px`; else logoDom.style.removeProperty('height');
      }
      const ch = document.querySelector('#chargement-logo'); if (ch && src) ch.src = src;
      document.querySelector('#marque-nom').textContent = M.nom ?? '';
      document.querySelector('#marque-sous-titre').textContent = M.sousTitre ?? '';
      document.querySelector('.marque').hidden = !src && !M.nom;
    }
    const taille = $('#rg-logo-taille');
    const tailleActuelle = () => +M.tailleLogo || Math.round(logoDom?.getBoundingClientRect().height || 34);
    taille.value = tailleActuelle(); afficher(taille, taille.value);
    taille.addEventListener('input', () => { M.tailleLogo = +taille.value; appliquerMarque(); sauver(); });
    $('#rg-marque-nom').value = M.nom ?? '';
    $('#rg-marque-sous-titre').value = M.sousTitre ?? '';
    $('#rg-marque-nom').addEventListener('input', (e) => { M.nom = e.target.value; appliquerMarque(); sauver(); });
    $('#rg-marque-sous-titre').addEventListener('input', (e) => { M.sousTitre = e.target.value; appliquerMarque(); sauver(); });
    $('#rg-logo-choisir').addEventListener('click', () => $('#rg-logo-fichier').click());
    $('#rg-logo-retirer').addEventListener('click', () => { M.logo = ''; appliquerMarque(); sauver(); });
    $('#rg-logo-fichier').addEventListener('change', async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const lire = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
      let url = await lire(f);
      if (f.type !== 'image/svg+xml') {   // image matricielle : réduite à 600 px de haut au plus, en PNG
        const img = new Image(); img.src = url; await img.decode();
        const k = Math.min(1, 600 / img.naturalHeight), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        url = c.toDataURL('image/png');
      }
      M.logo = url; appliquerMarque(); sauver();
      e.target.value = '';
    });
    appliquerMarque();
  }

  remplir();
  hist.pile = [instantane()]; hist.i = 0; majHisto();
}
