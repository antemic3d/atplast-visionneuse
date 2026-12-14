# Référence du fichier de configuration (`projet.json`)

Le JSON décrit tout ce que la visionneuse affiche. Seul `modele` est obligatoire ; chaque
bloc absent masque la fonction correspondante (pas de points clés : pas de barre en bas ;
pas de cotes : pas de bouton Dimensions ; pas d'animation : pas de bascule).

Ouvert dans VS Code, le fichier est vérifié pendant la saisie grâce à la ligne
`"$schema": "../../docs/config.schema.json"`. Adapter ce chemin si le projet est déplacé.

Unités : mètres. Repère : Y vers le haut, celui de la scène Blender exportée en glTF
(X Blender = X, Z Blender = −Y three.js, Y Blender = Z three.js).

## Fichiers et marque

| Champ | Exemple | Rôle |
| --- | --- | --- |
| `modele` | `"canopee.glb"` | Modèle, relatif au JSON |
| `theme` | `"theme.css"` | Feuille de style du projet, relative au JSON |
| `marque.logo` | `"logo.png"` | Logo en haut à gauche et à l'écran de chargement |
| `marque.nom` | `"Canopée"` | Nom du produit |
| `marque.sousTitre` | `"Protection multi-aléas des vignes"` | Ligne sous le nom |
| `marque.nomEntreprise` | `"Bienesis"` | Texte alternatif du logo |
| `marque.titrePage` | `"Bienesis · Canopée"` | Titre de l'onglet |
| `marque.aideGeste` | `false` | Masque « Glissez pour tourner… » |
| `reglagesAutorises` | `false` | Bloque le panneau `#reglages` (toujours `false` chez le client) |

## Thème (`theme.css`)

Ne redéfinir que des variables :

```css
:root {
  --accent: #156d42;        /* boutons actifs, repères, bascule */
  --accent-texte: #ffffff;  /* texte posé sur l'accent */
  --fond-scene: radial-gradient(120% 90% at 50% 0%, #eef3f4, #d9e0d6);
  --police: "Ma police", "Helvetica Neue", Arial, sans-serif;  /* facultatif */
}
```

Une police propre au client se déclare avec `@font-face` dans le même fichier, ses fichiers
étant posés à côté.

## Animation

```json
"animation": { "clip": "Scene", "sens": "fermeture", "etatInitial": "ferme",
               "libelles": { "ferme": "Replié", "ouvert": "Déployé" }, "vitesse": 1 }
```

`sens` décrit ce que montre le clip du début à la fin : la visionneuse le joue dans un sens ou
dans l'autre selon la bascule.

## Points clés

```json
{
  "id": "ancrage", "numero": 4, "court": "Ancrage",
  "titre": "Ancrage réversible", "sousTitre": "", "texte": "…",
  "ancre": { "point": [0.12, 0.02, 0.12] },
  "effets": ["solCoupe", "surbrillance:ancrage"],
  "vue": "ancrage", "etat": "tous"
}
```

- `ancre` : soit `point` (coordonnées fixes), soit `noeud` (nom d'objet Blender) plus un
  `decalage`, pour que le repère suive une pièce animée.
- `effets` :
  - `niveau:<id>` affiche un repère de hauteur ;
  - `surbrillance:<rôle>` colore les pièces d'un rôle ;
  - `vigneOpaque` rend la végétation opaque (elle est translucide sinon) ;
  - `solCoupe` affiche le sol en coupe et les objets de `sousSol`.
- `vue` : clé de `vues` vers laquelle la caméra se déplace, ou vue propre au point
  `{ "position": [x, y, z], "cible": [x, y, z] }` (la cible est le pivot de la caméra), ou `null` (la caméra ne bouge pas).
  Les points sont numérotés dans l'ordre de la liste.
- `vueBloquee` : `true` fige la caméra sur la vue du point (ni rotation, ni déplacement, ni zoom) ;
  elle redevient libre à la fermeture du point, au choix d'une autre vue ou à la réinitialisation.

`apercu` : image (JPEG) affichée floutée derrière l'écran de chargement, chemin relatif au JSON. Dans
l'éditeur, « Utiliser cette vue comme image de chargement » (section Démo client) capture la vue actuelle,
l'envoie sur GitHub et republie les JSON.

Ambiances (`variantes`) : chaque ambiance ne porte que la colorimétrie (`toneMapping`, `exposition`,
`saturation`, `contraste`, `luminosite`, `nettete`, `grain`), l'environnement (`hdri`) et les `lumieres`.
Mesures, repères, points d'intérêt et vigne viennent toujours de `rendu`, communs à toutes les ambiances.

`vueMesures` règle le mode Mesure : `{ "vue": "face", "bloquee": true }`. `vue` est un nom de `vues`, une vue
`{ position, cible }` ou `null` (la caméra reste où elle est) ; `bloquee` vaut `true` par défaut, donc la
caméra est figée dès qu'on clique sur Mesure. Une vue de `vues` peut aussi porter `"bloquee": true`.

Dans l'éditeur, la section « Points d'intérêt : contenu, emplacement, vue » permet de créer, supprimer et
réordonner les points, de modifier leurs textes, de les placer d'un clic sur le modèle (ou avec les flèches
de déplacement ou les champs X, Y, Z) et de définir leur vue : cadrer à la souris, « Définir la vue :
cliquer le pivot », puis cliquer sur le modèle.
- `etat: "ouvert"` : le point n'apparaît qu'ouvert ; le choisir ouvre le produit.

## Rôles, matériaux, masques

- `roles` : nom de rôle → liste de noms d'objets Blender (exacts, ceux de l'Outliner). L'add-on
  « Configurateur three.js » peut les poser directement dans le GLB : ils s'ajoutent à cette liste.
