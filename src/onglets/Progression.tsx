import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formaterNombre } from '../domain/catalogue';
import {
  enStagnation, evolutionCourbe, graduations, historiqueExercice, pointsCourbe, pretAMonter, type ModeCourbe, type PointCourbe,
} from '../domain/progression';
import { reglesEnVigueur } from '../domain/regles';
import { texteSerie } from '../domain/seance';

import { ChoixExercice } from '../ui/ChoixExercice';
import { IconeProgression } from '../ui/icones';
import { Segments } from '../ui/controles';

const court = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '');

export function Progression({ exerciceId, onChoisir }: { exerciceId?: string; onChoisir: (id: string) => void }) {
  const d = useLiveQuery(async () => ({
    exercices: (await db.exercices.toArray()).filter((e) => e.categorie === 'muscu'),
    seances: (await db.seances.toArray()).filter((s) => s.fin && !s.supprimeeLe),
    regles: await db.reglesCoach.toArray(),
  }), []);
  const [choix, setChoix] = useState(false);
  const [modeChoisi, setMode] = useState<ModeCourbe | null>(null);

  if (!d) return null;

  // Exercices ayant un historique, du plus récemment fait au plus ancien.
  const derniereFois = new Map<string, number>();
  for (const s of d.seances) for (const se of s.exercices ?? []) {
    if (!se.series.some((x) => !x.echauffement)) continue;
    derniereFois.set(se.exerciceId, Math.max(derniereFois.get(se.exerciceId) ?? 0, Date.parse(s.debut)));
  }
  const avecHistorique = [...derniereFois.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const ex = d.exercices.find((e) => e.id === exerciceId) ?? d.exercices.find((e) => e.id === avecHistorique[0]);

  const selecteur = (
    <button className="carte selecteur-exo" onClick={() => setChoix(true)} aria-haspopup="dialog">
      <span>
        <span className="secondaire petit">Exercice</span>
        <b>{ex?.nom ?? 'Choisir un exercice'}</b>
      </span>
      <span className="fleche" aria-hidden="true">▾</span>
    </button>
  );
  const feuille = choix && (
    <ChoixExercice titre="Exercice" exercices={d.exercices} suggestions={avecHistorique.slice(0, 8)} texteSuggestions="Faits récemment"
      onFermer={() => setChoix(false)} onChoisir={(id) => { setChoix(false); setMode(null); onChoisir(id); }} />
  );

  if (!ex) {
    return (
      <>
        <h1 className="titre-page">Progression</h1>
        <section className="carte vide">
          <div className="icone-vide"><IconeProgression /></div>
          <p className="secondaire">La courbe de chaque exercice apparaîtra ici après tes premières séances.</p>
        </section>
      </>
    );
  }

  const sansCharge = ex.typeCharge !== 'externe';
  const modes: { valeur: ModeCourbe; libelle: string }[] = sansCharge
    ? [{ valeur: 'charge', libelle: ex.typeCharge === 'assiste' ? 'Assistance / lest' : 'Lest' }, { valeur: 'reps', libelle: 'Reps' }]
    : [{ valeur: '1rm', libelle: '1RM estimé' }, { valeur: 'charge', libelle: 'Meilleure charge' }];
  const mode = modeChoisi && modes.some((m) => m.valeur === modeChoisi) ? modeChoisi : modes[0].valeur;
  const points = pointsCourbe(d.seances, ex, mode);
  const evolution = evolutionCourbe(points);
  const passages = historiqueExercice(d.seances, ex);
  const pret = pretAMonter(passages, ex, ex.repsMax);
  const stagne = enStagnation(passages, reglesEnVigueur(d.regles, new Date()).seuilStagnation);
  const unite = mode === 'reps' ? 'reps' : 'kg';

  return (
    <>
      <h1 className="titre-page">Progression</h1>
      {selecteur}
      <Segments options={modes} valeur={mode} onChange={setMode} />

      {points.length === 0 ? (
        <section className="carte vide" style={{ marginTop: 12 }}><p className="secondaire">Pas encore de série de travail pour cet exercice.</p></section>
      ) : (
        <section className="carte" style={{ marginTop: 12 }}>
          <div className="resume-courbe">
            <div>
              <span className="secondaire petit">Dernière séance</span>
              <b>{formaterNombre(points.at(-1)!.valeur)} <small>{unite}</small></b>
            </div>
            {evolution && (
              <div style={{ textAlign: 'right' }}>
                <span className="secondaire petit">Depuis le {court(points.find((p) => !p.decharge)!.date)}</span>
                <b className={evolution.ecart > 0 ? 'hausse' : evolution.ecart < 0 ? 'baisse' : ''}>
                  {evolution.ecart > 0 ? '+' : evolution.ecart < 0 ? '−' : '±'}{formaterNombre(Math.abs(evolution.ecart))} <small>{unite}</small>
                </b>
              </div>
            )}
          </div>
          <Courbe points={points} />
          <div className="puces" style={{ marginTop: 8 }}>
            {pret && <span className="etiquette" style={{ background: 'var(--vert-doux)', color: 'var(--vert-texte)' }}>Prêt à monter : {formaterNombre(pret.nouvelleCharge)} kg</span>}
            {stagne && <span className="etiquette" style={{ background: 'var(--orange-doux)', color: 'var(--orange-texte)' }}>Stagne</span>}
            {points.some((p) => p.decharge) && <span className="etiquette">○ séance de décharge</span>}
          </div>
        </section>
      )}

      {passages.length > 0 && (
        <>
          <h2 className="titre-section">5 dernières séances</h2>
          <div className="liste">
            {passages.slice(-5).reverse().map((p) => (
              <div key={p.seance.id} className="ligne-lien" style={{ cursor: 'default' }}>
                <span className="corps">
                  <p className="titre" style={{ fontSize: 15 }}>{court(p.date)}{p.seance.decharge ? ' · décharge' : ''}</p>
                  <p className="sous">{p.se.series.filter((s) => !s.echauffement).map(texteSerie).join(' · ')}</p>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {feuille}
    </>
  );
}

/** Courbe SVG maison : points reliés, axe vertical gradué, dates aux extrémités. */
function Courbe({ points }: { points: PointCourbe[] }) {
  const L = 340, H = 180, gauche = 34, droite = 10, haut = 10, bas = 24;
  const valeurs = points.map((p) => p.valeur);
  const g = graduations(Math.min(...valeurs), Math.max(...valeurs));
  const min = g[0], max = g[g.length - 1];
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points.at(-1)!.date);
  const x = (iso: string) => (t1 === t0 ? (gauche + L - droite) / 2 : gauche + ((Date.parse(iso) - t0) / (t1 - t0)) * (L - gauche - droite));
  const y = (v: number) => haut + (1 - (v - min) / (max - min || 1)) * (H - haut - bas);
  const normaux = points.filter((p) => !p.decharge);
  const chemin = normaux.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.valeur).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="courbe" role="img" aria-label="Courbe de progression">
      {g.map((v) => (
        <g key={v}>
          <line x1={gauche} x2={L - droite} y1={y(v)} y2={y(v)} stroke="#EEF0F4" />
          <text x={gauche - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#5B6476">{formaterNombre(v)}</text>
        </g>
      ))}
      <path d={chemin} fill="none" stroke="#1F4BFF" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p) => (
        <circle key={p.seanceId} cx={x(p.date)} cy={y(p.valeur)} r={p.decharge ? 4 : 3.5}
          fill={p.decharge ? '#fff' : '#1F4BFF'} stroke="#1F4BFF" strokeWidth={p.decharge ? 1.5 : 0} />
      ))}
      <text x={gauche} y={H - 6} fontSize="10" fill="#5B6476">{court(points[0].date)}</text>
      {points.length > 1 && <text x={L - droite} y={H - 6} fontSize="10" fill="#5B6476" textAnchor="end">{court(points.at(-1)!.date)}</text>}
    </svg>
  );
}

