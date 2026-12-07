import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import { COEFFICIENTS_DEFAUT } from './catalogue';
import type { Exercice, Muscle, Seance } from './types';
import { calculerVolume, cleSemaine, dimancheSoirDe, lundiDe, seancesDeLaSemaine } from './volume';

const muscles = seed.muscles as Muscle[];
const exercices = new Map((seed.exercices as Exercice[]).map((e) => [e.id, e]));
const serie = (echauffement = false) => ({ ts: '2026-12-07T18:00:00Z', poids: 50, reps: 10, echauffement });

function seance(id: string, debut: string, exos: [string, number, number?][], partiel: Partial<Seance> = {}): Seance {
  return {
    id, debut, type: 'programme', decharge: false,
    exercices: exos.map(([exerciceId, n, echauff = 0], i) => ({
      exerciceId, rangReel: i + 1,
      series: [...Array(n).fill(0).map(() => serie()), ...Array(echauff).fill(0).map(() => serie(true))],
    })),
    ...partiel,
  };
}

describe('semaines', () => {
  it('commencent le lundi', () => {
    expect(lundiDe(new Date(2026, 11, 13, 22)).getDate()).toBe(7); // dimanche 13 → lundi 7
    expect(lundiDe(new Date(2026, 11, 7, 0, 1)).getDate()).toBe(7);
    expect(cleSemaine(new Date(2026, 11, 9))).toBe('2026-12-07');
    expect(dimancheSoirDe(new Date(2026, 11, 9)).getDate()).toBe(13);
  });

  it('filtre les séances de la semaine, hors corbeille', () => {
    const s = [
      seance('a', new Date(2026, 11, 6, 20).toISOString(), []),
      seance('b', new Date(2026, 11, 7, 8).toISOString(), []),
      seance('c', new Date(2026, 11, 13, 23).toISOString(), []),
      seance('d', new Date(2026, 11, 9).toISOString(), [], { supprimeeLe: '2026-12-10' }),
    ];
    expect(seancesDeLaSemaine(s, new Date(2026, 11, 10)).map((x) => x.id)).toEqual(['b', 'c']);
  });
});

describe('calculerVolume', () => {
  it('somme les coefficients par muscle, hors échauffement', () => {
    // Squat : quadriceps 1, fessiers 0,5, adducteurs 0,5, lombaires et abdos 0
    const v = calculerVolume([seance('a', '2026-12-07', [['squat', 3, 2]])], exercices, muscles, COEFFICIENTS_DEFAUT);
    expect(v.parMuscle).toMatchObject({ quadriceps: 3, fessiers: 1.5, adducteurs: 1.5, lombaires: 0 });
    expect(v.parCible).toMatchObject({ quadriceps: 3, fessiers: 1.5 });
  });

  it('plafonne une série à 1 dans la cible Pecs, quelle que soit la répartition', () => {
    // Couché iso-latéral : pecs milieu 1 + haut 0,25 + bas 0,25 = 1,5 → 1 dans la cible
    const v = calculerVolume([seance('a', '2026-12-07', [['developpe-couche-iso-lateral', 4]])], exercices, muscles, COEFFICIENTS_DEFAUT);
    expect(v.parCible.pecs).toBe(4);
    expect(v.parMuscle).toMatchObject({ 'pecs-milieu': 4, 'pecs-haut': 1, 'pecs-bas': 1 });
  });

  it('compte la fréquence en séances distinctes (principal ou secondaire)', () => {
    const v = calculerVolume([
      seance('a', '2026-12-07', [['tirage-vertical', 3], ['tractions', 3]]),
      seance('b', '2026-12-09', [['curl-halteres-assis', 3]]),
      seance('c', '2026-12-10', [['tirage-horizontal', 3]]), // biceps en secondaire
    ], exercices, muscles, COEFFICIENTS_DEFAUT);
    expect(v.frequenceCible.biceps).toBe(3);
    expect(v.frequenceCible.dorsaux).toBe(2);
    // brachial en tertiaire sur le tirage vertical, secondaire sur le curl
    expect(v.frequenceMuscle['brachial-avant-bras']).toBe(1);
  });

  it('ignore natation, course, routines et séances supprimées', () => {
    const v = calculerVolume([
      seance('a', '2026-12-07', [['squat', 3]], { type: 'routine' }),
      seance('b', '2026-12-07', [['squat', 3]], { supprimeeLe: '2026-12-08' }),
      { id: 'n', debut: '2026-12-07', type: 'natation', decharge: false },
    ], exercices, muscles, COEFFICIENTS_DEFAUT);
    expect(v.parCible).toEqual({});
  });

  it('compte les séances de décharge et les séances libres', () => {
    const v = calculerVolume([
      seance('a', '2026-12-07', [['leg-extension', 2]], { decharge: true }),
      seance('b', '2026-12-08', [['leg-extension', 2]], { type: 'libre' }),
    ], exercices, muscles, COEFFICIENTS_DEFAUT);
    expect(v.parCible.quadriceps).toBe(4);
  });
});