- `materiaux` : par nom de matériau Blender, `couleur`, `metal`, `rugosite`, `decoupe`
  (feuillage net) et `opaque` (ignorer la transparence de la texture).
- `masques` : objets toujours cachés. `sousSol` : objets visibles seulement avec `solCoupe`.
- `surbrillance` : rôle → couleur.

## Hauteurs, cotes, vues

- `niveaux` : chaque clé crée un bouton d'outil et un rectangle vertical entre le sol et
  `hauteur`, sur l'`etendue` (en X) donnée.
  Champs : `libelle`, `couleur`, `couleurTrait`, `opacite`, `libelleEnDessous`. Une cote de hauteur
  (sol → niveau, en cm) s'affiche avec le repère, dans le style des mesures.
- `cotes.ferme` / `cotes.ouvert` : liste de `{ "texte": "32 cm", "de": [x,y,z], "a": [x,y,z] }`.
- `vues` : `{ "libelle", "position", "cible" }` ou `{ "libelle", "cibleNoeud", "decalage" }`.
  `barreVues` donne la liste du menu Points de vue, `vueInitiale` la vue d'arrivée.

## Ambiances et publication

- `variantes` : liste `{ "id", "nom", "rendu" }` ; `varianteActive` : id affichée à l'ouverture.
  À partir de deux ambiances, un menu (bouton soleil) les propose au visiteur.
- `publication` (version édition seulement) : `{ "depot": "compte/depot", "branche": "main",
  "client": "chemin/du/json/client", "edition": "chemin/du/json/edition" }`. Le bouton « Enregistrer
  sur la démo client » y écrit les deux fichiers via l'API GitHub.
- `export` (version édition seulement) : valeurs remises dans le JSON client (`modele`, `theme`,
  `logo`, `reglagesAutorises`).

## Rendu (produit par le panneau de réglages)

```json
"rendu": {
  "toneMapping": "ACESFilmic", "exposition": 0.75, "saturation": 1.48, "contraste": 0.85, "luminosite": 0.97,
  "nettete": 0.3, "grain": 0.04,
  "vigne": { "opacite": 1 },
  "points": { "fond": "#ffffff", "texte": "#000000", "bordure": null, "police": "Geist" },
  "mesures": { "epaisseur": 0.006, "ecartementX": 0, "ecartementY": 0, "ecartementZ": 0, "couleur": "#1d1d1b", "opaciteVigne": 0.12,
               "etiquetteFond": "#1d1d1b", "etiquetteTexte": "#ffffff", "etiquetteBordure": "#1d1d1b", "etiquettePolice": "Geist" },
  "hdri": { "nom": "sunset", "intensite": 0.98, "rotation": 269, "fond": "ciel", "flou": 0.51 },
  "lumieres": [ { "id": "soleil", "nom": "Soleil", "type": "soleil", "couleur": "#ffffff",
                  "intensite": 1.6, "position": [-3, 6, 4], "ombre": true } ]
}
```

