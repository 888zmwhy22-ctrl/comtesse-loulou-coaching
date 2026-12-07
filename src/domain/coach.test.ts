import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import { bilanPret, differencesRegles, feuilleCatalogue, feuillesCoach, indexCibles, lireReglesExcel, lireReglesJSON } from './coach';
import { REGLES_DEFAUT } from './regles';
import type { Exercice, Muscle, ReglesCoach, Seance } from './types';

const muscles = seed.muscles as Muscle[];
const exercices = seed.exercices as Exercice[];

describe('indexCibles', () => {
  it('identifiants, noms et pecs', () => {
    const c = indexCibles(muscles);
    expect(c('Pecs')).toBe('pecs');
    expect(c('epaules-laterales')).toBe('epaules-laterales');
    expect(c('Épaules latérales')).toBe('epaules-laterales');
    expect(c('Pecs haut')).toBeUndefined();
    expect(c('Obliques')).toBeUndefined();
  });
});

describe('lireReglesJSON', () => {
  it('lit cibles, réglages et justifications, complète avec les règles actuelles', () => {
    const r = lireReglesJSON(JSON.stringify({
      cibles: { Pecs: [14, 18], dorsaux: [10, 14] }, frequenceMin: 2, seuilStagnation: 4,
      justifications: { Pecs: 'Point faible' },
    }), muscles, REGLES_DEFAUT);
    if (!r.ok) throw new Error(r.erreur);
    expect(r.regles.cibles.pecs).toEqual([14, 18]);
    expect(r.regles.cibles.biceps).toEqual([12, 15]);
    expect(r.regles.seuilStagnation).toBe(4);
    expect(r.regles.coefficients).toEqual(REGLES_DEFAUT.coefficients);
    expect(r.regles.justifications).toEqual({ pecs: 'Point faible' });
    expect(r.avertissements[0]).toContain('10');
  });
  it('refuse un muscle inconnu, une cible incohérente, un JSON illisible', () => {
    expect(lireReglesJSON('{"cibles":{"Nuque":[1,2]}}', muscles, REGLES_DEFAUT)).toMatchObject({ ok: false });
    expect(lireReglesJSON('{"cibles":{"pecs":[15,12]}}', muscles, REGLES_DEFAUT)).toMatchObject({ ok: false });
    expect(lireReglesJSON('pas du json', muscles, REGLES_DEFAUT)).toMatchObject({ ok: false, erreur: 'Fichier JSON illisible.' });
    expect(lireReglesJSON('{}', muscles, REGLES_DEFAUT)).toMatchObject({ ok: false });
  });
});

describe('lireReglesExcel', () => {
  it('feuilles Cibles et Réglages', () => {
    const r = lireReglesExcel([
      { nom: 'Cibles', lignes: [['Muscle', 'Min', 'Max', 'Pourquoi'], ['Pecs', 14, 18, 'Priorité'], ['Mollets', '8', '10', '']] },
      { nom: 'Réglages', lignes: [['Paramètre', 'Valeur'], ['Fréquence min', 2], ['Seuil stagnation', 4], ['Coefficient secondaire', '0,5']] },
    ], muscles, REGLES_DEFAUT);
    if (!r.ok) throw new Error(r.erreur);
    expect(r.regles.cibles.mollets).toEqual([8, 10]);
    expect(r.regles.seuilStagnation).toBe(4);
    expect(r.regles.justifications).toEqual({ pecs: 'Priorité' });
  });
  it('colonnes manquantes ou muscle inconnu', () => {
    expect(lireReglesExcel([{ nom: 'Cibles', lignes: [['Muscle', 'Min']] }], muscles, REGLES_DEFAUT)).toMatchObject({ ok: false });
    expect(lireReglesExcel([{ nom: 'Cibles', lignes: [['Muscle', 'Min', 'Max'], ['Nuque', 1, 2]] }], muscles, REGLES_DEFAUT))
      .toMatchObject({ ok: false, erreur: 'Ligne 2 : muscle inconnu « Nuque ».' });
  });
});

describe('differencesRegles', () => {
  it('liste ce qui change', () => {
    const apres = { ...REGLES_DEFAUT, cibles: { ...REGLES_DEFAUT.cibles, pecs: [14, 18] as [number, number] }, seuilStagnation: 4 };
    expect(differencesRegles(REGLES_DEFAUT, apres, (c) => c)).toEqual(['pecs : 12–15 → 14–18', 'Seuil de stagnation : 3 → 4 séances']);
  });
});

describe('bilanPret', () => {
  const c = (fin: string) => ({ debut: fin, fin, seances: [] });
  it('2 cycles terminés depuis le dernier envoi', () => {
    expect(bilanPret([c('2026-11-01'), c('2026-11-15')])).toBe(true);
    expect(bilanPret([c('2026-11-01'), c('2026-11-15')], '2026-11-10')).toBe(false);
    expect(bilanPret([c('2026-11-01'), c('2026-11-15'), c('2026-11-29')], '2026-11-10')).toBe(true);
  });
});

