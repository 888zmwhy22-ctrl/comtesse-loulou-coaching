# Comtesse Loulou Coaching

Application web (PWA) de suivi de musculation, installable sur l'écran d'accueil d'un iPhone.

- Données 100 % locales (IndexedDB), aucun serveur, aucun compte, aucune analytics.
- Fonctionne hors ligne.
- Sauvegarde et restauration complètes en un fichier JSON.

## Développement

```bash
npm install
npm run dev     # serveur local
npm test        # tests des règles de calcul
npm run build   # version de production dans dist/
```

Publication automatique sur GitHub Pages à chaque push sur `main`.

## Échanges avec le coach

**Règles du coach** (Programmes → Coach → Importer), Excel ou JSON :

- Excel : feuille `Cibles` (colonnes Muscle, Min, Max, Pourquoi) et feuille facultative `Réglages`
  (colonnes Paramètre, Valeur : Fréquence min, Seuil stagnation, Coefficient principal / secondaire / tertiaire / stabilisateur).
- JSON : `{ "cibles": { "pecs": [12, 15] }, "frequenceMin": 2, "seuilStagnation": 3, "coefficients": { "principal": 1 }, "justifications": { "pecs": "…" } }`

Muscles acceptés : identifiant ou nom (Pecs, Épaules latérales, Épaules arrière, Triceps, Dorsaux, Haut du dos et trapèzes,
Biceps, Abdos, Quadriceps, Ischios, Fessiers, Mollets). Une cible absente du fichier reste inchangée.

**Envoyer au coach** : classeur Excel avec les feuilles Séries (une ligne par série), Séances, Volume (par semaine,
face aux cibles en vigueur), Natation, Course, Mesures, Gênes.
