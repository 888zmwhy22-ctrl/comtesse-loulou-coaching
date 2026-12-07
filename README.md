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