describe('feuillesCoach', () => {
  const seances: Seance[] = [
    {
      id: 'a', type: 'programme', nomSeance: 'Push', decharge: false, forme: 4,
      debut: '2026-11-30T17:00:00.000Z', fin: '2026-11-30T18:00:00.000Z',
      exercices: [
        { exerciceId: 'butterfly', rangReel: 1, rangPrevu: 2, series: [
          { ts: '2026-11-30T17:05:00.000Z', poids: 30, reps: 12, echauffement: true },
          { ts: '2026-11-30T17:08:00.000Z', poids: 60, reps: 12, echauffement: false },
        ], gene: { zone: 'epaule', intensite: 1 } },
      ],
    },
    { id: 'n', type: 'natation', decharge: false, debut: '2026-12-01T07:00:00.000Z', fin: '2026-12-01T08:00:00.000Z',
      natation: { lignes: [{ nage: 'Crawl', distanceM: 1000, dureeSec: 1200, equipement: 'Aucun' }], effort: 5 } },
    { id: 'c', type: 'course', decharge: false, debut: '2026-12-02T07:00:00.000Z', fin: '2026-12-02T08:00:00.000Z',
      course: { distanceKm: 10, dureeSec: 3000, type: 'Footing' } },
    { id: 'sup', type: 'libre', decharge: false, debut: '2026-12-02T07:00:00.000Z', fin: 'x', supprimeeLe: 'x', exercices: [] },
  ];
  const f = feuillesCoach({ seances, exercices, muscles, mesures: [{ date: '2026-12-01', poidsKg: 80 }], regles: [] as ReglesCoach[] });
  const feuille = (nom: string) => f.find((x) => x.nom === nom)!.lignes;

  it('une ligne par série, échauffement signalé, 1RM pour les séries de travail', () => {
    const s = feuille('Séries');
    expect(s).toHaveLength(3);
    expect(s[1].slice(11, 15)).toEqual(['', 'oui', 30, 12]);
    expect(s[2][17]).toBe(84);
    expect(s[2][5]).toBe('Butterfly');
  });
  it('séances, natation, course, mesures, gênes, volume', () => {
    expect(feuille('Séances')).toHaveLength(4);
    expect(feuille('Natation')[2]).toEqual(['2026-12-01', 'Total', 1000, 20, '', '', '']);
    expect(feuille('Course')[1]).toEqual(['2026-12-02', 'Footing', 10, 50, 5, '']);
    expect(feuille('Mesures')[1]).toEqual(['2026-12-01', 80, '']);
    expect(feuille('Gênes')[1]).toEqual(['2026-11-30', 'Butterfly', 'epaule', 1]);
    const pecs = feuille('Volume').find((l) => l[1] === 'Pecs')!;
    expect(pecs.slice(2, 6)).toEqual([1, 12, 15, 1]);
  });
  it('feuille Catalogue : identifiant permanent, catégorie, muscles, alias, créé dans l’app', () => {
    const c = feuille('Catalogue');
    expect(c[0]).toEqual([
      'ID', 'Nom', 'Catégorie', 'Groupe', 'Matériel', 'Marque', 'Type de charge', 'Unilatéral', 'Pas de charge',
      'Muscle principal', 'Secondaires', 'Tertiaires', 'Stabilisateurs', 'Alias', "Créé dans l'app",
      'Ordre routine', 'Mesure', 'Durée (s)', 'Reps', 'Séries', 'Par côté', 'Consigne',
    ]);
    expect(c).toHaveLength(exercices.length + 1);
    const butterfly = c.find((l) => l[0] === 'butterfly')!;
    expect(butterfly.slice(1, 3)).toEqual(['Butterfly', 'Muscu']);
    expect(butterfly[9]).toBe('Pecs milieu');
    expect(butterfly.slice(15)).toEqual(['', '', '', '', '', '', '']);
    const g = feuilleCatalogue([{ ...exercices[0], id: 'mon-exo-ab12', alias: ['A', 'B'], creeDansApp: true }], muscles);
    expect(g[1].slice(13, 15)).toEqual(['A, B', 'oui']);
  });
  it('feuille Catalogue : exercices de routine avec leur catégorie, leur ordre et leur mesure', () => {
    const base = { ...exercices[0], groupe: '', muscles: [], note: undefined };
    const g = feuilleCatalogue([
      { ...base, id: 'pigeon', nom: 'Pigeon', categorie: 'mobilite', mesure: 'reps', repsRoutine: 3, seriesRoutine: 2, parCote: true, ordreRoutine: 2, note: 'Dos droit' },
      { ...base, id: 'chat', nom: 'Chat-vache', categorie: 'mobilite', dureeSec: 45, ordreRoutine: 1 },
      { ...base, id: 'jj', nom: 'Jumping jacks', categorie: 'echauffement' },
      { ...base, id: 'papillon', nom: 'Papillon', categorie: 'etirement', horsRoutine: true },
      exercices[0],
    ], muscles);
    expect(g.map((l) => l[0])).toEqual(['ID', exercices[0].id, 'jj', 'chat', 'pigeon', 'papillon']);
    expect(g[5].slice(2, 3).concat(g[5].slice(15, 16))).toEqual(['Étirements', 'Retiré']);
    expect(g[2].slice(2, 3).concat(g[2].slice(15))).toEqual(['Échauffement', 1, 'Durée', 60, '', 1, 'Non', '']);
    expect(g[3].slice(15)).toEqual([1, 'Durée', 45, '', 1, 'Non', '']);
    expect(g[4][2]).toBe('Mobilité');
    expect(g[4].slice(15)).toEqual([2, 'Reps', '', 3, 2, 'Oui', 'Dos droit']);
  });
  it('filtre par date de départ', () => {
    const g = feuillesCoach({ seances, exercices, muscles, mesures: [], regles: [], depuis: new Date('2026-12-01T00:00:00Z') });
    expect(g.find((x) => x.nom === 'Séries')!.lignes).toHaveLength(1);
  });
});
