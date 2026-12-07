import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { lireNombre, formaterNombre, normaliser } from '../domain/catalogue';
import { comparerVersions, derniereVersion, exerciceProgrammeDefaut, volumeProgramme } from '../domain/programmes';
import { reglesEnVigueur } from '../domain/regles';
import type { Exercice, ExerciceProgramme, VersionProgramme } from '../domain/types';
import { enregistrerVersion, renommer } from '../services/programmes';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Feuille } from '../ui/Feuille';
import { Compteur, EnTete, IconeCroix, Interrupteur } from '../ui/controles';
import { formaterDuree } from '../domain/catalogue';
import { resumeLigne } from './format';
import { VolumeCibles } from './VolumeCibles';

type SeanceEd = VersionProgramme['seances'][number];

export function EditeurProgramme({ programmeId, onFermer }: { programmeId: string; onFermer: (texte?: string) => void }) {
  const donnees = useLiveQuery(async () => {
    const programme = await db.programmes.get(programmeId);
    const versions = await db.versionsProgramme.where('programmeId').equals(programmeId).toArray();
    return { programme, version: derniereVersion(versions, programmeId) };
  }, [programmeId]);
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const regles = useLiveQuery(() => db.reglesCoach.toArray(), []);

  const [nom, setNom] = useState<string | null>(null);
  const [seances, setSeances] = useState<SeanceEd[] | null>(null);
  const [ajoutDans, setAjoutDans] = useState<number | null>(null);
  const [edition, setEdition] = useState<{ s: number; e: number } | null>(null);
  const [apercu, setApercu] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!donnees || seances) return;
    setNom(donnees.programme?.nom ?? '');
    setSeances(donnees.version ? structuredClone(donnees.version.seances) : [{ nom: 'Séance 1', ordre: 1, exercices: [] }]);
  }, [donnees, seances]);

  if (!donnees || !exercices || !muscles || !regles || !seances || nom === null) return null;
  if (!donnees.programme) return <p className="secondaire">Programme introuvable.</p>;

  const parId = new Map(exercices.map((e): [string, Exercice] => [e.id, e]));
  const nomExo = (id: string) => parId.get(id)?.nom ?? id;
  const maj = (s: SeanceEd[]) => { setSeances(s); setErreur(''); };
  const majSeance = (i: number, partiel: Partial<SeanceEd>) => maj(seances.map((s, j) => (j === i ? { ...s, ...partiel } : s)));
  const majLigne = (si: number, ei: number, partiel: Partial<ExerciceProgramme>) =>
    majSeance(si, { exercices: seances[si].exercices.map((e, j) => (j === ei ? { ...e, ...partiel } : e)) });
  const deplacer = <T,>(liste: T[], i: number, sens: -1 | 1) => {
    const j = i + sens;
    if (j < 0 || j >= liste.length) return liste;
    const copie = [...liste];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    return copie;
  };

  function verifier(): string {
    if (!nom!.trim()) return 'Donne un nom au programme.';
    if (seances!.length === 0) return 'Ajoute au moins une séance.';
    const noms = seances!.map((s) => normaliser(s.nom));
    if (noms.some((n) => !n)) return 'Chaque séance a besoin d’un nom.';
    if (new Set(noms).size !== noms.length) return 'Deux séances portent le même nom.';
    const vide = seances!.find((s) => s.exercices.length === 0);
    if (vide) return `La séance « ${vide.nom} » n’a aucun exercice.`;
    return '';
  }

  const regle = reglesEnVigueur(regles, new Date());
  const proposee: VersionProgramme = { id: '', programmeId, date: '', source: 'edition', seances };
  const changements = comparerVersions(donnees.version, proposee, nomExo);

  async function enregistrer() {
    await renommer(programmeId, nom!);
    const change = await enregistrerVersion(programmeId, seances!, 'edition');
    onFermer(change ? 'Nouvelle version enregistrée.' : nom !== donnees!.programme!.nom ? 'Programme renommé.' : 'Aucun changement.');
  }

  const ligne = edition ? seances[edition.s].exercices[edition.e] : null;

  return (
    <>
      <EnTete titre="Modifier" onRetour={() => onFermer()} retourLibelle="Annuler" />

      <div className="champ-carte">
        <label className="etiquette-champ" htmlFor="nom-prog">Nom du programme</label>
        <input id="nom-prog" className="champ-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>

      {seances.map((s, si) => (
        <section key={si} className="carte">
          <div className="entete-seance">
            <input value={s.nom} aria-label="Nom de la séance" onChange={(e) => majSeance(si, { nom: e.target.value })} />
            <button className="icone-bouton" aria-label="Monter la séance" onClick={() => maj(deplacer(seances, si, -1))} disabled={si === 0}>↑</button>
            <button className="icone-bouton" aria-label="Descendre la séance" onClick={() => maj(deplacer(seances, si, 1))} disabled={si === seances.length - 1}>↓</button>
            <button className="icone-bouton" aria-label="Supprimer la séance" onClick={() => maj(seances.filter((_, j) => j !== si))}><IconeCroix taille={16} /></button>
          </div>
          {s.exercices.map((e, ei) => (
            <div key={`${e.exerciceId}-${ei}`}>
              <button className="ligne-exo-prog" onClick={() => setEdition({ s: si, e: ei })}>
                <span className="rang">{ei + 1}</span>
                <span className="corps">
                  <span className="nom">{nomExo(e.exerciceId)}</span>
                  <span className="info">{resumeLigne(e)}{e.note ? ` · ${e.note}` : ''}</span>
                </span>
              </button>
              {e.supersetAvecSuivant && ei < s.exercices.length - 1 && <span className="superset-lien">↳ en superset avec le suivant</span>}
            </div>
          ))}
          <button className="ajout-pointille" onClick={() => setAjoutDans(si)}>+ Ajouter un exercice</button>
        </section>
      ))}

      <button className="ajout-pointille grand"
        onClick={() => maj([...seances, { nom: `Séance ${seances.length + 1}`, ordre: seances.length + 1, exercices: [] }])}>
        + Ajouter une séance
      </button>

      <div className="barre-action">
        {erreur && <div className="message erreur" style={{ marginBottom: 10 }}>{erreur}</div>}
        <button className="bouton principal" onClick={() => { const e = verifier(); if (e) setErreur(e); else setApercu(true); }}>
          Enregistrer
        </button>
      </div>

      {ajoutDans !== null && (
        <ChoixExercice titre="Ajouter un exercice" exercices={exercices.filter((e) => e.categorie === 'muscu')}
          exclus={seances[ajoutDans].exercices.map((e) => e.exerciceId)}
          onFermer={() => setAjoutDans(null)}
          onChoisir={(id) => {
            const s = seances[ajoutDans];
            majSeance(ajoutDans, { exercices: [...s.exercices, exerciceProgrammeDefaut(parId.get(id)!, s.exercices.length + 1)] });
            setAjoutDans(null);
          }} />
      )}

      {edition && ligne && (
        <EditionLigne ligne={ligne} nom={nomExo(ligne.exerciceId)}
          premier={edition.e === 0} dernier={edition.e === seances[edition.s].exercices.length - 1}
          onChange={(p) => majLigne(edition.s, edition.e, p)}
          onDeplacer={(sens) => {
            majSeance(edition.s, { exercices: deplacer(seances[edition.s].exercices, edition.e, sens) });
            setEdition({ s: edition.s, e: edition.e + sens });
          }}
          onRetirer={() => { majSeance(edition.s, { exercices: seances[edition.s].exercices.filter((_, j) => j !== edition.e) }); setEdition(null); }}
          onFermer={() => setEdition(null)} />
      )}

      {apercu && (
        <Feuille onFermer={() => setApercu(false)}>
          <h2>Avant d'enregistrer</h2>
          <div className="defile">
            <h3 className="titre-section">Changements</h3>
            {changements.length === 0 && <p className="secondaire">Aucun changement dans les séances.</p>}
            {changements.map((c, i) => (
              <div key={i} className="changement">
                <span className="quoi">{LIBELLE_CHANGEMENT[c.type]}</span> · {c.seance}{c.exercice ? ` · ${c.exercice}` : ''}
                {c.details && <div className="details">{c.details.join(' · ')}</div>}
              </div>
            ))}
            <h3 className="titre-section">Séries par muscle et par semaine</h3>
            <p className="secondaire petit">Si chaque séance est faite une fois dans la semaine, face aux cibles du coach.</p>
            <VolumeCibles volume={volumeProgramme(proposee, parId, muscles, regle.coefficients)} regles={regle} muscles={muscles} />
          </div>
          <div className="boutons">
            <button className="bouton neutre" onClick={() => setApercu(false)}>Retour</button>
            <button className="bouton principal" onClick={enregistrer}>Enregistrer</button>
          </div>
        </Feuille>
      )}
    </>
  );
}

