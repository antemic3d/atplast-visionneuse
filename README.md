# AT-PLAST — visionneuse 3D de la gamme de lavage

Visionneuse web (three.js r186) de la gamme AT-PLAST, à intégrer en iframe sur at-plast.com.
Moteur « visionneuse-3d » d'ANTEMIC (copie identique à celle des projets CIPAM et Sky Desk), habillé à la charte des fiches AT-PLAST.
Dépôt indépendant : il ne partage ni fichiers ni jeton avec les autres visionneuses.

Le visiteur peut :
- choisir une gamme par rubrique : panier 410 (et ses accessoires), panier 300, panier EURO 600 × 400 (et ses accessoires), plateaux MODUL,
  plateau horloger. La gamme choisie est mise en surbrillance ; les accessoires du 410 ne sont proposés que dans la rubrique Panier 410 ;
- composer sa configuration : maille, hauteur EURO, plateau ATP, grille ou croisillons, couvercle, ajusteur, rehausse, TraçaFIX, nombre de plateaux ;
- lancer la démonstration de chaque rubrique (bouton Démo) : montage pas à pas de la configuration, gerbage, insert MODUL verrouillé en 1/8 de tour ;
- arrêter ou relancer la rotation du podium ;
- lancer le cycle de lavage de la configuration affichée, à l'identique : lecture de l'étiquette (TraçaFIX, logement EURO, repère MODUL ;
  saisie opérateur s'il n'y en a pas), chargement, lavage avec rotation complète si la charge est fermée (couvercle, MODUL) ou oscillation sinon,
  soufflage et égouttage, dépose robotisée des plateaux MODUL.

| Dossier | Contenu |
| --- | --- |
| `visionneuse/` | Moteur ANTEMIC : à poser tel quel |
| `projets/atplast/` | `atplast.glb` (exporté de Blender), `atplast.json` (catalogue, vues, rendu), module `atplast.js`, `theme.css`, `fonts/` |
| `docs/` | Référence de la configuration du moteur |

## Adresse

`<site>/visionneuse/?projet=../projets/atplast/atplast.json` — options : `&embed=1` (sans marque, page hôte qui l'affiche),
`&rubrique=<id>` puis une option par paramètre, par exemple `&rubrique=p410&maille=4x4&couvercle=1&plateau=atp13` (ids dans `atplast.json`). Exemple complet : `exemple-iframe.html`.

```html
<iframe src="https://<site>/visionneuse/?projet=../projets/atplast/atplast.json&embed=1"
        title="Visionneuse 3D AT-PLAST" allow="fullscreen" loading="lazy"
        style="width:100%;aspect-ratio:16/9;border:0;border-radius:14px"></iframe>
```

## Mise en ligne sur GitHub Pages (dépôt propre au client)

1. Créer le dépôt (ex. `antemic3d/atplast-visionneuse`, public pour GitHub Pages gratuit).
2. Pousser ce dossier à la racine de la branche `main` :
   ```
   git init -b main && git add . && git commit -m "Visionneuse AT-PLAST v1"
   git remote add origin https://github.com/antemic3d/atplast-visionneuse.git && git push -u origin main
   ```
3. Settings > Pages : source « Deploy from a branch », `main`, dossier `/ (root)`.
4. Jeton à grain fin limité à ce seul dépôt (Contents : lecture et écriture) pour que l'éditeur publie ; le client n'en a pas besoin.
   Version d'édition : `visionneuse/?projet=../projets/atplast-edition-728ed6/atplast.json#reglages` (le bouton « Enregistrer sur la démo client » écrit les deux JSON).
5. Adresse : `https://antemic3d.github.io/atplast-visionneuse/visionneuse/?projet=../projets/atplast/atplast.json`

## Modifier

- Rubriques, options, atouts, repères (`reperes` : point `a` en mètres dans le repère Blender du panier, décalage écran `dx`, `dy` en px) : `atplast.json`, bloc `atplast.rubriques`.
  Une option peut dépendre d'une autre (`siPas`). Les assemblages (position des accessoires) sont dans `atplast.js`, fonction `assembler`.
- Modèle : relancer `scripts/construire_film.py` puis `scripts/atp_export_glb.py` dans Blender (dossier projet `atplast/`), copier `export/atplast.glb` ici.
- Après modification de `atplast.js`, `theme.css` ou du GLB : augmenter `"version"` dans le JSON (cache navigateur).

## API iframe (postMessage)

Reçus : `{type:'rubrique', id, configuration?}`, `{type:'configuration', valeurs}`, `{type:'demo'}`, `{type:'cycle'}`, `{type:'rotation', valeur}`, `{type:'arreter'}`.
Émis à chaque changement : `{source:'visionneuse', type:'atplast', rubrique, configuration, mode, etape}`.

## Tester en local

`python -m http.server 8000` dans ce dossier, puis http://localhost:8000.

## Licences

three.js r186 (MIT), polices Barlow Semi Condensed et Geist (SIL OFL). Moteur, module et modèles 3D : ANTEMIC.
Noms et caractéristiques des produits : AT-PLAST (at-plast.com), pour démonstration commerciale.
