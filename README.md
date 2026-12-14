# AT-PLAST — visionneuse 3D de la gamme de lavage

Visionneuse web (three.js r186) de la gamme AT-PLAST, à intégrer en iframe sur at-plast.com.
Moteur « visionneuse-3d » d'ANTEMIC (copie identique à celle des projets CIPAM et Sky Desk), habillé à la charte des fiches AT-PLAST.
Dépôt indépendant : il ne partage ni fichiers ni jeton avec les autres visionneuses.

Le visiteur peut :
- parcourir la gamme par famille (paniers 410 et 300, accessoires 410, gamme EURO 600 × 400, plateaux MODUL, plateau horloger, TraçaFIX),
  changer de maille, lire la fiche (dimensions, atouts relevés sur le site et les fiches 2024) et les repères annotés sur le modèle ;
- lancer la démonstration du produit : anses relevées et gerbage, couvercle et gerbage sur 3 niveaux, plateaux garnis dans le panier,
  assemblage EURO (ajusteur, grille, rehausse, couvercle), insert MODUL clipsé puis verrouillé en 1/8 de tour, plateaux horlogers empilés, pose du TraçaFIX ;
- lancer le cycle de lavage du produit sur la ligne : lecture de l'étiquette code-barres (écran du poste), chargement, lavage avec rotation
  du berceau et aspersion (vue en coupe), soufflage et égouttage, dépose robotisée pour les plateaux MODUL autoporteurs.

| Dossier | Contenu |
| --- | --- |
| `visionneuse/` | Moteur ANTEMIC : à poser tel quel |
| `projets/atplast/` | `atplast.glb` (exporté de Blender), `atplast.json` (catalogue, vues, rendu), module `atplast.js`, `theme.css`, `fonts/` |
| `docs/` | Référence de la configuration du moteur |

## Adresse

`<site>/visionneuse/?projet=../projets/atplast/atplast.json` — options : `&embed=1` (sans marque, page hôte qui l'affiche),
`&produit=<id>` et `&variante=<id>` (produit d'arrivée, ids dans `atplast.json`). Exemple complet : `exemple-iframe.html`.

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

- Textes, atouts, repères (`reperes` : point `a` en mètres dans le repère Blender du produit, décalage écran `dx`, `dy` en px), variantes : `atplast.json`, bloc `atplast.produits`.
- Modèle : relancer `scripts/construire_film.py` puis `scripts/atp_export_glb.py` dans Blender (dossier projet `atplast/`), copier `export/atplast.glb` ici.
- Après modification de `atplast.js`, `theme.css` ou du GLB : augmenter `"version"` dans le JSON (cache navigateur).

## API iframe (postMessage)

Reçus : `{type:'produit', id, variante}`, `{type:'demo'}`, `{type:'cycle'}`, `{type:'arreter'}`.
Émis à chaque changement : `{source:'visionneuse', type:'atplast', produit, variante, mode, etape}`.

## Tester en local

`python -m http.server 8000` dans ce dossier, puis http://localhost:8000.

## Licences

three.js r186 (MIT), polices Barlow Semi Condensed et Geist (SIL OFL). Moteur, module et modèles 3D : ANTEMIC.
Noms et caractéristiques des produits : AT-PLAST (at-plast.com), pour démonstration commerciale.
