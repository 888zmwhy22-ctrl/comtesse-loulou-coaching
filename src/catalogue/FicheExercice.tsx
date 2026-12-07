import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
  COEFFICIENTS_DEFAUT, GROUPES, LIBELLES_NIVEAU, apportParSerie, estUtilise, exercicesProches, formaterDuree,
  formaterNombre, lireNombre, niveauSuivant, nouvelExercice, type UsagesExercice,
} from '../domain/catalogue';
import { texteMesure } from '../domain/routines';
import type { Exercice } from '../domain/types';
import { ErreurCatalogue, enregistrerExercice, supprimerExercice, usagesDe, validerMuscles } from '../services/catalogue';
import { Feuille } from '../ui/Feuille';
import { Compteur, IconeCroix, Interrupteur, Segments } from '../ui/controles';
import { ChoixMuscle } from './ChoixMuscle';

const TYPES_CHARGE = [
  { valeur: 'externe' as const, libelle: 'Externe' },
  { valeur: 'corps' as const, libelle: 'Poids du corps' },
  { valeur: 'assiste' as const, libelle: 'Assisté' },
];
const CATEGORIES = [
  { valeur: 'muscu' as const, libelle: 'Muscu' },
  { valeur: 'echauffement' as const, libelle: 'Échauff.' },
  { valeur: 'mobilite' as const, libelle: 'Mobilité' },
  { valeur: 'etirement' as const, libelle: 'Étirement' },
];
const MESURES = [
  { valeur: 'duree' as const, libelle: 'Durée' },
  { valeur: 'reps' as const, libelle: 'Reps' },
];
const EXPLICATION_CHARGE: Record<Exercice['typeCharge'], string> = {
  externe: 'Poids en kg. Machines à disques : les disques ajoutés, sans le poids à vide.',
  corps: 'Lest en kg, 0 sans lest. Le progrès se lit aux reps, puis au lest.',
  assiste: 'De −X kg (assistance) à +X kg (lest), sur une seule courbe.',
};

const virgule = (n: number) => formaterNombre(n);

