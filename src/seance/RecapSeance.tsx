import { useState } from 'react';
import { formaterNombre } from '../domain/catalogue';
import { historiqueExercice, progresse } from '../domain/progression';
import { dureeMinutes, texteDuree } from '../domain/seance';
import type { Exercice, Muscle, Seance } from '../domain/types';
import { calculerVolume, seriesDeTravail } from '../domain/volume';
import { REGLES_DEFAUT } from '../domain/regles';
import { ORDRE_CIBLES } from '../programmes/VolumeCibles';
import { enregistrerVersion, versionActive } from '../services/programmes';
import { abandonnerSeance, terminerSeance } from '../services/seance';
import { Feuille } from '../ui/Feuille';
import { Interrupteur } from '../ui/controles';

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

  const faits = (seance.exercices ?? []).filter((e) => seriesDeTravail(e).length > 0);
  const nbSeries = faits.reduce((t, e) => t + seriesDeTravail(e).length, 0);
  const volume = calculerVolume([{ ...seance, fin: 'x' }], exercices, muscles, REGLES_DEFAUT.coefficients).parCible;
  const nomCible = (c: string) => (c === 'pecs' ? 'Pecs' : muscles.find((m) => m.id === c)?.nom ?? c);
  const progres = faits.map((e) => exercices.get(e.exerciceId)).filter((ex): ex is Exercice => {
    if (!ex) return false;
    const p = historiqueExercice(toutes, ex);
    return p.at(-1)?.seance.id === seance.id && progresse(p);
  });

  async function terminer() {
    setEnCours(true);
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
        await enregistrerVersion(actif.programme.id, [...actif.version.seances, nouvelle], 'edition');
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
