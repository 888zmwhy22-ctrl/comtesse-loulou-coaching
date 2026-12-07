import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { demanderStockagePersistant } from './db/db';
import { initialiserCatalogue } from './services/catalogue';
import { purgerCorbeille } from './services/historique';
import './styles.css';

// Service worker : l'app se lance hors ligne et se met à jour seule au prochain lancement.
registerSW({ immediate: true });

// Demande au navigateur de ne jamais effacer les données locales.
demanderStockagePersistant().catch(() => {});

// Les 22 muscles toujours présents ; catalogue de départ chargé au premier lancement.
initialiserCatalogue().catch((e) => console.error('Catalogue', e));

// Corbeille : les séances supprimées depuis plus de 30 jours sont effacées (copie automatique avant).
purgerCorbeille().catch((e) => console.error('Corbeille', e));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
