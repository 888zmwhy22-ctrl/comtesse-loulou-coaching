import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { formaterDuree } from '../domain/catalogue';
import type { Seance } from '../domain/types';
import { debloquerSon, garderEcranAllume, sonFinRepos } from '../services/appareil';
import { enregistrerSeance } from '../services/historique';
import { nouvelId } from '../services/programmes';
import { EnTete } from '../ui/controles';
import { NOMS_ROUTINE, type CategorieRoutine } from './format';

/** Routine d'échauffement, de mobilité ou d'étirements : liste à cocher, minuteur par exercice. */
export function Routine({ categorie, onFermer }: { categorie: CategorieRoutine; onFermer: (texte?: string) => void }) {
  const exercices = useLiveQuery(
    async () => (await db.exercices.toArray()).filter((e) => e.categorie === categorie).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [categorie],
  );
  const [debut] = useState(() => new Date());
  const [faits, setFaits] = useState<{ id: string; ts: string }[]>([]);
  const [minuteur, setMinuteur] = useState<{ id: string; fin: number } | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [creer, setCreer] = useState(false);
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
    if (minuteur && maintenant >= minuteur.fin && !sonne.current) {
      sonne.current = true;
      sonFinRepos();
      setFaits((f) => (f.some((x) => x.id === minuteur.id) ? f : [...f, { id: minuteur.id, ts: new Date().toISOString() }]));
      setMinuteur(null);
    }
  }, [maintenant, minuteur]);

  async function terminer() {
    const s: Seance = {
      id: nouvelId(), type: 'routine', nomSeance: NOMS_ROUTINE[categorie], decharge: false,
      debut: debut.toISOString(), fin: new Date().toISOString(),
      exercices: faits.map((f, i) => ({ exerciceId: f.id, rangReel: i + 1, series: [] })),
    };
    await enregistrerSeance(s);
    onFermer(`${NOMS_ROUTINE[categorie]} enregistré${categorie === 'etirement' ? 's' : ''}.`);
  }

  if (creer) {
    return <FicheExercice categorieDepart={categorie} onFermer={() => setCreer(false)} onSupprime={() => setCreer(false)} onCree={() => setCreer(false)} />;
  }
  if (!exercices) return null;

  return (
    <>
      <EnTete titre={NOMS_ROUTINE[categorie]} onRetour={() => onFermer()} retourLibelle="Annuler"
        action={<button className="bouton principal petit" disabled={!faits.length} onClick={terminer}>Terminer</button>} />

      {exercices.length === 0 ? (
        <section className="carte vide">
          <p className="secondaire">Aucun exercice de cette catégorie dans le catalogue. Crée-en un : choisis la catégorie « {NOMS_ROUTINE[categorie]} » et sa durée.</p>
          <button className="bouton secondaire" onClick={() => setCreer(true)}>Créer un exercice</button>
        </section>
      ) : (
        <div className="liste">
          {exercices.map((ex) => {
            const fait = faits.some((f) => f.id === ex.id);
            const actif = minuteur?.id === ex.id;
            const reste = actif ? Math.max(0, Math.ceil((minuteur!.fin - maintenant) / 1000)) : ex.dureeSec ?? 60;
            return (
              <div key={ex.id} className="ligne-routine">
                <button className={`case ${fait ? 'cochee' : ''}`} role="checkbox" aria-checked={fait} aria-label={ex.nom} onClick={() => cocher(ex.id)}>
                  {fait && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}
                </button>
                <span className="corps" style={{ opacity: fait ? 0.55 : 1 }}>
                  <span className="titre">{ex.nom}</span>
                  {ex.note && <span className="sous">{ex.note}</span>}
                </span>
                <button className={`puce-action ${actif ? 'actif-bleu' : ''}`} style={{ fontVariantNumeric: 'tabular-nums', minWidth: 72 }}
                  onClick={() => {
                    debloquerSon();
                    sonne.current = false;
                    setMaintenant(Date.now());
                    setMinuteur(actif ? null : { id: ex.id, fin: Date.now() + (ex.dureeSec ?? 60) * 1000 });
                  }}>
                  {actif ? formaterDuree(reste) : `▶ ${formaterDuree(reste)}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {exercices.length > 0 && <button className="ajout-pointille" onClick={() => setCreer(true)}>+ Nouvel exercice de {NOMS_ROUTINE[categorie].toLowerCase()}</button>}
      <p className="secondaire petit" style={{ textAlign: 'center' }}>
        {faits.length} sur {exercices.length} · coche à la main ou lance le minuteur
      </p>
    </>
  );
}
