import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
import { PastilleChrono } from './ui/Chrono';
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
  const defilementSeance = useRef(0);

  // Au lancement, une séance laissée ouverte reprend où elle s'était arrêtée.
  useEffect(() => {
    seanceEnCours().then((s) => { if (s) setMode({ type: 'seance', id: s.id }); });
  }, []);

  const ouvrirSeance = useCallback((id: string) => {
    setMode({ type: 'seance', id });
    requestAnimationFrame(() => scrollTo(0, defilementSeance.current));
  }, []);

  // Retour aux onglets : la séance reste en cours, rien n'est terminé.
  const retourOnglets = useCallback(() => {
    defilementSeance.current = scrollY;
    setMode({ type: 'onglets' });
    scrollTo(0, 0);
  }, []);

  const quitterSeance = useCallback((texte?: string) => {
    defilementSeance.current = 0;
    setMode({ type: 'onglets' });
    setOnglet('tableau');
    setAnnonce(texte);
    scrollTo(0, 0);
  }, []);

  // L'écran de séance reste monté tant qu'une séance est en cours, caché quand on est ailleurs.
  const idSeance = mode.type === 'seance' ? mode.id : enCours?.id;
  const surSeance = mode.type === 'seance';
  const seanceMontee = idSeance && (
    <div hidden={!surSeance}>
      <EcranSeance key={idSeance} seanceId={idSeance} onQuitter={quitterSeance} onRetour={retourOnglets} />
    </div>
  );
  const pastille = (
    <PastilleChrono position={surSeance ? 'seance' : mode.type === 'onglets' ? 'onglets' : 'bas'}
      seance={enCours && !surSeance ? enCours.nomSeance ?? 'Séance' : undefined}
      onOuvrirSeance={() => enCours && ouvrirSeance(enCours.id)} />
  );

  if (surSeance) return <>{seanceMontee}{pastille}</>;
  if (mode.type === 'demarrer') {
    return (
      <>
        {seanceMontee}
        <main className="app">
          <Demarrer enCours={enCours ?? undefined} onRetour={() => setMode({ type: 'onglets' })}
            onReprendre={(id) => ouvrirSeance(id)}
            onSeance={async () => { const s = await seanceEnCours(); if (s) { defilementSeance.current = 0; ouvrirSeance(s.id); } }}
            onAutre={(activite) => setMode({ type: 'autre', activite })} />
        </main>
        {pastille}
      </>
    );
  }
  if (mode.type === 'autre') {
    const a = mode.activite;
    return (
      <>
        {seanceMontee}
        <main className="app">
          {a === 'natation' || a === 'course'
            ? <FormActivite type={a} onFermer={(t) => (t ? quitterSeance(t) : setMode({ type: 'demarrer' }))} />
            : <Routine categorie={a} onFermer={(t) => (t ? quitterSeance(t) : setMode({ type: 'demarrer' }))} />}
        </main>
        {pastille}
      </>
    );
  }

  return (
    <>
      {seanceMontee}
      <main className="app">
        {onglet === 'tableau' && (
          <TableauDeBord annonce={annonce} onFermerAnnonce={() => setAnnonce(undefined)}
            enCours={enCours ?? undefined}
            onOuvrirExercice={(id) => { setExerciceProgression(id); setOnglet('progression'); scrollTo(0, 0); }}
            onDemarrer={() => (enCours ? ouvrirSeance(enCours.id) : setMode({ type: 'demarrer' }))} />
        )}
        {onglet === 'progression' && <Progression exerciceId={exerciceProgression} onChoisir={setExerciceProgression} />}
        {onglet === 'historique' && (
          <Historique />
        )}
        {onglet === 'programmes' && <Programmes />}
      </main>
      {pastille}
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