export function FicheExercice({ id, onFermer, onSupprime, onCree, categorieDepart }: {
  id?: string;
  /** Catégorie proposée pour un nouvel exercice (routines). */
  categorieDepart?: Exercice['categorie'];
  onFermer: () => void;
  onSupprime: (texte: string, annulable: boolean) => void;
  /** Appelé avec l'identifiant de la fiche créée (au lieu de onFermer). */
  onCree?: (id: string) => void;
}) {
  // undefined : en chargement ; null : fiche absente (ou nouvel exercice).
  const existant = useLiveQuery(async () => (id ? (await db.exercices.get(id)) ?? null : null), [id]);
  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const catalogue = useLiveQuery(() => db.exercices.toArray(), []);
  const [ex, setEx] = useState<Exercice | null>(id ? null
    : { ...nouvelExercice(), ...(categorieDepart && categorieDepart !== 'muscu' ? { categorie: categorieDepart, dureeSec: 60, materiel: 'Aucun' } : {}) });
  const [pasSaisi, setPasSaisi] = useState('');
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [choixMuscle, setChoixMuscle] = useState(false);
  const [suppression, setSuppression] = useState<UsagesExercice | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Exercice proche ouvert depuis l'avertissement de doublon (le formulaire en cours est gardé).
  const [voir, setVoir] = useState<string | null>(null);

  useEffect(() => {
    if (ex) return;
    if (existant) setEx(existant);
  }, [existant, ex]);
  useEffect(() => {
    if (ex && pasSaisi === '') setPasSaisi(virgule(ex.pasCharge));
  }, [ex, pasSaisi]);

  const materiels = useMemo(() => [...new Set((catalogue ?? []).map((e) => e.materiel))].sort(), [catalogue]);
  const marques = useMemo(() => [...new Set((catalogue ?? []).map((e) => e.marque).filter(Boolean) as string[])].sort(), [catalogue]);

  if (voir) {
    return <FicheExercice id={voir} onFermer={() => setVoir(null)} onSupprime={() => setVoir(null)} />;
  }
  if (id && existant === undefined) return null;
  if (id && existant === null) {
    return (
      <section className="carte vide" style={{ marginTop: 40 }}>
        <p className="secondaire">Cet exercice n'existe plus.</p>
        <button className="lien" onClick={onFermer}>Retour</button>
      </section>
    );
  }
  if (!ex || !muscles) return null;

  const maj = (partiel: Partial<Exercice>) => { setEx({ ...ex, ...partiel }); setErreurs([]); };
  const nomsMuscles = new Map(muscles.map((m) => [m.id, m.nom]));
  const apport = apportParSerie(ex, muscles, COEFFICIENTS_DEFAUT);
  const proches = !id && catalogue ? exercicesProches(ex, catalogue) : [];

  function ajouterMuscle(muscleId: string) {
    const aDejaPrincipal = ex!.muscles.some((m) => m.niveau === 'principal');
    maj({ muscles: [...ex!.muscles, { muscleId, niveau: aDejaPrincipal ? 'secondaire' : 'principal' }] });
    setChoixMuscle(false);
  }

  async function enregistrer() {
    const pas = lireNombre(pasSaisi);
    setEnCours(true);
    try {
      const nouvelId = await enregistrerExercice({ ...ex!, pasCharge: pas });
      if (onCree && !id) onCree(nouvelId); else onFermer();
    } catch (e) {
      setErreurs(e instanceof ErreurCatalogue ? e.erreurs : ["L'enregistrement a échoué."]);
    } finally {
      setEnCours(false);
    }
  }

  async function demanderSuppression() {
    setSuppression(await usagesDe(ex!.id));
  }

  async function supprimer() {
    const avecHistorique = !!suppression && estUtilise(suppression);
    setEnCours(true);
    try {
      await supprimerExercice(ex!.id);
      onSupprime(`« ${ex!.nom} » supprimé.`, avecHistorique);
    } catch (e) {
      setErreurs(e instanceof ErreurCatalogue ? e.erreurs : ['La suppression a échoué.']);
      setSuppression(null);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <div className="entete-fiche">
        <button className="fermer" onClick={onFermer} aria-label="Fermer sans enregistrer"><IconeCroix /></button>
        <h1>{id ? 'Modifier l’exercice' : 'Nouvel exercice'}</h1>
        <span style={{ width: 44 }} />
      </div>

      <div className="champ-carte">
        <label htmlFor="nom" className="etiquette-champ">Nom</label>
        <input id="nom" className="champ-nom" value={ex.nom} placeholder="Ex. Développé couché (Technogym)"
          onChange={(e) => maj({ nom: e.target.value })} autoComplete="off" />
      </div>

      <div className="champ-carte">
        <div className="bloc-champ">
          <span className="etiquette-champ">Groupe</span>
          <Segments colonnes={3} valeur={ex.groupe as typeof GROUPES[number]} onChange={(g) => maj({ groupe: g })}
            options={GROUPES.map((g) => ({ valeur: g, libelle: g }))} />
        </div>
        <div className="bloc-champ">
          <span className="etiquette-champ">Type de charge</span>
          <Segments valeur={ex.typeCharge} onChange={(t) => maj({ typeCharge: t })} options={TYPES_CHARGE} />
          <p className="secondaire petit" style={{ marginTop: 6 }}>{EXPLICATION_CHARGE[ex.typeCharge]}</p>
        </div>
        <div className="bloc-champ">
          <label className="ligne-champ">
            <span>Matériel</span>
            <input className="champ-texte" list="materiels" value={ex.materiel} placeholder="Machine, poulie…"
              onChange={(e) => maj({ materiel: e.target.value })} />
          </label>
          <label className="ligne-champ">
            <span>Marque</span>
            <input className="champ-texte" list="marques" value={ex.marque ?? ''} placeholder="Facultatif"
              onChange={(e) => maj({ marque: e.target.value })} />
          </label>
          <datalist id="materiels">{materiels.map((m) => <option key={m} value={m} />)}</datalist>
          <datalist id="marques">{marques.map((m) => <option key={m} value={m} />)}</datalist>
        </div>
      </div>

      <div className="champ-carte">
        <span className="etiquette-champ">Muscles travaillés</span>
        {ex.muscles.length > 0 && <p className="secondaire petit">Touche le niveau pour le changer.</p>}
        {ex.muscles.map((m, i) => (
          <div key={m.muscleId} className="ligne-muscle">
            <span className="nom">{nomsMuscles.get(m.muscleId) ?? m.muscleId}</span>
            <button className={`niveau ${m.niveau}`}
              onClick={() => maj({ muscles: ex.muscles.map((x, j) => (j === i ? { ...x, niveau: niveauSuivant(x.niveau) } : x)) })}>
              {LIBELLES_NIVEAU[m.niveau]} ×{virgule(COEFFICIENTS_DEFAUT[m.niveau])}
            </button>
            <button className="retirer" aria-label={`Retirer ${nomsMuscles.get(m.muscleId)}`}
              onClick={() => maj({ muscles: ex.muscles.filter((_, j) => j !== i) })}>
              <IconeCroix taille={16} />
            </button>
          </div>
        ))}
        <button className="ajout-pointille" onClick={() => setChoixMuscle(true)}>+ Ajouter un muscle</button>
        {apport.length > 0 && (
          <p className="resume-apport">
            Une série compte pour : <b>{apport.map((a) => `${a.nom} ${virgule(a.coefficient)}`).join(' · ')}</b>
          </p>
        )}
      </div>

      <div className="champ-carte">
        <div className="ligne-champ" style={{ borderTop: 'none' }}>
          <span>Reps min</span>
          <Compteur libelle="Reps minimum" valeur={ex.repsMin} pas={1} min={1} max={100}
            onChange={(n) => maj({ repsMin: n, repsMax: Math.max(n, ex.repsMax) })} />
        </div>
        <div className="ligne-champ">
          <span>Reps max</span>
          <Compteur libelle="Reps maximum" valeur={ex.repsMax} pas={1} min={1} max={100}
            onChange={(n) => maj({ repsMax: n, repsMin: Math.min(n, ex.repsMin) })} />
        </div>
        <div className="ligne-champ">
          <span>Repos</span>
          <Compteur libelle="Repos" valeur={ex.reposSec} pas={15} min={0} max={600} format={formaterDuree}
            onChange={(n) => maj({ reposSec: n })} />
        </div>
        <label className="ligne-champ">
          <span>Pas de charge (kg)</span>
          <input className="champ-texte" inputMode="decimal" value={pasSaisi} style={{ maxWidth: 90 }}
            onChange={(e) => { setPasSaisi(e.target.value); setErreurs([]); }} />
        </label>
        <p className="secondaire petit" style={{ marginBottom: 4 }}>
          La plus petite hausse possible : pile de 5 kg, disques de 1,25 kg, haltères de 2 kg…
        </p>
      </div>

      <div className="champ-carte">
        <Interrupteur libelle="Unilatéral" detail="Reps gauche et droite saisies à part"
          actif={ex.unilateral} onChange={(v) => maj({ unilateral: v, saisieParCote: v && ex.saisieParCote })} />
        {ex.unilateral && (
          <Interrupteur libelle="Un bras à la fois" detail="On note la charge d'un bras, pas le total"
            actif={ex.saisieParCote} onChange={(v) => maj({ saisieParCote: v })} />
        )}
      </div>

      <div className="champ-carte">
        <span className="etiquette-champ">Catégorie</span>
        <Segments valeur={ex.categorie} options={CATEGORIES}
          onChange={(c) => maj({ categorie: c, dureeSec: c === 'muscu' ? undefined : ex.dureeSec ?? 60 })} />
        {ex.categorie !== 'muscu' && (
          <>
            <span className="etiquette-champ" style={{ marginTop: 10 }}>Mesure</span>
            <Segments valeur={ex.mesure ?? 'duree'} options={MESURES}
              onChange={(m) => maj({ mesure: m, ...(m === 'reps' ? { repsRoutine: ex.repsRoutine ?? 10 } : { dureeSec: ex.dureeSec ?? 60 }) })} />
            {ex.mesure === 'reps' ? (
              <div className="ligne-champ" style={{ marginTop: 8 }}>
                <span>Reps</span>
                <Compteur libelle="Reps" valeur={ex.repsRoutine ?? 10} pas={1} min={1} max={200}
                  onChange={(n) => maj({ repsRoutine: n })} />
              </div>
            ) : (
              <div className="ligne-champ" style={{ marginTop: 8 }}>
                <span>Durée</span>
                <Compteur libelle="Durée" valeur={ex.dureeSec ?? 60} pas={15} min={15} max={1800} format={formaterDuree}
                  onChange={(n) => maj({ dureeSec: n })} />
              </div>
            )}
            <div className="ligne-champ" style={{ marginTop: 8 }}>
              <span>Séries</span>
              <Compteur libelle="Séries" valeur={ex.seriesRoutine ?? 1} pas={1} min={1} max={20}
                onChange={(n) => maj({ seriesRoutine: n })} />
            </div>
            <Interrupteur libelle="Par côté" detail="À faire à gauche puis à droite" actif={!!ex.parCote}
              onChange={(v) => maj({ parCote: v })} />
            <p className="secondaire petit" style={{ marginTop: 6 }}>{texteMesure(ex)}</p>
          </>
        )}
        {ex.categorie !== 'muscu' && (
          <p className="secondaire petit" style={{ marginTop: 6 }}>Ne compte pas dans les séries par muscle.</p>
        )}
      </div>

      <div className="champ-carte">
        <label htmlFor="note" className="etiquette-champ">{ex.categorie === 'muscu' ? 'Note de réglage' : 'Consigne'}</label>
        <textarea id="note" className="champ-note" value={ex.note ?? ''} placeholder={ex.categorie === 'muscu' ? 'Ex. siège 4, dossier 2' : 'Ex. dos droit, respirer'}
          onChange={(e) => maj({ note: e.target.value })} />
      </div>

      {proches.length > 0 && (
        <div className="message avertissement">
          {proches.length === 1 ? 'Un exercice proche existe déjà' : 'Des exercices proches existent déjà'}, avec le même muscle principal :
          {proches.map((p) => (
            <button key={p.id} className="lien" style={{ display: 'block', minHeight: 36 }} onClick={() => setVoir(p.id)}>→ {p.nom}</button>
          ))}
          Vérifie que ce n'est pas le même avant de le créer.
        </div>
      )}

      {id && (
        <p className="secondaire petit identifiant">
          Identifiant : <b>{ex.id}</b>{ex.creeDansApp ? ' · créé dans l’app' : ''}
          {ex.alias?.length ? <><br />Aussi appelé : {ex.alias.join(', ')}</> : null}
        </p>
      )}
      {id && existant?.creeDansApp && (
        <div className="champ-carte">
          <p className="secondaire petit" style={{ margin: '2px 0 10px' }}>
            Exercice créé dans l'app : vérifie ses muscles, puis valide-les. La mention disparaît aussi quand le coach
            le reprend par son ID dans un programme.
          </p>
          <button className="bouton neutre" style={{ width: '100%' }}
            onClick={async () => { await validerMuscles(ex.id); setEx({ ...ex, creeDansApp: undefined }); }}>
            Valider les muscles
          </button>
        </div>
      )}

      {id && (
        <button className="lien danger" onClick={demanderSuppression} disabled={enCours}>Supprimer l'exercice</button>
      )}

      <div className="barre-action">
        {erreurs.length > 0 && (
          <div className="message erreur" style={{ marginBottom: 10 }}>
            {erreurs.map((e) => <div key={e}>{e}</div>)}
          </div>
        )}
        <button className="bouton principal" onClick={enregistrer} disabled={enCours}>Enregistrer</button>
      </div>

      {choixMuscle && (
        <ChoixMuscle muscles={muscles} dejaChoisis={ex.muscles.map((m) => m.muscleId)}
          onChoisir={ajouterMuscle} onFermer={() => setChoixMuscle(false)} />
      )}

      {suppression && (
        <Feuille onFermer={() => !enCours && setSuppression(null)}>
          {suppression.versions > 0 ? (
            <>
              <h2>Suppression impossible</h2>
              <p className="secondaire">
                « {ex.nom} » fait partie d'un programme. Retire-le du programme avant de le supprimer.
              </p>
              <div className="boutons"><button className="bouton neutre" onClick={() => setSuppression(null)}>OK</button></div>
            </>
          ) : (
            <>
              <h2>Supprimer « {ex.nom} » ?</h2>
              <p className="secondaire">
                {estUtilise(suppression)
                  ? `Son historique sera supprimé avec lui : ${suppression.series} série${suppression.series > 1 ? 's' : ''} sur ${suppression.seances} séance${suppression.seances > 1 ? 's' : ''}. Une copie automatique est gardée : tu pourras annuler juste après.`
                  : "Il n'a jamais été utilisé : aucune séance n'est touchée."}
              </p>
              <div className="boutons">
                <button className="bouton neutre" onClick={() => setSuppression(null)} disabled={enCours}>Annuler</button>
                <button className="bouton danger" onClick={supprimer} disabled={enCours}>Supprimer</button>
              </div>
            </>
          )}
        </Feuille>
      )}
    </>
  );
}
