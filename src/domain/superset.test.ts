import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import {
  coupler, decoupler, dejaEnSuperset, garderSupersets, incompatibles, ligneDepuisSeance, partenaire, placerSuperset,
  remplacerDansSuperset, suiteSuperset, supersetActif, supersetsFaits,
} from './superset';
import type { Exercice, ExerciceProgramme, Seance } from './types';

const serie = (echauffement = false) => ({ ts: '2026-12-23T18:00:00Z', poids: 20, reps: 10, echauffement });
const seance = (series: Record<string, number>): Seance => ({
  id: 's', debut: '2026-12-23T18:00:00Z', type: 'programme', nomSeance: 'Push', decharge: false,
  exercices: Object.entries(series).map(([exerciceId, n], i) => ({
    exerciceId, rangPrevu: i + 1, rangReel: 0, series: Array.from({ length: n }, () => serie()),
  })),
});
const ajoute = (s: Seance, id: string): Seance =>
  ({ ...s, exercices: s.exercices!.map((e) => (e.exerciceId === id ? { ...e, series: [...e.series, serie()] } : e)) });
/** Déroule une séance : valide des séries en suivant l'app, et note où elle va et si le repos démarre. */
function derouler(depart: Seance, premier: string, prevues: Record<string, number>, max = 20) {
  let s = depart; let id = premier; const journal: string[] = [];
  for (let k = 0; k < max; k++) {
    s = ajoute(s, id);
    const suite = suiteSuperset(s, id, (x) => s.exercices!.find((e) => e.exerciceId === x)!.series.length >= (prevues[x] ?? Infinity));
    if (!suite) break;
    journal.push(`${id}→${suite.versId}${suite.repos ? ' repos' : ''}`);
    s = suite.seance; id = suite.versId;
    if (!supersetActif(s, id)) break;
  }
  return { s, journal };
}

describe('couplage en séance', () => {
  it('couple deux exercices de la séance, sans la modifier autrement', () => {
    const s = coupler(seance({ a: 0, b: 0, c: 0 }), 'a', 'c');
    expect(s.exercices!.map((e) => e.exerciceId)).toEqual(['a', 'b', 'c']);
    expect(partenaire(supersetActif(s, 'c')!, 'c')).toBe('a');
    expect(supersetActif(s, 'b')).toBeUndefined();
  });
  it('ajoute à la fin un exercice du catalogue absent de la séance', () => {
    const s = coupler(seance({ a: 0, b: 0 }), 'a', 'x');
    expect(s.exercices!.at(-1)).toEqual({ exerciceId: 'x', rangReel: 0, series: [] });
  });
  it('refuse un exercice avec lui-même ou déjà couplé', () => {
    const s = coupler(seance({ a: 0, b: 0, c: 0 }), 'a', 'b');
    expect(coupler(s, 'c', 'b')).toBe(s);
    expect(coupler(s, 'c', 'c')).toBe(s);
  });
  it('alterne, repos après le second seulement, et finit le dernier tour avant de s’arrêter', () => {
    const { s, journal } = derouler(coupler(seance({ a: 0, b: 0 }), 'a', 'b'), 'a', { a: 2, b: 2 });
    expect(journal).toEqual(['a→b', 'b→a repos', 'a→b', 'b→b repos']);
    expect(supersetActif(s, 'a')).toBeUndefined();
  });
  it('s’arrête quand le second a fini : retour au premier, seul', () => {
    const { s, journal } = derouler(coupler(seance({ a: 0, b: 0 }), 'a', 'b'), 'a', { a: 3, b: 1 });
    expect(journal).toEqual(['a→b', 'b→a repos']);
    expect(supersetActif(s, 'a')).toBeUndefined();
  });
  it('s’arrête quand le premier a fini : on reste sur le second', () => {
    expect(derouler(coupler(seance({ a: 0, x: 0 }), 'a', 'x'), 'a', { a: 2 }).journal).toEqual(['a→x', 'x→a repos', 'a→x', 'x→x repos']);
  });
  it('sans nombre de séries prévu, continue jusqu’à « Découpler »', () => {
    const { s, journal } = derouler(coupler(seance({ a: 0, b: 0 }), 'a', 'b'), 'a', {}, 12);
    expect(journal).toHaveLength(12);
    expect(suiteSuperset(decoupler(s, 'b'), 'a', () => false)).toBeUndefined();
  });
  it('remplacer un exercice couplé garde le couplage, à la même place', () => {
    const s = coupler(seance({ a: 0, b: 0, x: 0 }), 'a', 'b');
    expect(supersetActif(remplacerDansSuperset(s, 'a', 'x'), 'x')).toMatchObject({ premierId: 'x', secondId: 'b' });
    expect(supersetActif(remplacerDansSuperset(s, 'b', 'x'), 'x')).toMatchObject({ premierId: 'a', secondId: 'x' });
    expect(supersetActif(remplacerDansSuperset(s, 'a', 'b'), 'b')).toBeUndefined();
  });
});

