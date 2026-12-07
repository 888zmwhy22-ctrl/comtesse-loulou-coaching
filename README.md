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

**Envoyer au coach** : classeur Excel avec les feuilles Séries (une ligne par série), Catalogue, Séances, Volume
(par semaine, face aux cibles en vigueur), Natation, Course, Mesures, Gênes.

Feuille `Catalogue` : ID, Nom, Groupe, Matériel, Marque, Type de charge, Unilatéral, Pas de charge, Muscle principal,
Secondaires, Tertiaires, Stabilisateurs, Alias, Créé dans l'app.

**Programme Excel** (Programmes → Importer) : une ligne par exercice. Colonnes Programme, Séance, Ordre, Exercice,
Muscle principal, Muscles secondaires, Muscles tertiaires, Stabilisateurs, Type de charge, Séries, Reps min, Reps max,
Poids cible (kg), Repos (s), Superset, Note, et `ID exercice` (facultative).

## Identifiants des exercices

- Chaque exercice a un identifiant (`id`) unique et permanent : il ne change jamais, même si l'exercice est renommé.
- Un exercice créé à la main reçoit un identifiant tiré du nom avec un court suffixe aléatoire (`butterfly-machine-k7pq`)
  et la mention « créé dans l'app ». Elle n'est retirée que si un programme importé cite l'exercice par son
  `ID exercice`, ou si on le valide depuis sa fiche (bouton « Valider les muscles »). Un import qui ne contient pas
  l'exercice ne la retire pas.
- À l'import d'un programme, chaque exercice est retrouvé dans cet ordre : par `ID exercice`, puis par nom exact
  (sans tenir compte des accents ni des majuscules), puis par alias, sinon l'app demande d'associer ou de créer.
  Une association manuelle enregistre le nom importé comme alias de l'exercice.
- Le coach reprend les identifiants de la feuille Catalogue du dernier export ; pour un nouvel exercice, il laisse
  l'ID vide et écrit « Nouveau » dans la note.

## Chrono de repos

- Pastille toujours visible au-dessus de la barre du bas (dans la barre elle-même en séance) : temps en m:ss et
  pause / lecture. La toucher ouvre le chrono plein écran (Pause/Reprendre, Réinitialiser, Relancer ; glisser vers
  le bas pour refermer).
- En séance, le repos démarre à la validation d'une série avec la durée conseillée ; à la fin, son et flash, puis
  le chrono continue en dépassement (« +0:23 », en orange). Hors séance, c'est un chrono libre.
- Le chrono est enregistré sous forme d'horodatages : il reste juste après un changement d'onglet, un verrouillage
  de l'écran ou une fermeture de l'app.

## Séance en cours

- Le bouton retour de la séance ramène aux onglets sans rien terminer ; la pastille affiche « Séance en cours · nom »
  et y ramène. Seuls « Terminer » (avec la forme du jour) et « Abandonner la séance » (avec confirmation) y mettent fin.
- « Modifier l'exercice » ouvre la fiche par-dessus la séance ; les séries déjà saisies sont conservées.

## Saisie du poids

- Clavier décimal ; « 2,5 » et « 2.5 » sont acceptés partout (séance, fiche exercice, programme, mesures).
- Exercices assistés (tractions, dips) : sélecteur Assistance / Lest, on tape un nombre positif ; l'assistance est
  enregistrée en négatif. Affichage « −20 kg (assistance) » ou « +5 kg (lest) ».
- Les boutons − / + s'arrêtent à 0 en le traversant : −2,5 → 0 → +2,5.
