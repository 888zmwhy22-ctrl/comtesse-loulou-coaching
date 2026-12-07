import { useState } from 'react';
import { formaterNombre, lireNombre } from '../domain/catalogue';
import {
  allure100m, allureKm, lireDuree, texteAllure, texteDureeSaisie, totalNatation,
} from '../domain/historique';
import type { Seance } from '../domain/types';
import { enregistrerSeance } from '../services/historique';
import { nouvelId } from '../services/programmes';
import { EnTete, IconeCroix } from '../ui/controles';
import { EQUIPEMENTS, NAGES, TYPES_COURSE, depuisChampDate, versChampDate } from './format';

type Ligne = { nage: string; distance: string; duree: string; equipement: string };

const ligneVide = (nage = 'Crawl'): Ligne => ({ nage, distance: '', duree: '', equipement: 'Aucun' });

/** Saisie (ou modification) d'une séance de natation ou de course. */
export function FormActivite({ type, seance, onFermer }: {
  type: 'natation' | 'course'; seance?: Seance; onFermer: (texte?: string) => void;
}) {
  const [debut, setDebut] = useState(versChampDate(seance?.debut ?? new Date().toISOString()));
  const [note, setNote] = useState(seance?.note ?? '');
  const [lignes, setLignes] = useState<Ligne[]>(
    seance?.natation?.lignes.map((l) => ({
      nage: l.nage, distance: String(l.distanceM), duree: texteDureeSaisie(l.dureeSec), equipement: l.equipement,
    })) ?? [ligneVide()],
  );
  const [effort, setEffort] = useState<number | undefined>(seance?.natation?.effort);
  const [distanceKm, setDistanceKm] = useState(seance?.course ? formaterNombre(seance.course.distanceKm) : '');
  const [dureeCourse, setDureeCourse] = useState(seance?.course ? texteDureeSaisie(seance.course.dureeSec) : '');
  const [typeCourse, setTypeCourse] = useState(seance?.course?.type ?? 'Footing');

  const lignesLues = lignes
    .map((l) => ({ nage: l.nage, distanceM: Math.round(lireNombre(l.distance) || 0), dureeSec: lireDuree(l.duree), equipement: l.equipement }))
    .filter((l) => l.distanceM > 0);
  const total = totalNatation(lignesLues);
  const km = lireNombre(distanceKm) || 0;
  const secCourse = lireDuree(dureeCourse);
  const valide = type === 'natation' ? lignesLues.length > 0 : km > 0;
  const allure = type === 'natation' ? allure100m(total.distanceM, total.dureeSec) : allureKm(km, secCourse);

  async function enregistrer() {
    const d = depuisChampDate(debut) ?? new Date();
    const duree = type === 'natation' ? total.dureeSec : secCourse;
    const base: Seance = seance ?? { id: nouvelId(), debut: d.toISOString(), type, decharge: false };
    await enregistrerSeance({
      ...base,
      debut: d.toISOString(),
      fin: new Date(d.getTime() + (duree || 60) * 1000).toISOString(),
      note: note.trim() || undefined,
      natation: type === 'natation' ? { lignes: lignesLues, effort } : undefined,
      course: type === 'course' ? { distanceKm: km, dureeSec: secCourse, type: typeCourse } : undefined,
    });
    onFermer(seance ? 'Modifications enregistrées.' : type === 'natation' ? 'Natation enregistrée.' : 'Course enregistrée.');
  }

  const majLigne = (i: number, patch: Partial<Ligne>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <>
      <EnTete titre={type === 'natation' ? 'Natation' : 'Course'} onRetour={() => onFermer()} retourLibelle="Annuler"
        action={<button className="bouton principal petit" disabled={!valide} onClick={enregistrer}>Enregistrer</button>} />

      <section className="champ-carte">
        <div className="ligne-champ" style={{ borderTop: 'none' }}>
          <span>Date et heure</span>
          <input type="datetime-local" className="champ-texte" value={debut} onChange={(e) => setDebut(e.target.value)} />
        </div>
      </section>

      {type === 'natation' ? (
        <>
          {lignes.map((l, i) => (
            <section key={i} className="champ-carte">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="etiquette-champ" style={{ margin: 0 }}>Bloc {i + 1}</span>
                {lignes.length > 1 && (
                  <button className="fermer" aria-label={`Retirer le bloc ${i + 1}`} onClick={() => setLignes(lignes.filter((_, j) => j !== i))}><IconeCroix taille={16} /></button>
                )}
              </div>
              <div className="puces" style={{ margin: '8px 0' }}>
                {NAGES.map((n) => (
                  <button key={n} className={`puce-action ${l.nage === n ? 'actif-bleu' : ''}`} onClick={() => majLigne(i, { nage: n })}>{n}</button>
                ))}
              </div>
              <div className="ligne-champ">
                <span>Distance (m)</span>
                <input className="champ-texte" inputMode="numeric" placeholder="500" value={l.distance}
                  aria-label={`Distance du bloc ${i + 1}`} onChange={(e) => majLigne(i, { distance: e.target.value })} />
              </div>
              <div className="ligne-champ">
                <span>Durée (min:s)</span>
                <input className="champ-texte" inputMode="decimal" placeholder="12:30" value={l.duree}
                  aria-label={`Durée du bloc ${i + 1}`} onChange={(e) => majLigne(i, { duree: e.target.value })} />
              </div>
              <div className="ligne-champ">
                <span>Équipement</span>
                <select className="champ-texte" value={l.equipement} onChange={(e) => majLigne(i, { equipement: e.target.value })}>
                  {EQUIPEMENTS.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
            </section>
          ))}
          <button className="ajout-pointille" onClick={() => setLignes([...lignes, ligneVide(lignes.at(-1)?.nage)])}>+ Ajouter un bloc</button>

          <section className="champ-carte" style={{ marginTop: 10 }}>
            <span className="etiquette-champ">Effort ressenti (facultatif)</span>
            <div className="notes-forme" style={{ gridTemplateColumns: 'repeat(10, 1fr)', gap: 4 }}>
              {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
                <button key={n} className={effort === n ? 'actif' : ''} style={{ minHeight: 44, fontSize: 15 }}
                  onClick={() => setEffort(effort === n ? undefined : n)}>{n}</button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="champ-carte">
          <div className="puces" style={{ marginBottom: 8 }}>
            {TYPES_COURSE.map((t) => (
              <button key={t} className={`puce-action ${typeCourse === t ? 'actif-bleu' : ''}`} onClick={() => setTypeCourse(t)}>{t}</button>
            ))}
          </div>
          <div className="ligne-champ">
            <span>Distance (km)</span>
            <input className="champ-texte" inputMode="decimal" placeholder="8,2" value={distanceKm} aria-label="Distance"
              onChange={(e) => setDistanceKm(e.target.value)} />
          </div>
          <div className="ligne-champ">
            <span>Durée (min:s)</span>
            <input className="champ-texte" inputMode="decimal" placeholder="42:00" value={dureeCourse} aria-label="Durée"
              onChange={(e) => setDureeCourse(e.target.value)} />
          </div>
        </section>
      )}

      <section className="champ-carte">
        <span className="etiquette-champ">Note</span>
        <textarea className="champ-note" value={note} placeholder="Facultatif" onChange={(e) => setNote(e.target.value)} />
      </section>

      <p className="secondaire petit" style={{ textAlign: 'center' }}>
        {type === 'natation'
          ? `Total ${formaterNombre(total.distanceM)} m${allure ? ` · ${texteAllure(allure)}/100 m` : ''}`
          : allure ? `Allure ${texteAllure(allure)}/km` : 'Durée : « 42 » = 42 minutes, ou « 42:30 ».'}
      </p>
    </>
  );
}