Couleurs : toutes les couleurs de `rendu` acceptent `#RRGGBB` ou `#RRGGBBAA`, où les deux derniers
chiffres donnent l'opacité (`#e6394680` = rouge à 50 %). Dans l'éditeur, chaque couleur a un champ
hexadécimal (`#abc`, `#aabbcc` ou `#aabbccdd`, le `#` est facultatif) et un curseur d'opacité.
Exception : les lumières n'ont pas d'opacité ; un code à 8 chiffres y est lu sur ses 6 premiers.
Pour le rectangle d'un repère, l'opacité de la couleur se multiplie avec `opacitePlan`.

HDRI disponibles :
- `studio` ;
- en 1K : `spruit` (prairie au lever du soleil), `quarry` (carrière) ;
- en 512 px : `forest`, `park`, `sky`, `sunrise`, `dawn`, `sunset`.

`nettete` (0 à 1) accentue les contours, `grain` (0 à 0.2) ajoute un grain d'image animé,
comme les filtres de Sketchfab. À 0, ils sont désactivés et ne coûtent rien ; actifs, ils ajoutent
une passe plein écran.

`points` règle l'aspect des repères 3D et de leurs étiquettes (`fond`, `texte`, `bordure` ; `null` = couleur du thème ; `police`, `taille` du texte des étiquettes en px). Le point actif garde la couleur du thème.

`vigne.opacite` est l'opacité de la végétation hors mesures (1 = opaque).

`mesures` règle le mode Dimensions :
- `epaisseur` des traits (en m, 0.006 = 6 mm) et leur `couleur` ;
- `ecartementX`, `ecartementY`, `ecartementZ` (en m) : éloignent chaque cote du produit sur chaque axe perpendiculaire à son trait (négatif : la rapprochent) ;
- `longueurX/Y/Z`, `largeurX/Y/Z`, `hauteurX/Y/Z` (en m) : décalage propre à chaque famille de traits, ajouté à l'écartement. La famille se déduit de l'axe du trait (X = longueur, Z = largeur, Y = hauteur) ; une cote peut la forcer avec `"famille"` dans `cotes` ;
- `<famille>EtiquetteX/Y/Z` (ex. `hauteurEtiquetteY`, en m) : déplacent les vignettes de texte de chaque famille sans bouger les traits ;
- `etiquetteTaille` : taille du texte des vignettes (px, 12.5 par défaut) ;
- `opaciteVigne`, l'opacité de la végétation tant que les cotes sont affichées ;
- l'aspect des vignettes de cote : `etiquetteFond`, `etiquetteTexte`, `etiquetteBordure` et `etiquettePolice` (Geist, Helvetica, Arial, Georgia, Système, Mono).

