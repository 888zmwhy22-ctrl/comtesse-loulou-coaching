import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { normaliser } from '../domain/catalogue';
import {
  comparerVersions, construireVersion, derniereVersion, exerciceDepuisLigne, lireLignesProgramme,
  rapprocherExercices, volumeProgramme, type ErreurLigne, type LigneProgramme,
} from '../domain/programmes';
import { reglesEnVigueur } from '../domain/regles';
import type { Exercice } from '../domain/types';
import { lireFeuilles } from '../services/excel';
import { importerProgramme, type Decision } from '../services/programmes';
import { ChoixExercice } from '../ui/ChoixExercice';
import { EnTete, Segments } from '../ui/controles';
import { dateCourte } from './format';
import { LIBELLE_CHANGEMENT } from './EditeurProgramme';
import { VolumeCibles } from './VolumeCibles';

export function ImportProgramme({ onFermer }: { onFermer: (texte?: string, programmeId?: string) => void }) {
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const programmes = useLiveQuery(() => db.programmes.toArray(), []);
  const versions = useLiveQuery(() => db.versionsProgramme.toArray(), []);
  const regles = useLiveQuery(() => db.reglesCoach.toArray(), []);
  const champ = useRef<HTMLInputElement>(null);
  const [lu, setLu] = useState<{ nomFichier: string; lignes: LigneProgramme[]; erreurs: ErreurLigne[] } | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [associer, setAssocier] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  if (!exercices || !muscles || !programmes || !versions || !regles) return null;
  const parId = new Map(exercices.map((e): [string, Exercice] => [e.id, e]));

  async function fichierChoisi(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErreur('');
    try {
      const feuilles = await lireFeuilles(f);
      const resultat = lireLignesProgramme(feuilles[0]?.lignes ?? [], muscles!);
      const r = rapprocherExercices(resultat.lignes, exercices!);
      const d: Record<string, Decision> = {};
      for (const x of r) d[x.cle] = x.exerciceId ? { type: 'existant', exerciceId: x.exerciceId } : { type: 'creer' };
      setDecisions(d);
      setLu({ nomFichier: f.name, ...resultat });
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Choisis un fichier Excel (.xlsx).");
    }
  }

  if (!lu) {
    return (
      <>
        <EnTete titre="Importer" onRetour={() => onFermer()} retourLibelle="Programmes" />
        <section className="carte">
          <h2>Programme Excel</h2>
          <p className="secondaire">
            Une ligne par exercice. Colonnes : Programme, Séance, Ordre, Exercice, Muscle principal, Muscles
            secondaires, Muscles tertiaires, Stabilisateurs, Type de charge, Séries, Reps min, Reps max,
            Poids cible (kg), Repos (s), Superset, Note, et ID exercice (facultatif).
          </p>
          <p className="secondaire petit">
            Les exercices sont retrouvés par leur ID, puis par leur nom exact, puis par un ancien nom (alias).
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

  const rapprochements = rapprocherExercices(lu.lignes, exercices);
  const inconnus = rapprochements.filter((r) => !r.exerciceId);
  const nomProgramme = lu.lignes[0]?.programme;
  const existant = nomProgramme ? programmes.find((p) => normaliser(p.nom) === normaliser(nomProgramme)) : undefined;
  const plusieursProgrammes = lu.erreurs.some((e) => e.message.startsWith('Plusieurs programmes'));

  // Version provisoire : fiches à créer représentées par des fiches temporaires.
  const temporaires = new Map(parId);
  const correspondance: Record<string, string> = {};
  for (const r of rapprochements) {
    const d = decisions[r.cle];
    if (d?.type === 'existant') correspondance[r.cle] = d.exerciceId;
    else { const id = `nouveau:${r.cle}`; correspondance[r.cle] = id; temporaires.set(id, exerciceDepuisLigne(r.ligne, id)); }
  }
  const provisoire = lu.lignes.length ? construireVersion(lu.lignes, correspondance, '', existant?.id ?? '', '', 'import') : null;
  const avant = existant ? derniereVersion(versions, existant.id) : undefined;
  const changements = provisoire ? comparerVersions(avant, provisoire, (id) => temporaires.get(id)?.nom ?? id) : [];
  const regle = reglesEnVigueur(regles, new Date());
  const impossibles = inconnus.filter((r) => decisions[r.cle]?.type === 'creer' && !r.ligne.musclePrincipal);
  const peutImporter = !!provisoire && !plusieursProgrammes && impossibles.length === 0;

  async function importer() {
    setEnCours(true);
    try {
      // L'import ne change pas le programme actif (sauf s'il n'y en a aucun) : le message propose « Rendre actif ».
      const id = await importerProgramme(lu!.lignes, decisions, false);
      onFermer(existant ? `Nouvelle version de « ${nomProgramme} » importée.` : `Programme « ${nomProgramme} » ajouté.`, id);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'import a échoué.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <EnTete titre={nomProgramme ?? 'Importer'} onRetour={() => setLu(null)} retourLibelle="Autre fichier" />
      <p className="secondaire" style={{ margin: '-8px 4px 10px' }}>
        {lu.nomFichier} · {lu.lignes.length} ligne{lu.lignes.length > 1 ? 's' : ''}
      </p>
      {nomProgramme && (
        <section className={`carte nature-import ${existant ? 'version' : 'nouveau'}`}>
          {existant ? (
            <>
              <span className="badge">Nouvelle version</span>
              <p style={{ margin: '8px 0 2px', fontWeight: 700 }}>
                Le programme « {existant.nom} » existe déjà (même nom) : le fichier en crée une nouvelle version.
              </p>
              <p className="secondaire petit" style={{ margin: 0 }}>
                {avant ? `Version actuelle du ${dateCourte(avant.date)}. ` : ''}Les versions précédentes restent consultables.
                {existant.actif ? ' C’est le programme actif.' : ' Ce programme n’est pas actif.'}
              </p>
            </>
          ) : (
            <>
              <span className="badge vert">Nouveau programme</span>
              <p style={{ margin: '8px 0 2px', fontWeight: 700 }}>Aucun programme ne s’appelle « {nomProgramme} » : le fichier en crée un nouveau.</p>
              <p className="secondaire petit" style={{ margin: 0 }}>
                {programmes.some((p) => p.actif && !p.archive)
                  ? "Le programme actif ne change pas : tu pourras le rendre actif après l'import."
                  : 'Aucun programme n’est actif : celui-ci le deviendra.'}
              </p>
            </>
          )}
        </section>
      )}

      {lu.erreurs.length > 0 && (
        <section className="carte">
          <h2>Lignes écartées</h2>
          {lu.erreurs.map((e, i) => <p key={i} className="secondaire petit">Ligne {e.ligne} · {e.message}</p>)}
        </section>
      )}

      {inconnus.length > 0 && (
        <section className="carte">
          <h2>Exercices inconnus</h2>
          <p className="secondaire petit">Ils ne sont pas dans ton catalogue. Crée-les avec les muscles du fichier, ou associe-les à un exercice existant.</p>
          {inconnus.map((r) => {
            const d = decisions[r.cle];
            return (
              <div key={r.cle} style={{ padding: '12px 0', borderTop: '1px solid #f0f1f5', marginTop: 8 }}>
                <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{r.nom}</p>
                <Segments valeur={d.type} options={[{ valeur: 'creer', libelle: 'Créer' }, { valeur: 'existant', libelle: 'Associer' }]}
                  onChange={(t) => (t === 'creer' ? setDecisions({ ...decisions, [r.cle]: { type: 'creer' } }) : setAssocier(r.cle))} />
                {d.type === 'existant' && (
                  <>
                    <button className="lien" onClick={() => setAssocier(r.cle)}>→ {parId.get(d.exerciceId)?.nom} (changer)</button>
                    <p className="secondaire petit" style={{ margin: 0 }}>« {r.nom} » deviendra un autre nom de cet exercice : il sera reconnu au prochain import.</p>
                  </>
                )}
                {d.type === 'creer' && !r.ligne.musclePrincipal && (
                  <p className="message erreur">Pas de muscle principal dans le fichier : associe-le, ou complète le fichier.</p>
                )}
              </div>
            );
          })}
        </section>
      )}

      {provisoire && (
        <section className="carte">
          <h2>{avant ? 'Changements par rapport à la version active' : 'Contenu'}</h2>
          {changements.length === 0 && <p className="secondaire">Aucun changement.</p>}
          {changements.map((c, i) => (
            <div key={i} className="changement">
              <span className="quoi">{LIBELLE_CHANGEMENT[c.type]}</span> · {c.seance}{c.exercice ? ` · ${c.exercice}` : ''}
              {c.type === 'seance-ajoutee' && !avant && (
                <span className="details"> · {provisoire.seances.find((s) => s.nom === c.seance)?.exercices.length} exercices</span>
              )}
              {c.details && <div className="details">{c.details.join(' · ')}</div>}
            </div>
          ))}
          <h3 className="titre-section">Séries par muscle et par semaine</h3>
          <VolumeCibles volume={volumeProgramme(provisoire, temporaires, muscles, regle.coefficients)} regles={regle} muscles={muscles} />
        </section>
      )}

      <div className="barre-action">
        {erreur && <div className="message erreur" style={{ marginBottom: 10 }}>{erreur}</div>}
        <button className="bouton principal" onClick={importer} disabled={!peutImporter || enCours}>
          Importer
        </button>
      </div>

      {associer && (
        <ChoixExercice titre="Associer à" exercices={exercices.filter((e) => e.categorie === 'muscu')}
          onFermer={() => setAssocier(null)}
          onChoisir={(id) => { setDecisions({ ...decisions, [associer]: { type: 'existant', exerciceId: id, manuel: true } }); setAssocier(null); }} />
      )}
    </>
  );
}
