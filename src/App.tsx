import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TableauDeBord } from './onglets/TableauDeBord';
import { Programmes } from './onglets/Programmes';
import { Historique } from './onglets/Historique';
import { Progression } from './onglets/Progression';
import { FormActivite } from './historique/FormActivite';
import { Routine } from './historique/Routine';
import { Demarrer, type AutreActivite } from './seance/Demarrer';
import { EcranSeance } from './seance/EcranSeance';
import { seanceEnCours } from './services/seance';
import { IconeHistorique, IconeProgrammes, IconeProgression, IconeTableau } from './ui/icones';

export type Onglet = 'tableau' | 'progression' | 'historique' | 'programmes';
type Mode = { type: 'onglets' } | { type: 'demarrer' } | { type: 'seance'; id: string } | { type: 'autre'; activite: AutreActivite };

const ONGLETS: { id: Onglet; libelle: string; icone: ReactNode }[] = [
  { id: 'tableau', libelle: 'Tableau de bord', icone: <IconeTableau /> },
  { id: 'progression', libelle: 'Progression', icone: <IconeProgression /> },
  { id: 'historique', libelle: 'Historique', icone: <IconeHistorique /> },
  { id: 'programmes', libelle: 'Programmes', icone: <IconeProgrammes /> },
];

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('tableau');
  const [mode, setMode] = useState<Mode>({ type: 'onglets' });
  const [annonce, setAnnonce] = useState<string | undefined>();
  const [exerciceProgression, setExerciceProgression] = useState<string | undefined>();
  const enCours = useLiveQuery(() => seanceEnCours(), []);

  // Au lancement, une séance laissée ouverte reprend où elle s'était arrêtée.
  useEffect(() => {
    seanceEnCours().then((s) => { if (s) setMode({ type: 'seance', id: s.id }); });
  }, []);

  const quitterSeance = useCallback((texte?: string) => {
    setMode({ type: 'onglets' });
    setOnglet('tableau');
    setAnnonce(texte);
    scrollTo(0, 0);
  }, []);

  if (mode.type === 'seance') return <EcranSeance key={mode.id} seanceId={mode.id} onQuitter={quitterSeance} />;
  if (mode.type === 'demarrer') {
    return (
      <main className="app">
        <Demarrer onRetour={() => setMode({ type: 'onglets' })}
          onSeance={async () => { const s = await seanceEnCours(); if (s) setMode({ type: 'seance', id: s.id }); }}
          onAutre={(activite) => setMode({ type: 'autre', activite })} />
      </main>
    );
  }
  if (mode.type === 'autre') {
    const a = mode.activite;
    return (
      <main className="app">
        {a === 'natation' || a === 'course'
          ? <FormActivite type={a} onFermer={(t) => (t ? quitterSeance(t) : setMode({ type: 'demarrer' }))} />
          : <Routine categorie={a} onFermer={(t) => (t ? quitterSeance(t) : setMode({ type: 'demarrer' }))} />}
      </main>
    );
  }

  return (
    <>
      <main className="app">
        {onglet === 'tableau' && (
          <TableauDeBord annonce={annonce} onFermerAnnonce={() => setAnnonce(undefined)}
            enCours={enCours ?? undefined}
            onOuvrirExercice={(id) => { setExerciceProgression(id); setOnglet('progression'); scrollTo(0, 0); }}
            onDemarrer={() => (enCours ? setMode({ type: 'seance', id: enCours.id }) : setMode({ type: 'demarrer' }))} />
        )}
        {onglet === 'progression' && <Progression exerciceId={exerciceProgression} onChoisir={setExerciceProgression} />}
        {onglet === 'historique' && (
          <Historique />
        )}
        {onglet === 'programmes' && <Programmes />}
      </main>
      <nav className="onglets" aria-label="Onglets">
        <div className="onglets-inner">
          {ONGLETS.map((o) => (
            <button key={o.id} className={`onglet ${onglet === o.id ? 'actif' : ''}`}
              aria-current={onglet === o.id ? 'page' : undefined}
              onClick={() => { setOnglet(o.id); setAnnonce(undefined); scrollTo(0, 0); }}>
              {o.icone}
              {o.libelle}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