`mesuresDeploye` règle les mesures de la toile déployée : mêmes clés que `mesures`, en ne gardant que les
valeurs qui changent (ex. `{ "hauteurY": 0.3, "largeurX": 0.1 }`) ; les autres reprennent `mesures`. Les couleurs
(`couleur`, `etiquetteFond`, `etiquetteTexte`, `etiquetteBordure`) sont communes aux deux états : elles ne se
règlent que dans `mesures` (une ancienne valeur dans `mesuresDeploye` y est reportée au chargement).
Dans l'éditeur, le sélecteur « Toile : Repliée / Déployée » de la section Mesures bascule les champs et la
toile. `vueMesures.deploye` (`{ vue }`) donne une vue propre à la toile déployée : en mode Mesure, déployer
ou replier la toile déplace la caméra d'une vue à l'autre (« Vues des mesures » dans l'éditeur, une ligne par état). `vueMesures.duree` (s, 2 par défaut) règle ce
mouvement, adouci au départ et à l'arrivée ; en quittant Mesure, la caméra revient sur la vue d'avant le clic.

`niveaux.<id>` règle chaque repère de hauteur (ids de `config.niveaux`, ex. `rognage`, `palissage`).
Une clé absente reprend la valeur de la config :
- trait et rectangle : `couleurTrait`, `epaisseurTrait` (m), `longueur` (m), `ligneX/Y/Z` (décalage depuis le centre du rang, m), `couleurPlan`, `opacitePlan` ;
- libellé du repère : `libelleX/Y/Z` (décalage, m), `libelleTaille` (px, 13 par défaut), `libelleFond`, `libelleTexte`, `libelleBordure`, `libellePolice` ;
- cote de hauteur : `coteEtiquetteX/Y/Z` (position de sa vignette, m), `coteEtiquetteTaille` (px, 12.5), `coteEtiquetteFond`, `coteEtiquetteTexte`, `coteEtiquetteBordure`, `coteEtiquettePolice` : propres à chaque repère, indépendants des mesures (`null` explicite = reprendre la valeur des mesures), `coteCouleur` et `coteEpaisseur` (propres au repère ; `null` = ceux des mesures), `coteX` (depuis le début du rang, m), `coteY`, `coteZ`.

```json
"niveaux": { "rognage": { "couleurTrait": "#7fa95a", "epaisseurTrait": 0.02, "ligneZ": 0.1, "coteX": 0.4, "coteZ": -0.3 } }
```

Types de lumière : `soleil`, `ponctuelle`, `spot` (avec `angle` en degrés).

## Module propre au projet (`module`)

`"module": "tunnel.js"` (chemin relatif au JSON, même site que la visionneuse) charge un module JavaScript
après la mise en place de la scène et avant le premier cadrage. Le module exporte `demarrer(api)` ; `api` contient
`THREE`, `stage`, `scene`, `renderer`, `rendu`, `camera`, `controls`, `canvas`, `calque`, `config`, `parNom`,
`maillages`, `pastilles`, `etat`, `appliquerEtat`, `activerPoint`, `allerVue`, `bloquerCamera`, `verrou`,
`projeter`, `relatif`, plus deux crochets :

- `surImage(f)` : `f(dt)` est appelée à chaque image, avant le rendu ;
- `transformerVue(f)` : `f({ position, cible }, id)` recale une vue au moment du vol de caméra, sans modifier `config.vues`
  (utile quand le produit change de taille).

Dans la version d'édition, `export.module` donne le chemin du module dans le JSON client.
Exemple complet : `projets/tunnel-rfid/` (CIPAM, tunnel de lecture RFID à dimensions réglables).

`"version": "3"` est ajouté à l'adresse du module et du thème (`?v=3`) : changer cette valeur à chaque mise à jour du
module ou du thème, sinon un navigateur peut garder l'ancien script en cache alors que le JSON, lui, est relu.

`"champsPoints": [{ "cle": "opaciteCarcasse", "libelle": "…", "min": 0, "max": 1, "pas": 0.01, "defaut": 1 }]` ajoute à
chaque point, dans l'éditeur, un curseur qui écrit `points[i].<cle>` ; le module du projet lit cette valeur.

`"vuesEditables": [{ "id": "lecture", "libelle": "Caméra de la lecture" }]` ajoute à l'éditeur une section « Caméras du
projet » : « Utiliser la vue actuelle » écrit `vues.<id>.position/cible` (ramenées à la taille de départ si le module
recale les vues), « Figer » écrit `vues.<id>.bloquee`. Le module du projet utilise ces vues.

Fond : `rendu.hdri.fond` accepte `"ciel"` (dégradé du thème), `"couleur"` (teinte `rendu.couleurFond`) ou `"hdri"`.
L'éditeur masque les réglages de toile quand le GLB n'a pas d'animation, et ceux de la vigne quand aucun rôle « vigne… » n'existe.

Une entrée de `vuesEditables` peut porter `"champs": [{ "cle", "libelle", "min", "max", "pas", "defaut" }]` : des curseurs
sous la caméra, écrits dans `vues.<id>.<cle>` (tunnel RFID : `vues.lecture.opacitePanneaux`, opacité de la paroi côté caméra).
Quand l'éditeur reprend un brouillon, les champs absents du brouillon sont repris du JSON.
