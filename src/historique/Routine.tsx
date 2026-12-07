import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { formaterDuree } from '../domain/catalogue';
import { ajoutablesARoutine, estEnReps, exercicesDeRoutine, passages, texteMesure } from '../domain/routines';
import type { Exercice, Seance } from '../domain/types';
import { debloquerSon, garderEcranAllume, sonFinRepos } from '../services/appareil';
import { enregistrerSeance } from '../services/historique';
import { nouvelId } from '../services/programmes';
import { ajouterARoutine } from '../services/routines';
import { ChoixExercice } from '../ui/ChoixExercice';
import { EnTete } from '../ui/controles';
import { NOMS_ROUTINE, type CategorieRoutine } from './format';
import { ImportRoutine } from './ImportRoutine';
import { ReordonnerRoutine } from './ReordonnerRoutine';

/**
 * Routine d'échauffement, de mobilité ou d'étirements : exercices dans l'ordre défini, liste à cocher.
 * Les exercices en durée ont un minuteur (un passage par série, et par côté).
 */
export function Routine({ categorie, onFermer }: { categorie: CategorieRoutine; onFermer: (texte?: string) => void }) {
  const donnees = useLiveQuery(async () => {
    const tous = await db.exercices.toArray();
    return { routine: exercicesDeRoutine(tous, categorie), ajoutables: ajoutablesARoutine(tous, categorie) };
  }, [categorie]);
  const exercices = donnees?.routine;
  const [ajouter, setAjouter] = useState(false);
  const [debut] = useState(() => new Date());
  const [faits, setFaits] = useState<{ id: string; ts: string }[]>([]);
  const [tours, setTours] = useState<Record<string, number>>({});
  const [minuteur, setMinuteur] = useState<{ id: string; fin: number } | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [ecran, setEcran] = useState<'routine' | 'creer' | 'ordre' | 'import'>('routine');
  const [annonce, setAnnonce] = useState('');
  const sonne = useRef(false);

  useEffect(() => { garderEcranAllume(true); return () => garderEcranAllume(false); }, []);
  useEffect(() => {
    if (!minuteur) return;
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    return () => clearInterval(t);
  }, [minuteur]);

  const cocher = (id: string) =>
    setFaits((f) => (f.some((x) => x.id === id) ? f.filter((x) => x.id !== id) : [...f, { id, ts: new Date().toISOString() }]));

  useEffect(() => {
    if (!minuteur || maintenant < minuteur.fin || sonne.current) return;
    sonne.current = true;
    sonFinRepos();
    const ex = exercices?.find((e) => e.id === minuteur.id);
    const fait = (tours[minuteur.id] ?? 0) + 1;
    setTours((t) => ({ ...t, [minuteur.id]: fait }));
    if (!ex || fait >= passages(ex)) {
      setFaits((f) => (f.some((x) => x.id === minuteur.id) ? f : [...f, { id: minuteur.id, ts: new Date().toISOString() }]));
    }
    setMinuteur(null);
  }, [maintenant, minuteur, exercices, tours]);

  async function terminer() {
    const s: Seance = {
      id: nouvelId(), type: 'routine', nomSeance: NOMS_ROUTINE[categorie], decharge: false,
      debut: debut.toISOString(), fin: new Date().toISOString(),
      exercices: faits.map((f, i) => ({ exerciceId: f.id, rangReel: i + 1, series: [] })),
    };
    await enregistrerSeance(s);
    onFermer(`${NOMS_ROUTINE[categorie]} enregistré${categorie === 'etirement' ? 's' : ''}.`);
  }

  if (ecran === 'creer') {
    const fermer = () => setEcran('routine');
    // Un exercice créé ici prend explicitement la dernière place de la routine, avec son numéro.
    const cree = (id: string) => {
      fermer();
      ajouterARoutine(id, categorie)
        .then(() => setAnnonce('Exercice créé et ajouté à la fin de la routine.'))
        .catch(() => {}); // catégorie changée dans la fiche : l'exercice n'appartient pas à cette routine
    };
    return <FicheExercice categorieDepart={categorie} onFermer={fermer} onSupprime={fermer} onCree={cree} />;
  }
  if (ecran === 'import') {
    return <ImportRoutine categorie={categorie} onFermer={(texte) => { if (texte) setAnnonce(texte); setEcran('routine'); }} />;
  }
  if (!exercices) return null;
  if (ecran === 'ordre') {
    return <ReordonnerRoutine titre={NOMS_ROUTINE[categorie]} exercices={exercices} onFermer={() => setEcran('routine')} />;
  }

  const lancer = (ex: Exercice, actif: boolean) => {
    debloquerSon();
    sonne.current = false;
    setMaintenant(Date.now());
    setMinuteur(actif ? null : { id: ex.id, fin: Date.now() + (ex.dureeSec ?? 60) * 1000 });
  };

  return (
    <>
      <EnTete titre={NOMS_ROUTINE[categorie]} onRetour={() => onFermer()} retourLibelle="Annuler"
        action={<button className="bouton principal petit" disabled={!faits.length} onClick={terminer}>Terminer</button>} />

      {annonce && (
        <div className="message ok annonce"><span>{annonce}</span>
          <button className="lien" onClick={() => setAnnonce('')}>OK</button></div>
      )}

      {exercices.length === 0 ? (
        <section className="carte vide">
          <p className="secondaire">Aucun exercice dans cette routine. Crée-en un, ou importe la routine depuis un fichier Excel.</p>
          <div className="boutons">
            <button className="bouton secondaire" onClick={() => setAjouter(true)}>Ajouter un exercice</button>
            <button className="bouton neutre" onClick={() => setEcran('import')}>Importer une routine</button>
          </div>
        </section>
      ) : (
        <div className="liste">
          {exercices.map((ex, i) => {
            const fait = faits.some((f) => f.id === ex.id);
            const actif = minuteur?.id === ex.id;
            const reste = actif ? Math.max(0, Math.ceil((minuteur!.fin - maintenant) / 1000)) : ex.dureeSec ?? 60;
            const total = passages(ex);
            const tour = Math.min(total, (tours[ex.id] ?? 0) + (actif ? 1 : 0));
            return (
              <div key={ex.id} className="ligne-routine">
                <button className={`case ${fait ? 'cochee' : ''}`} role="checkbox" aria-checked={fait} aria-label={ex.nom} onClick={() => cocher(ex.id)}>
                  {fait && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}
                </button>
                <span className="corps" style={{ opacity: fait ? 0.55 : 1 }}>
                  <span className="titre"><span className="rang-routine">{i + 1}</span>{ex.nom}</span>
                  <span className="mesure-routine">
                    {texteMesure(ex)}
                    {!estEnReps(ex) && total > 1 && tour > 0 && ` · ${tour}/${total}${ex.parCote ? ` (${tour % 2 === 1 ? 'gauche' : 'droite'})` : ''}`}
                  </span>
                  {ex.note && <span className="sous">{ex.note}</span>}
                </span>
                {!estEnReps(ex) && (
                  <button className={`puce-action ${actif ? 'actif-bleu' : ''}`} style={{ fontVariantNumeric: 'tabular-nums', minWidth: 72, minHeight: 44 }}
                    aria-label={actif ? `Arrêter le minuteur de ${ex.nom}` : `Lancer le minuteur de ${ex.nom}`}
                    onClick={() => lancer(ex, actif)}>
                    {actif ? formaterDuree(reste) : `▶ ${formaterDuree(reste)}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {exercices.length > 0 && (
        <>
          <p className="secondaire petit" style={{ textAlign: 'center' }}>
            {faits.length} sur {exercices.length} · coche à la main ou lance le minuteur
          </p>
          <div className="grille-boutons">
            <button className="bouton neutre fond-blanc" onClick={() => setEcran('ordre')}>Réordonner</button>
            <button className="bouton neutre fond-blanc" onClick={() => setEcran('import')}>Importer Excel</button>
          </div>
          <button className="ajout-pointille" onClick={() => setAjouter(true)}>+ Ajouter un exercice</button>
        </>
      )}

      {ajouter && (
        <ChoixExercice titre="Ajouter un exercice" exercices={donnees!.ajoutables}
          texteVide={`Tous les exercices de ${NOMS_ROUTINE[categorie].toLowerCase()} sont déjà dans la routine. Crée-en un nouveau.`}
          onFermer={() => setAjouter(false)}
          onCreer={() => { setAjouter(false); setEcran('creer'); }}
          onChoisir={(id) => {
            setAjouter(false);
            ajouterARoutine(id, categorie).then(() => setAnnonce('Exercice ajouté à la fin de la routine.')).catch(() => {});
          }} />
      )}
    </>
  );
}
