import { describe, expect, it } from 'vitest';
import {
  aPurger, allureKm, cleJour, decalerSeance, enCorbeille, evolutionMesure, grouperParMois, heureSerieAjoutee,
  joursRestants, lireDuree, listeHistorique, modifierSerie, resumeSeance, retirerExercice, texteAllure,
  texteDureeSaisie, titreSeance, totalNatation,
} from './historique';
import type { Seance } from './types';

const muscu = (id: string, jour: number, extra: Partial<Seance> = {}): Seance => ({
  id, type: 'programme', nomSeance: 'Push', decharge: false,
  debut: new Date(2026, 11, jour, 18).toISOString(), fin: new Date(2026, 11, jour, 19, 2).toISOString(),
  exercices: [
    { exerciceId: 'a', rangReel: 1, series: [
      { ts: new Date(2026, 11, jour, 18, 5).toISOString(), poids: 60, reps: 10, echauffement: false },
      { ts: new Date(2026, 11, jour, 18, 8).toISOString(), poids: 40, reps: 10, echauffement: true },
    ] },
    { exerciceId: 'b', rangReel: 2, series: [{ ts: new Date(2026, 11, jour, 18, 20).toISOString(), poids: 20, reps: 12, echauffement: false }] },
    { exerciceId: 'c', rangReel: 0, rangPrevu: 3, series: [] },
  ],
  ...extra,
});
const nage: Seance = {
  id: 'n', type: 'natation', decharge: false, debut: new Date(2026, 11, 3, 7).toISOString(), fin: new Date(2026, 11, 3, 8).toISOString(),
  natation: { lignes: [
    { nage: 'Crawl', distanceM: 1000, dureeSec: 1200, equipement: 'Aucun' },
    { nage: 'Brasse', distanceM: 500, dureeSec: 900, equipement: 'Palmes' },
  ], effort: 6 },
};
const course: Seance = {
  id: 'c', type: 'course', decharge: false, debut: new Date(2026, 10, 28, 9).toISOString(), fin: new Date(2026, 10, 28, 10).toISOString(),
  course: { distanceKm: 8.2, dureeSec: 2520, type: 'Footing' },
};

describe('listeHistorique', () => {
  const seances = [muscu('m1', 1), nage, course, muscu('m2', 5), muscu('ouverte', 6, { fin: undefined }), muscu('sup', 4, { supprimeeLe: '2026-12-05' })];
  it('séances terminées et non supprimées, plus récentes d\'abord', () => {
    expect(listeHistorique(seances).map((s) => s.id)).toEqual(['m2', 'n', 'm1', 'c']);
  });
  it('filtre muscu, natation, course', () => {
    expect(listeHistorique(seances, 'muscu').map((s) => s.id)).toEqual(['m2', 'm1']);
    expect(listeHistorique(seances, 'natation').map((s) => s.id)).toEqual(['n']);
    expect(listeHistorique(seances, 'course').map((s) => s.id)).toEqual(['c']);
  });
});

describe('corbeille', () => {
  const maintenant = new Date('2026-12-31T12:00:00Z');
  const s = [
    muscu('recente', 1, { supprimeeLe: '2026-12-30T12:00:00Z' }),
    muscu('limite', 1, { supprimeeLe: '2026-12-01T12:00:00Z' }),
    muscu('vieille', 1, { supprimeeLe: '2026-11-01T12:00:00Z' }),
    muscu('ok', 1),
  ];
  it('garde 30 jours, purge au-delà', () => {
    expect(enCorbeille(s, maintenant).map((x) => x.id)).toEqual(['recente']);
    expect(aPurger(s, maintenant)).toEqual(['limite', 'vieille']);
  });
  it('jours restants', () => {
    expect(joursRestants(s[0], maintenant)).toBe(29);
    expect(joursRestants(s[2], maintenant)).toBe(0);
  });
});

describe('résumés', () => {
  it('muscu : exercices faits, séries de travail, durée', () => {
    expect(resumeSeance(muscu('m', 1))).toBe('2 exos · 2 séries · 1 h 02');
  });
  it('natation : distance, durée, allure aux 100 m', () => {
    expect(totalNatation(nage.natation!.lignes)).toEqual({ distanceM: 1500, dureeSec: 2100 });
    expect(resumeSeance(nage)).toBe('1 500 m · 35 min · 2:20/100 m');
  });
  it('course : distance, durée, allure au km', () => {
    expect(texteAllure(allureKm(8.2, 2520)!)).toBe('5:07');
    expect(resumeSeance(course)).toBe('8,2 km · 42 min · 5:07/km · Footing');
  });
  it('titres', () => {
    expect(titreSeance(nage)).toBe('Natation');
    expect(titreSeance(muscu('m', 1))).toBe('Push');
  });
  it('groupe par mois', () => {
    const g = grouperParMois(listeHistorique([muscu('m1', 1), course]));
    expect(g.map((x) => [x.mois, x.seances.length])).toEqual([['décembre 2026', 1], ['novembre 2026', 1]]);
  });
});

describe('modifications', () => {
  it('décaler une séance déplace aussi les séries', () => {
    const s = decalerSeance(muscu('m', 1), new Date(2026, 11, 2, 7));
    expect(new Date(s.fin!).getHours()).toBe(8);
    expect(new Date(s.exercices![0].series[0].ts)).toEqual(new Date(2026, 11, 2, 7, 5));
  });
  it('modifier et supprimer une série, rangs recalculés', () => {
    const s = muscu('m', 1);
    const m = modifierSerie(s, 0, 0, { ...s.exercices![0].series[0], poids: 62.5 });
    expect(m.exercices![0].series[0].poids).toBe(62.5);
    const sansA = modifierSerie(modifierSerie(s, 0, 0, null), 0, 0, null);
    expect(sansA.exercices!.map((e) => e.rangReel)).toEqual([0, 1, 0]);
  });
  it('heure d\'une série ajoutée', () => {
    const s = muscu('m', 1);
    expect(heureSerieAjoutee(s, 1)).toEqual(new Date(2026, 11, 1, 18, 20, 30));
    expect(heureSerieAjoutee(s, 2)).toEqual(new Date(s.fin!));
  });
  it('retirer un exercice', () => {
    expect(retirerExercice(muscu('m', 1), 0).exercices!.map((e) => [e.exerciceId, e.rangReel])).toEqual([['b', 1], ['c', 0]]);
  });
});

describe('mesures et durées', () => {
  it('clé du jour en heure locale', () => {
    expect(cleJour(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
  it('évolution : dernière valeur et écart avec la précédente connue', () => {
    const m = [
      { date: '2026-12-01', poidsKg: 80.4, tourTailleCm: 85 },
      { date: '2026-12-07', poidsKg: 79.9 },
      { date: '2026-11-20', poidsKg: 81 },
    ];
    expect(evolutionMesure(m, 'poidsKg')).toEqual({ valeur: 79.9, date: '2026-12-07', ecart: -0.5 });
    expect(evolutionMesure(m, 'tourTailleCm')).toEqual({ valeur: 85, date: '2026-12-01', ecart: undefined });
    expect(evolutionMesure([], 'poidsKg')).toBeUndefined();
  });
  it('lire et écrire une durée', () => {
    expect(lireDuree('35')).toBe(2100);
    expect(lireDuree('35:20')).toBe(2120);
    expect(lireDuree('1:05:00')).toBe(3900);
    expect(lireDuree('abc')).toBe(0);
    expect(texteDureeSaisie(2120)).toBe('35:20');
    expect(texteDureeSaisie(3900)).toBe('1:05:00');
  });
});
