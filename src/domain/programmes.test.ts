import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import { COEFFICIENTS_DEFAUT } from './catalogue';
import {
  COLONNES, comparerVersions, construireVersion, derniereVersion, exerciceDepuisLigne, indexMuscles,
  lignesExport, lireLignesProgramme, rapprocherExercices, volumeProgramme,
} from './programmes';
import type { Exercice, Muscle, VersionProgramme } from './types';

const muscles = seed.muscles as Muscle[];
const catalogue = seed.exercices as Exercice[];
const parId = new Map(catalogue.map((e) => [e.id, e]));

const feuille: unknown[][] = [
  [...COLONNES],
  ['Grand Loulou', 'Full Push', 2, 'Butterfly', 'Pecs milieu', '', '', '', 'Externe', 3, 10, 15, 40, 90, '', ''],
  ['Grand Loulou', 'Full Push', 1, 'développé incliné CONVERGENT', 'Pecs haut', 'Triceps', '', '', '', 4, 8, 12, '60', '', 'oui', 'Siège 4'],
  ['Grand Loulou', 'Full Pull', 1, 'Tractions', 'Dorsaux', 'Biceps', '', 'Abdos', 'Assisté', 3, 6, 12, -20, 120, '', ''],
  [],
  ['Grand Loulou', 'Full Pull', 2, 'Curl araignée', 'Biceps', 'Avant-bras', '', '', '', 3, 10, 12, '', 60, '', ''],
];

describe('indexMuscles', () => {
  it('reconnaît noms, identifiants et alias', () => {
    const m = indexMuscles(muscles);
    expect(m('Épaules latérales')).toBe('epaules-laterales');
    expect(m('epaules-laterales')).toBe('epaules-laterales');
    expect(m('PECS')).toBe('pecs-milieu');
    expect(m('Avant-bras')).toBe('brachial-avant-bras');
    expect(m('oreilles')).toBeUndefined();
  });
});

describe('lireLignesProgramme', () => {
  it('lit les lignes, ignore les vides, applique les valeurs par défaut', () => {
    const { lignes, erreurs } = lireLignesProgramme(feuille, muscles);
    expect(erreurs).toEqual([]);
    expect(lignes).toHaveLength(4);
    expect(lignes[1]).toMatchObject({
      numero: 3, ordre: 1, typeCharge: 'externe', poidsCible: 60, reposSec: 120, superset: true,
      musclePrincipal: 'pecs-haut', musclesSecondaires: ['triceps'], note: 'Siège 4',
    });
    expect(lignes[2]).toMatchObject({ typeCharge: 'assiste', poidsCible: -20, stabilisateurs: ['abdos'] });
  });

  it('signale les colonnes absentes', () => {
    const { erreurs } = lireLignesProgramme([['Programme', 'Exercice']], muscles);
    expect(erreurs[0].message).toContain('Séance');
  });

  it('écarte et signale les lignes incomplètes, avec leur numéro', () => {
    const f = [[...COLONNES],
      ['P', 'Push', 1, 'Butterfly', '', '', '', '', '', 'trois', 10, 8, '', '', '', ''],
      ['P', 'Push', 2, 'Dips', 'Pecs bas', 'Oreilles', '', '', 'Volant', 3, 8, 12, '', '', '', ''],
    ];
    const { lignes, erreurs } = lireLignesProgramme(f, muscles);
    expect(lignes).toEqual([]);
    expect(erreurs[0]).toMatchObject({ ligne: 2 });
    expect(erreurs[0].message).toContain('séries invalides');
    expect(erreurs[0].message).toContain('reps max invalides');
    expect(erreurs[1].message).toContain('muscle inconnu « Oreilles »');
    expect(erreurs[1].message).toContain('type de charge inconnu');
  });

  it('refuse plusieurs programmes dans un fichier', () => {
    const f = [[...COLONNES], ['A', 'S', 1, 'Dips', '', '', '', '', '', 3, 8, 12], ['B', 'S', 1, 'Squat', '', '', '', '', '', 3, 8, 12]];
    expect(lireLignesProgramme(f, muscles).erreurs[0].message).toContain('Plusieurs programmes');
  });
});

