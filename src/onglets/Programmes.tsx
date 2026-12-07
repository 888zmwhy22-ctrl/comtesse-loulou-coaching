import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { ListeCatalogue, type Annonce } from '../catalogue/ListeCatalogue';
import { revenirAuDernierInstantane } from '../services/sauvegarde';
import { IconeChevron } from '../ui/controles';
import { usePile } from '../ui/pile';

type Ecran = { type: 'catalogue' } | { type: 'exercice'; id?: string };

export function Programmes() {
  const { ecran, ouvrir, retour } = usePile<Ecran>();
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const resume = useLiveQuery(async () => {
    const exercices = await db.exercices.toArray();
    const muscles = new Set(exercices.flatMap((e) => e.muscles.map((m) => m.muscleId)));
    return { exercices: exercices.length, muscles: muscles.size };
  }, []);

  if (ecran?.type === 'exercice') {
    return (
      <FicheExercice
        key={ecran.id ?? 'nouveau'}
        id={ecran.id}
        onFermer={retour}
        onSupprime={(texte, annulable) => { setAnnonce({ texte, annulable }); retour(); }}
      />
    );
  }

  if (ecran?.type === 'catalogue') {
    return (
      <ListeCatalogue
        onRetour={() => { setAnnonce(null); retour(); }}
        onOuvrir={(id) => { setAnnonce(null); ouvrir({ type: 'exercice', id }); }}
        onNouveau={() => { setAnnonce(null); ouvrir({ type: 'exercice' }); }}
        annonce={annonce}
        onAnnuler={async () => {
          await revenirAuDernierInstantane();
          setAnnonce({ texte: 'Suppression annulée.' });
        }}
        onFermerAnnonce={() => setAnnonce(null)}
      />
    );
  }

  return (
    <>
      <h1 className="titre-page">Programmes</h1>
      <section className="carte vide">
        <p className="secondaire">La création et l'import de programmes arrivent à la prochaine étape.</p>
      </section>
      <section className="carte">
        <button className="ligne-lien" onClick={() => ouvrir({ type: 'catalogue' })}>
          <span className="corps">
            <p className="titre">Catalogue d'exercices</p>
            <p className="sous">
              {resume ? `${resume.exercices} exercice${resume.exercices > 1 ? 's' : ''} · ${resume.muscles} muscles` : '…'}
            </p>
          </span>
          <IconeChevron />
        </button>
      </section>
    </>
  );
}
