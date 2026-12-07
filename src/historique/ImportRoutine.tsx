import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
  NOMS_ROUTINE, exercicesDeRoutine, lireLignesRoutine, rapprocherRoutine, retiresParImport, texteMesure,
  type CategorieRoutine, type DecisionRoutine, type ErreurLigneRoutine, type LigneRoutine,
} from '../domain/routines';
import type { Exercice } from '../domain/types';
import { lireFeuilles } from '../services/excel';
import { importerRoutine } from '../services/routines';
import { ChoixExercice } from '../ui/ChoixExercice';
import { EnTete, Segments } from '../ui/controles';

const NOM_CATEGORIE: Record<Exercice['categorie'], string> = { muscu: 'Muscu', ...NOMS_ROUTINE };

/** Import d'une ou plusieurs routines depuis un fichier Excel (première feuille), avec aperçu. */
export function ImportRoutine({ categorie, onFermer }: { categorie?: CategorieRoutine; onFermer: (texte?: string) => void }) {
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const champ = useRef<HTMLInputElement>(null);
  const [lu, setLu] = useState<{ nomFichier: string; lignes: LigneRoutine[]; erreurs: ErreurLigneRoutine[] } | null>(null);
  const [decisions, setDecisions] = useState<Record<string, DecisionRoutine>>({});
  const [associer, setAssocier] = useState<{ cle: string; categorie: CategorieRoutine } | null>(null);
  const [gardes, setGardes] = useState<Set<string>>(new Set());
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  if (!exercices) return null;
  const parId = new Map(exercices.map((e): [string, Exercice] => [e.id, e]));

  async function fichierChoisi(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErreur('');
    try {
      const feuilles = await lireFeuilles(f);
      const resultat = lireLignesRoutine(feuilles[0]?.lignes ?? []);
      const d: Record<string, DecisionRoutine> = {};
      for (const r of rapprocherRoutine(resultat.lignes, exercices!)) if (!r.exerciceId) d[r.cle] = { type: 'creer' };
      setDecisions(d);
      setGardes(new Set());
      setLu({ nomFichier: f.name, ...resultat });
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Choisis un fichier Excel (.xlsx).");
    }
  }

  if (!lu) {
    return (
      <>
        <EnTete titre="Importer une routine" onRetour={() => onFermer()} retourLibelle={categorie ? NOMS_ROUTINE[categorie] : 'Retour'} />
        <section className="carte">
          <h2>Routine Excel</h2>
          <p className="secondaire">
            Première feuille, une ligne par exercice. Colonnes : Routine (Échauffement, Mobilité ou Étirements), Ordre,
            ID exercice (facultatif), Exercice, Mesure (Durée ou Reps), Durée (s), Reps, Séries, Par côté (Oui/Non), Consigne.
          </p>
          <p className="secondaire petit">
            Les exercices sont retrouvés par leur ID, puis par leur nom exact, puis par un ancien nom (alias).
            L'ordre du fichier remplace celui de la routine ; les exercices absents du fichier en sont retirés
            (tu peux en garder certains à la fin). Leur historique est conservé.
          </p>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton principal" onClick={() => champ.current?.click()}>Choisir un fichier</button>
          </div>
          <input ref={champ} className="cache" type="file" onChange={fichierChoisi}
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />
          {erreur && <p className="message erreur">{erreur}</p>}
        </section>
      </>
    );
  }

  const rapprochements = rapprocherRoutine(lu.lignes, exercices);
  const conflits = rapprochements.filter((r) => r.autreCategorie);
  const inconnus = rapprochements.filter((r) => !r.exerciceId);
  const routines = [...new Set(lu.lignes.map((l) => l.categorie))];
  const peutImporter = lu.lignes.length > 0 && conflits.length === 0;

  async function importer() {
    setEnCours(true);
    try {
      const faites = await importerRoutine(lu!.lignes, decisions, [...gardes]);
      onFermer(`${faites.map((c) => NOMS_ROUTINE[c]).join(', ')} : routine importée.`);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'import a échoué.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <EnTete titre="Importer une routine" onRetour={() => setLu(null)} retourLibelle="Autre fichier" />
      <p className="secondaire" style={{ margin: '-8px 4px 14px' }}>
        {lu.nomFichier} · {lu.lignes.length} exercice{lu.lignes.length > 1 ? 's' : ''}
      </p>

      {lu.erreurs.length > 0 && (
        <section className="carte">
          <h2>Lignes écartées</h2>
          {lu.erreurs.map((e, i) => <p key={i} className="secondaire petit">Ligne {e.ligne} · {e.message}</p>)}
        </section>
      )}

      {conflits.length > 0 && (
        <section className="carte">
          <h2>À corriger dans le fichier</h2>
          {conflits.map((r) => (
            <p key={r.cle} className="message erreur">
              « {r.nom} » est déjà un exercice de {NOM_CATEGORIE[r.autreCategorie!]} : il ne peut pas aller dans {NOMS_ROUTINE[r.ligne.categorie]}.
            </p>
          ))}
        </section>
      )}

      {inconnus.length > 0 && (
        <section className="carte">
          <h2>Exercices inconnus</h2>
          <p className="secondaire petit">Ils ne sont pas dans ton catalogue. Crée-les dans la bonne routine, ou associe-les à un exercice existant.</p>
          {inconnus.map((r) => {
            const d = decisions[r.cle] ?? { type: 'creer' };
            return (
              <div key={r.cle} style={{ padding: '12px 0', borderTop: '1px solid #f0f1f5', marginTop: 8 }}>
                <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{r.nom} <span className="secondaire petit">· {NOMS_ROUTINE[r.ligne.categorie]}</span></p>
                <Segments valeur={d.type} options={[{ valeur: 'creer', libelle: 'Créer' }, { valeur: 'existant', libelle: 'Associer' }]}
                  onChange={(t) => (t === 'creer' ? setDecisions({ ...decisions, [r.cle]: { type: 'creer' } }) : setAssocier({ cle: r.cle, categorie: r.ligne.categorie }))} />
                {d.type === 'existant' && (
                  <>
                    <button className="lien" onClick={() => setAssocier({ cle: r.cle, categorie: r.ligne.categorie })}>→ {parId.get(d.exerciceId)?.nom} (changer)</button>
                    <p className="secondaire petit" style={{ margin: 0 }}>« {r.nom} » deviendra un autre nom de cet exercice.</p>
                  </>
                )}
              </div>
            );
          })}
        </section>
      )}

      {routines.map((c) => {
        const lignes = rapprochements.filter((r) => r.ligne.categorie === c);
        const idsFichier = lignes.map((r) => r.exerciceId ?? (decisions[r.cle]?.type === 'existant' ? (decisions[r.cle] as { exerciceId: string }).exerciceId : ''));
        const retires = retiresParImport(exercices, c, idsFichier.filter(Boolean));
        const gardesIci = retires.filter((e) => gardes.has(e.id));
        const avant = exercicesDeRoutine(exercices, c).length;
        return (
          <section key={c} className="carte">
            <h2>{NOMS_ROUTINE[c]}</h2>
            <p className="secondaire petit" style={{ marginTop: -4 }}>{avant ? 'Nouvel ordre de la routine' : 'Nouvelle routine'}</p>
            {lignes.map((r, i) => {
              const d = decisions[r.cle];
              const etat = r.autreCategorie ? <span className="badge orange">Autre catégorie</span>
                : r.exerciceId ? <span className="badge gris">Mis à jour</span>
                  : d?.type === 'existant' ? <span className="badge gris">Associé</span>
                    : <span className="badge vert">Nouveau</span>;
              return (
                <div key={r.cle} className="ligne-routine" style={{ minHeight: 52 }}>
                  <span className="corps">
                    <span className="titre"><span className="rang-routine">{i + 1}</span>{r.nom}</span>
                    <span className="mesure-routine">{texteMesure({ mesure: r.ligne.mesure, dureeSec: r.ligne.dureeSec, repsRoutine: r.ligne.reps, seriesRoutine: r.ligne.series, parCote: r.ligne.parCote })}</span>
                    {r.ligne.consigne && <span className="sous">{r.ligne.consigne}</span>}
                  </span>
                  {etat}
                </div>
              );
            })}
            {gardesIci.map((e, j) => (
              <div key={e.id} className="ligne-routine" style={{ minHeight: 52 }}>
                <span className="corps">
                  <span className="titre"><span className="rang-routine">{lignes.length + j + 1}</span>{e.nom}</span>
                  <span className="mesure-routine">{texteMesure(e)}</span>
                </span>
                <span className="badge gris">Gardé</span>
              </div>
            ))}
            {retires.length > 0 && (
              <>
                <h3 className="titre-section">Retirés</h3>
                <p className="secondaire petit" style={{ margin: '-4px 0 4px' }}>
                  Absents du fichier : retirés de la routine. Leur historique est conservé. Coche pour en garder à la fin.
                </p>
                {retires.map((e) => {
                  const garde = gardes.has(e.id);
                  return (
                    <div key={e.id} className="ligne-routine">
                      <button className={`case ${garde ? 'cochee' : ''}`} role="checkbox" aria-checked={garde}
                        aria-label={`Garder ${e.nom} à la fin`}
                        onClick={() => setGardes((g) => { const n = new Set(g); if (garde) n.delete(e.id); else n.add(e.id); return n; })}>
                        {garde && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}
                      </button>
                      <span className="corps" style={{ opacity: garde ? 1 : 0.55 }}>
                        <span className="titre" style={{ textDecoration: garde ? 'none' : 'line-through' }}>{e.nom}</span>
                        <span className="sous">{garde ? 'Gardé à la fin' : 'Retiré de la routine'}</span>
                      </span>
                    </div>
                  );
                })}
              </>
            )}
          </section>
        );
      })}

      <div className="barre-action">
        {erreur && <div className="message erreur" style={{ marginBottom: 10 }}>{erreur}</div>}
        <button className="bouton principal" onClick={importer} disabled={!peutImporter || enCours}>Importer</button>
      </div>

      {associer && (
        <ChoixExercice titre="Associer à" exercices={exercices.filter((e) => e.categorie === associer.categorie)}
          onFermer={() => setAssocier(null)}
          onChoisir={(id) => { setDecisions({ ...decisions, [associer.cle]: { type: 'existant', exerciceId: id, manuel: true } }); setAssocier(null); }} />
      )}
    </>
  );
}