describe('rapprochement et construction', () => {
  const { lignes } = lireLignesProgramme(feuille, muscles);

  it('rapproche par le nom, sans accents ni majuscules', () => {
    const r = rapprocherExercices(lignes, catalogue);
    expect(r.map((x) => [x.nom, x.exerciceId])).toEqual([
      ['Butterfly', 'butterfly'],
      ['développé incliné CONVERGENT', 'developpe-incline-convergent'],
      ['Tractions', 'tractions'],
      ['Curl araignée', undefined],
    ]);
  });

  it('rapproche par ID, puis nom exact, puis alias', () => {
    const avecAlias = catalogue.map((e) => (e.id === 'curl-halteres-assis' ? { ...e, alias: ['Curl araignée'] } : e));
    const f = [[...COLONNES],
      ['P', 'S', 1, 'Dips aux barres', '', '', '', '', '', 3, 8, 12, '', '', '', '', 'dips'],
      ['P', 'S', 2, 'Butterfly', '', '', '', '', '', 3, 8, 12, '', '', '', '', 'id-invente'],
      ['P', 'S', 3, 'Curl araignée', '', '', '', '', '', 3, 8, 12],
      ['P', 'S', 4, 'Nouveau truc', '', '', '', '', '', 3, 8, 12],
    ];
    const r = rapprocherExercices(lireLignesProgramme(f, muscles).lignes, avecAlias);
    expect(r.map((x) => [x.cle, x.exerciceId, x.par])).toEqual([
      ['id:dips', 'dips', 'id'],
      ['id:id-invente', 'butterfly', 'nom'],
      ['curl araignee', 'curl-halteres-assis', 'alias'],
      ['nouveau truc', undefined, undefined],
    ]);
  });

  it('prépare une fiche pour un exercice inconnu avec les muscles du fichier', () => {
    const ex = exerciceDepuisLigne(lignes[3], 'curl-araignee');
    expect(ex).toMatchObject({ groupe: 'Bras', repsMin: 10, repsMax: 12, reposSec: 60 });
    expect(ex.muscles).toEqual([
      { muscleId: 'biceps', niveau: 'principal' }, { muscleId: 'brachial-avant-bras', niveau: 'secondaire' },
    ]);
  });

  it('construit des séances ordonnées', () => {
    const corr = { butterfly: 'butterfly', 'developpe incline convergent': 'developpe-incline-convergent', tractions: 'tractions', 'curl araignee': 'curl-araignee' };
    const v = construireVersion(lignes, corr, 'v1', 'p1', '2026-12-07', 'import');
    expect(v.seances.map((s) => [s.nom, s.ordre])).toEqual([['Full Push', 1], ['Full Pull', 2]]);
    expect(v.seances[0].exercices.map((e) => e.exerciceId)).toEqual(['developpe-incline-convergent', 'butterfly']);
    expect(v.seances[0].exercices[0]).toMatchObject({ ordre: 1, supersetAvecSuivant: true, poidsCible: 60 });
  });

  it('refuse un exercice non rapproché', () => {
    expect(() => construireVersion(lignes, {}, 'v', 'p', 'd', 'import')).toThrow('non rapproché');
  });
});