describe('supersets proposés à la fin', () => {
  it('seulement si un tour complet a été fait, même après découplage', () => {
    const depart = coupler(seance({ a: 0, b: 0 }), 'a', 'b');
    expect(supersetsFaits(decoupler(ajoute(depart, 'a'), 'a'))).toEqual([]);
    const { s } = derouler(depart, 'a', {}, 2);
    expect(supersetsFaits(decoupler(s, 'a'))).toEqual([{ premierId: 'a', secondId: 'b', actif: false, fait: true }]);
    // Recouplé dans l'autre sens : une seule proposition.
    expect(supersetsFaits(coupler(decoupler(s, 'a'), 'b', 'a'))).toHaveLength(1);
  });
  it('signale deux supersets qui partagent un exercice', () => {
    expect(incompatibles({ premierId: 'a', secondId: 'b' }, { premierId: 'c', secondId: 'a' })).toBe(true);
    expect(incompatibles({ premierId: 'a', secondId: 'b' }, { premierId: 'c', secondId: 'd' })).toBe(false);
  });
});

describe('superset gardé dans le programme', () => {
  const l = (exerciceId: string, ordre: number, supersetAvecSuivant?: boolean): ExerciceProgramme =>
    ({ exerciceId, ordre, series: 3, repsMin: 8, repsMax: 12, reposSec: 90, supersetAvecSuivant, note: `note ${exerciceId}` });
  const creer = (id: string) => l(id, 0);
  const vue = (x: ExerciceProgramme[]) => x.map((e) => `${e.ordre}${e.exerciceId}${e.supersetAvecSuivant ? '+' : ''}`).join(' ');
  const abcd = [l('a', 1), l('b', 2), l('c', 3), l('d', 4)];

  it('rapproche le second du premier, dans les deux sens, sans toucher à l’original', () => {
    expect(vue(placerSuperset(abcd, { premierId: 'a', secondId: 'c' }, creer))).toBe('1a+ 2c 3b 4d');
    expect(vue(placerSuperset(abcd, { premierId: 'd', secondId: 'b' }, creer))).toBe('1a 2c 3d+ 4b');
    expect(vue(abcd)).toBe('1a 2b 3c 4d');
    expect(placerSuperset(abcd, { premierId: 'a', secondId: 'c' }, creer)[1]).toMatchObject({ series: 3, note: 'note c' });
  });
  it('ajoute l’exercice absent à côté de l’autre, ou les deux à la fin', () => {
    expect(vue(placerSuperset(abcd, { premierId: 'b', secondId: 'x' }, creer))).toBe('1a 2b+ 3x 4c 5d');
    expect(vue(placerSuperset(abcd, { premierId: 'x', secondId: 'b' }, creer))).toBe('1a 2x+ 3b 4c 5d');
    expect(vue(placerSuperset([l('a', 1)], { premierId: 'x', secondId: 'y' }, creer))).toBe('1a 2x+ 3y');
  });
  it('retire les anciens supersets des deux exercices et garde ceux des autres', () => {
    const lignes = [l('a', 1, true), l('b', 2), l('c', 3, true), l('d', 4), l('e', 5, true), l('f', 6)];
    expect(vue(placerSuperset(lignes, { premierId: 'a', secondId: 'd' }, creer))).toBe('1a+ 2d 3b 4c 5e+ 6f');
  });
  it('reconnaît un superset déjà dans le programme', () => {
    const lignes = [l('a', 1, true), l('b', 2), l('c', 3)];
    expect(dejaEnSuperset(lignes, { premierId: 'b', secondId: 'a' })).toBe(true);
    expect(dejaEnSuperset(lignes, { premierId: 'b', secondId: 'c' })).toBe(false);
  });
  it('ne change que la séance concernée', () => {
    const seances = [{ nom: 'Push', ordre: 1, exercices: abcd }, { nom: 'Pull', ordre: 2, exercices: abcd }];
    const res = garderSupersets(seances, 'push', [{ premierId: 'a', secondId: 'd' }, { premierId: 'b', secondId: 'c' }], creer);
    expect(vue(res[0].exercices)).toBe('1a+ 2d 3b+ 4c');
    expect(res[1]).toBe(seances[1]);
  });
  it('un exercice hors programme reprend les séries de travail du jour et sa fiche', () => {
    const ex = (seed.exercices as Exercice[]).find((e) => e.id === 'butterfly')!;
    const s = seance({ butterfly: 3 });
    s.exercices![0].series.unshift(serie(true));
    expect(ligneDepuisSeance(s, ex)).toMatchObject({ exerciceId: 'butterfly', series: 3, repsMin: ex.repsMin, reposSec: ex.reposSec });
  });
});
