import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { NOMS_ROUTINE, ajoutablesARoutine, exercicesDeRoutine, texteMesure, type CategorieRoutine } from '../domain/routines';
import { EnTete, IconeChevron } from '../ui/controles';
import { ChoixAjoutRoutine, placerExerciceCree } from './AjoutRoutine';
import { ImportRoutine } from './ImportRoutine';
import { ReordonnerRoutine } from './ReordonnerRoutine';

/**
 * Une routine vue depuis l'onglet Programmes : ses exercices dans l'ordre, « Réordonner »,
 * « + Ajouter un exercice » et « Importer Excel ». Toucher un exercice ouvre sa fiche.
 */
export function GestionRoutine({ categorie, onRetour }: { categorie: CategorieRoutine; onRetour: () => void }) {
  const donnees = useLiveQuery(async () => {
    const tous = await db.exercices.toArray();
    return { routine: exercicesDeRoutine(tous, categorie), ajoutables: ajoutablesARoutine(tous, categorie) };
  }, [categorie]);
  const [ecran, setEcran] = useState<{ type: 'liste' | 'ordre' | 'import' | 'creer' } | { type: 'fiche'; id: string }>({ type: 'liste' });
  const [ajouter, setAjouter] = useState(false);
  const [annonce, setAnnonce] = useState('');
  const liste = () => setEcran({ type: 'liste' });

  if (ecran.type === 'fiche') return <FicheExercice id={ecran.id} onFermer={liste} onSupprime={liste} />;
  if (ecran.type === 'creer') {
    return <FicheExercice categorieDepart={categorie} onFermer={liste} onSupprime={liste}
      onCree={(id) => { liste(); placerExerciceCree(id, categorie, setAnnonce); }} />;
  }
  if (ecran.type === 'import') {
    return <ImportRoutine categorie={categorie} onFermer={(texte) => { if (texte) setAnnonce(texte); liste(); }} />;
  }
  if (!donnees) return null;
  if (ecran.type === 'ordre') return <ReordonnerRoutine titre={NOMS_ROUTINE[categorie]} exercices={donnees.routine} onFermer={liste} />;

  const { routine } = donnees;
  return (
    <>
      <EnTete titre={NOMS_ROUTINE[categorie]} onRetour={onRetour} retourLibelle="Programmes" />
      <p className="secondaire" style={{ margin: '-8px 4px 14px' }}>
        {routine.length} exercice{routine.length > 1 ? 's' : ''} · dans l'ordre de la routine
      </p>

      {annonce && (
        <div className="message ok annonce"><span>{annonce}</span>
          <button className="lien" onClick={() => setAnnonce('')}>OK</button></div>
      )}

      {routine.length === 0 ? (
        <section className="carte vide">
          <p className="secondaire">Aucun exercice dans cette routine. Ajoutes-en un, ou importe la routine depuis un fichier Excel.</p>
        </section>
      ) : (
        <div className="liste">
          {routine.map((ex, i) => (
            <button key={ex.id} className="ligne-lien" onClick={() => setEcran({ type: 'fiche', id: ex.id })}>
              <span className="rang-routine">{i + 1}</span>
              <span className="corps">
                <p className="titre">{ex.nom}</p>
                <p className="sous" style={{ color: 'var(--accent)', fontWeight: 700 }}>{texteMesure(ex)}</p>
                {ex.note && <p className="sous">{ex.note}</p>}
              </span>
              <IconeChevron />
            </button>
          ))}
        </div>
      )}

      <div className="grille-boutons">
        <button className="bouton neutre fond-blanc" disabled={routine.length < 2} onClick={() => setEcran({ type: 'ordre' })}>Réordonner</button>
        <button className="bouton neutre fond-blanc" onClick={() => setEcran({ type: 'import' })}>Importer Excel</button>
      </div>
      <button className="ajout-pointille" onClick={() => setAjouter(true)}>+ Ajouter un exercice</button>

      {ajouter && (
        <ChoixAjoutRoutine categorie={categorie} ajoutables={donnees.ajoutables} onFermer={() => setAjouter(false)}
          onCreer={() => setEcran({ type: 'creer' })} onAjoute={setAnnonce} />
      )}
    </>
  );
}
