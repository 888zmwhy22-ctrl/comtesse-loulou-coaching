import { useState, type ReactNode } from 'react';
import { TableauDeBord } from './onglets/TableauDeBord';
import { OngletVide } from './onglets/OngletVide';
import { IconeHistorique, IconeProgrammes, IconeProgression, IconeTableau } from './ui/icones';

type Onglet = 'tableau' | 'progression' | 'historique' | 'programmes';

const ONGLETS: { id: Onglet; libelle: string; icone: ReactNode }[] = [
  { id: 'tableau', libelle: 'Tableau de bord', icone: <IconeTableau /> },
  { id: 'progression', libelle: 'Progression', icone: <IconeProgression /> },
  { id: 'historique', libelle: 'Historique', icone: <IconeHistorique /> },
  { id: 'programmes', libelle: 'Programmes', icone: <IconeProgrammes /> },
];

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('tableau');

  return (
    <>
      <main className="app">
        {onglet === 'tableau' && <TableauDeBord />}
        {onglet === 'progression' && (
          <OngletVide titre="Progression" icone={<IconeProgression />}
            texte="La courbe de chaque exercice apparaîtra ici après tes premières séances." />
        )}
        {onglet === 'historique' && (
          <OngletVide titre="Historique" icone={<IconeHistorique />}
            texte="Tes séances, nages, courses et mesures apparaîtront ici." />
        )}
        {onglet === 'programmes' && (
          <OngletVide titre="Programmes" icone={<IconeProgrammes />}
            texte="Les programmes et le catalogue d'exercices arrivent aux prochaines étapes." />
        )}
      </main>
      <nav className="onglets" aria-label="Onglets">
        <div className="onglets-inner">
          {ONGLETS.map((o) => (
            <button
              key={o.id}
              className={`onglet ${onglet === o.id ? 'actif' : ''}`}
              aria-current={onglet === o.id ? 'page' : undefined}
              onClick={() => { setOnglet(o.id); window.scrollTo(0, 0); }}
            >
              {o.icone}
              {o.libelle}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