describe('versions', () => {
  const v = (id: string, date: string, programmeId = 'p1'): VersionProgramme => ({ id, programmeId, date, source: 'import', seances: [] });
  it('trouve la dernière version d’un programme', () => {
    expect(derniereVersion([v('a', '2026-12-01'), v('b', '2026-12-05'), v('c', '2026-12-09', 'p2')], 'p1')?.id).toBe('b');
  });

  it('liste les différences', () => {
    const avant: VersionProgramme = { ...v('a', '1'), seances: [
      { nom: 'Push', ordre: 1, exercices: [
        { exerciceId: 'dips', ordre: 1, series: 3, repsMin: 8, repsMax: 12, reposSec: 120 },
        { exerciceId: 'butterfly', ordre: 2, series: 3, repsMin: 10, repsMax: 15, reposSec: 90 },
      ] },
      { nom: 'Legs', ordre: 2, exercices: [] },
    ] };
    const apres: VersionProgramme = { ...v('b', '2'), seances: [
      { nom: 'Push', ordre: 1, exercices: [
        { exerciceId: 'dips', ordre: 1, series: 4, repsMin: 6, repsMax: 10, reposSec: 150, poidsCible: -10 },
        { exerciceId: 'squat', ordre: 2, series: 3, repsMin: 6, repsMax: 10, reposSec: 180 },
      ] },
      { nom: 'Pull', ordre: 2, exercices: [] },
    ] };
    const noms = (id: string) => parId.get(id)?.nom ?? id;
    expect(comparerVersions(avant, apres, noms)).toEqual([
      { type: 'exercice-modifie', seance: 'Push', exercice: 'Dips', details: [
        'Séries 3 → 4', 'Reps 8–12 → 6–10', 'Poids cible — → -10 kg', 'Repos 2:00 → 2:30',
      ] },
      { type: 'exercice-ajoute', seance: 'Push', exercice: 'Squat' },
      { type: 'exercice-retire', seance: 'Push', exercice: 'Butterfly' },
      { type: 'seance-ajoutee', seance: 'Pull' },
      { type: 'seance-retiree', seance: 'Legs' },
    ]);
  });

  it('sans version active, chaque séance est nouvelle', () => {
    const apres = { ...v('b', '2'), seances: [{ nom: 'Push', ordre: 1, exercices: [] }] };
    expect(comparerVersions(undefined, apres, (x) => x)).toEqual([{ type: 'seance-ajoutee', seance: 'Push' }]);
  });
});

describe('export et volume', () => {
  const version: VersionProgramme = {
    id: 'v', programmeId: 'p', date: '2026-12-07', source: 'edition', seances: [
      { nom: 'Pull', ordre: 2, exercices: [{ exerciceId: 'tractions', ordre: 1, series: 3, repsMin: 6, repsMax: 12, reposSec: 120, poidsCible: -20 }] },
      { nom: 'Push', ordre: 1, exercices: [
        { exerciceId: 'developpe-couche-iso-lateral', ordre: 1, series: 4, repsMin: 8, repsMax: 12, reposSec: 120, supersetAvecSuivant: true },
        { exerciceId: 'dips', ordre: 2, series: 3, repsMin: 8, repsMax: 15, reposSec: 120 },
      ] },
    ],
  };

  it('exporte au même format que l’import, et se relit à l’identique', () => {
    const lignes = lignesExport({ id: 'p', nom: 'Grand Loulou', actif: true, archive: false }, version, parId, muscles);
    expect(lignes[0]).toEqual([...COLONNES]);
    expect(lignes[1].slice(0, 5)).toEqual(['Grand Loulou', 'Push', 1, 'Développé couché iso-latéral', 'Pecs milieu']);
    expect(lignes[1][14]).toBe('Oui');
    const relu = lireLignesProgramme(lignes, muscles);
    expect(relu.erreurs).toEqual([]);
    const corr = Object.fromEntries(rapprocherExercices(relu.lignes, catalogue).map((r) => [r.cle, r.exerciceId!]));
    const v2 = construireVersion(relu.lignes, corr, 'v2', 'p', 'd', 'import');
    expect(comparerVersions(version, v2, (x) => x)).toEqual([]);
  });

  it('calcule les séries par cible et par semaine, Pecs plafonnés', () => {
    const vol = volumeProgramme(version, parId, muscles, COEFFICIENTS_DEFAUT);
    // couché : pecs 4 (plafonné), dips : pecs bas 1 + milieu 0,25 → 3 ; total 7
    expect(vol.pecs).toBe(7);
    expect(vol.triceps).toBe(3.5); // 4 × 0,5 + 3 × 0,5
    expect(vol.dorsaux).toBe(3);
  });
});
