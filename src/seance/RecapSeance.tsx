import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { formaterNombre } from '../domain/catalogue';
import { historiqueExercice, progresse } from '../domain/progression';
import { dureeMinutes, texteDuree } from '../domain/seance';
import { dejaEnSuperset, garderSupersets, incompatibles, ligneDepuisSeance, supersetsFaits } from '../domain/superset';
import type { Exercice, Muscle, Seance } from '../domain/types';
import { calculerVolume, seriesDeTravail } from '../domain/volume';
import { REGLES_DEFAUT } from '../domain/regles';
import { ORDRE_CIBLES } from '../programmes/VolumeCibles';
import { enregistrerVersion, seanceDuProgramme, versionActive } from '../services/programmes';
import { abandonnerSeance, terminerSeance } from '../services/seance';
import { Feuille } from '../ui/Feuille';
import { Interrupteur, Segments } from '../ui/controles';

export function RecapSeance({ seance, exercices, muscles, toutes, onFermer, onTermine }: {
  seance: Seance; exercices: Map<string, Exercice>; muscles: Muscle[]; toutes: Seance[];
  onFermer: () => void; onTermine: (annonce?: string) => void;
}) {
  const [forme, setForme] = useState<Seance['forme']>(seance.forme);
  const [decharge, setDecharge] = useState(seance.decharge);
  const [note, setNote] = useState(seance.note ?? '');
  const [versProgramme, setVersProgramme] = useState(false);
  const [nomNouvelle, setNomNouvelle] = useState(`Séance du ${new Date(seance.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`);
  const [abandon, setAbandon] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [gardes, setGardes] = useState<Record<number, 'oui' | 'non'>>({});
  // Dernière version du programme de la séance : elle a pu changer depuis le début.
  const prevue = useLiveQuery(() => seanceDuProgramme(seance), [seance.programmeId, seance.versionProgrammeId, seance.nomSeance]);

  const faits = (seance.exercices ?? []).filter((e) => seriesDeTravail(e).length > 0);
  const nbSeries = faits.reduce((t, e) => t + seriesDeTravail(e).length, 0);
  const volume = calculerVolume([{ ...seance, fin: 'x' }], exercices, muscles, REGLES_DEFAUT.coefficients).parCible;
  const nomCible = (c: string) => (c === 'pecs' ? 'Pecs' : muscles.find((m) => m.id === c)?.nom ?? c);
  const progres = faits.map((e) => exercices.get(e.exerciceId)).filter((ex): ex is Exercice => {
    if (!ex) return false;
    const p = historiqueExercice(toutes, ex);
    return p.at(-1)?.seance.id === seance.id && progresse(p);
  });

  // Séance libre : la question n'a de sens que si elle est ajoutée au programme.
  const lignesPrevues = seance.type === 'libre' ? (versProgramme ? [] : undefined) : prevue?.seance.exercices;
  const supersets = lignesPrevues
    ? supersetsFaits(seance).filter((p) => exercices.has(p.premierId) && exercices.has(p.secondId) && !dejaEnSuperset(lignesPrevues, p)) : [];
  const nom = (id: string) => exercices.get(id)?.nom ?? id;
  const creerLigne = (id: string) => ligneDepuisSeance(seance, exercices.get(id)!);
  function repondre(n: number, reponse: 'oui' | 'non') {
    setGardes((avant) => {
      const suite = { ...avant, [n]: reponse };
      if (reponse === 'oui') supersets.forEach((p, j) => { if (j !== n && incompatibles(p, supersets[n])) suite[j] = 'non'; });
      return suite;
    });
  }

  async function terminer() {
    setEnCours(true);
    const aGarder = supersets.filter((_, n) => gardes[n] === 'oui');
    if (aGarder.length && prevue && seance.type !== 'libre') {
      await enregistrerVersion(prevue.programmeId, garderSupersets(prevue.version.seances, prevue.seance.nom, aGarder, creerLigne), 'edition');
    }
    if (versProgramme && seance.type === 'libre') {
      const actif = await versionActive();
      if (actif) {
        const nouvelle = {
          nom: nomNouvelle.trim() || 'Séance libre', ordre: actif.version.seances.length + 1,
          exercices: faits.map((e, j) => {
            const ex = exercices.get(e.exerciceId)!;
            return { exerciceId: e.exerciceId, ordre: j + 1, series: seriesDeTravail(e).length, repsMin: ex.repsMin, repsMax: ex.repsMax, reposSec: ex.reposSec };
          }),
        };
        const [avecSupersets] = garderSupersets([nouvelle], nouvelle.nom, aGarder, creerLigne);
        await enregistrerVersion(actif.programme.id, [...actif.version.seances, avecSupersets], 'edition');
      }
    }
    await terminerSeance(seance.id, { forme, note: note.trim() || undefined, decharge });
    onTermine('Séance enregistrée.');
  }

  return (
    <Feuille onFermer={onFermer}>
      <h2>Terminer la séance</h2>
      <div className="defile">
        <p className="secondaire">{texteDuree(dureeMinutes(seance))} · {nbSeries} série{nbSeries > 1 ? 's' : ''} · {faits.length} exercice{faits.length > 1 ? 's' : ''}</p>
        {Object.keys(volume).length > 0 && (
          <p className="info-exo"><span>Séries par muscle </span>
            {ORDRE_CIBLES.filter((c) => volume[c]).map((c) => `${nomCible(c)} ${formaterNombre(volume[c])}`).join(' · ')}</p>
        )}
        {progres.length > 0 && (
          <p className="info-exo" style={{ color: 'var(--vert-texte)' }}><span>Progrès du jour </span>{progres.map((e) => e.nom).join(' · ')}</p>
        )}
        <p className="etiquette-champ" style={{ marginTop: 16 }}>Forme du jour (facultatif)</p>
        <div className="notes-forme">
          {([1, 2, 3, 4, 5] as const).map((n) => (
            <button key={n} className={forme === n ? 'actif' : ''} onClick={() => setForme(forme === n ? undefined : n)}>{n}</button>
          ))}
        </div>
        <Interrupteur libelle="Séance de décharge" detail="Ne compte ni comme régression ni comme stagnation" actif={decharge} onChange={setDecharge} />
        <label className="etiquette-champ" htmlFor="note-seance" style={{ marginTop: 12 }}>Note</label>
        <textarea id="note-seance" className="champ-ligne" style={{ height: 70, paddingTop: 10 }} value={note} onChange={(e) => setNote(e.target.value)} />
        {seance.type === 'libre' && faits.length > 0 && (
          <>
            <Interrupteur libelle="Ajouter au programme actif" detail="Comme nouvelle séance, avec ces exercices" actif={versProgramme} onChange={setVersProgramme} />
            {versProgramme && <input className="champ-ligne" value={nomNouvelle} onChange={(e) => setNomNouvelle(e.target.value)} aria-label="Nom de la séance" />}
          </>
        )}
        {supersets.map((p, n) => {
          const absents = seance.type === 'libre' ? [] : [p.premierId, p.secondId].filter((id) => !lignesPrevues!.some((l) => l.exerciceId === id));
          return (
            <div key={`${p.premierId}+${p.secondId}`} className="garder-superset">
              <p className="etiquette-champ">Garder ce superset dans le programme ?</p>
              <p><b>{nom(p.premierId)} + {nom(p.secondId)}</b></p>
              {absents.length > 0 && (
                <p className="secondaire petit">Oui ajoute aussi à « {prevue!.seance.nom} » : {absents.map(nom).join(', ')}.</p>
              )}
              <Segments valeur={gardes[n] ?? ('' as never)} onChange={(v) => repondre(n, v)}
                options={[{ valeur: 'oui' as const, libelle: 'Oui' }, { valeur: 'non' as const, libelle: 'Non' }]} />
            </div>
          );
        })}
        {!abandon ? (
          <button className="lien danger" onClick={() => setAbandon(true)}>Abandonner la séance</button>
        ) : (
          <div className="message erreur">
            {nbSeries > 0 ? 'La séance partira dans « Supprimées récemment » (30 jours).' : 'La séance sera effacée.'}{' '}
            <button className="lien" onClick={async () => { await abandonnerSeance(seance.id); onTermine('Séance abandonnée.'); }}>Confirmer</button>
          </div>
        )}
      </div>
      <div className="boutons">
        <button className="bouton neutre" onClick={onFermer}>Continuer</button>
        <button className="bouton principal" onClick={terminer} disabled={enCours}>Enregistrer</button>
      </div>
    </Feuille>
  );
}