export const LIBELLE_CHANGEMENT = {
  'seance-ajoutee': 'Séance ajoutée', 'seance-retiree': 'Séance retirée', 'exercice-ajoute': 'Ajouté',
  'exercice-retire': 'Retiré', 'exercice-modifie': 'Modifié',
} as const;

function EditionLigne({ ligne, nom, premier, dernier, onChange, onDeplacer, onRetirer, onFermer }: {
  ligne: ExerciceProgramme; nom: string; premier: boolean; dernier: boolean;
  onChange: (p: Partial<ExerciceProgramme>) => void; onDeplacer: (sens: -1 | 1) => void;
  onRetirer: () => void; onFermer: () => void;
}) {
  const [poids, setPoids] = useState(ligne.poidsCible === undefined ? '' : formaterNombre(ligne.poidsCible));
  return (
    <Feuille onFermer={onFermer}>
      <div className="entete-feuille">
        <h2 style={{ fontSize: 18 }}>{nom}</h2>
        <button className="fermer" onClick={onFermer} aria-label="Fermer"><IconeCroix /></button>
      </div>
      <div className="defile">
        <div className="ligne-champ" style={{ borderTop: 'none' }}><span>Séries</span>
          <Compteur libelle="Séries" valeur={ligne.series} pas={1} min={1} max={20} onChange={(n) => onChange({ series: n })} /></div>
        <div className="ligne-champ"><span>Reps min</span>
          <Compteur libelle="Reps minimum" valeur={ligne.repsMin} pas={1} min={1} max={100}
            onChange={(n) => onChange({ repsMin: n, repsMax: Math.max(n, ligne.repsMax) })} /></div>
        <div className="ligne-champ"><span>Reps max</span>
          <Compteur libelle="Reps maximum" valeur={ligne.repsMax} pas={1} min={1} max={100}
            onChange={(n) => onChange({ repsMax: n, repsMin: Math.min(n, ligne.repsMin) })} /></div>
        <div className="ligne-champ"><span>Repos</span>
          <Compteur libelle="Repos" valeur={ligne.reposSec} pas={15} min={0} max={600} format={formaterDuree}
            onChange={(n) => onChange({ reposSec: n })} /></div>
        <label className="ligne-champ"><span>Poids cible (kg)</span>
          <input className="champ-texte" inputMode="decimal" placeholder="—" value={poids} style={{ maxWidth: 100 }}
            onChange={(e) => {
              setPoids(e.target.value);
              const n = lireNombre(e.target.value);
              onChange({ poidsCible: e.target.value.trim() === '' || Number.isNaN(n) ? undefined : n });
            }} /></label>
        <Interrupteur libelle="Superset avec le suivant" detail="Le repos démarre après le second exercice"
          actif={!!ligne.supersetAvecSuivant} onChange={(v) => onChange({ supersetAvecSuivant: v || undefined })} />
        <label className="ligne-champ"><span>Note</span>
          <input className="champ-texte" value={ligne.note ?? ''} placeholder="Facultatif"
            onChange={(e) => onChange({ note: e.target.value || undefined })} /></label>
      </div>
      <div className="grille-boutons">
        <button className="bouton neutre" onClick={() => onDeplacer(-1)} disabled={premier}>↑ Monter</button>
        <button className="bouton neutre" onClick={() => onDeplacer(1)} disabled={dernier}>↓ Descendre</button>
        <button className="bouton neutre" style={{ color: 'var(--orange-texte)' }} onClick={onRetirer}>Retirer</button>
        <button className="bouton principal" onClick={onFermer}>OK</button>
      </div>
    </Feuille>
  );
}
