import { describe, expect, it } from 'vitest';
import { REGLES_DEFAUT, reglesEnVigueur } from './regles';
import type { ReglesCoach } from './types';

const r = (id: string, date: string): ReglesCoach => ({ ...REGLES_DEFAUT, id, date });

describe('reglesEnVigueur', () => {
  it('utilise les règles par défaut sans import', () => {
    expect(reglesEnVigueur([], new Date()).id).toBe('defaut');
    expect(REGLES_DEFAUT.coefficients).toEqual({ principal: 1, secondaire: 0.5, tertiaire: 0.25, stabilisateur: 0 });
    expect(REGLES_DEFAUT.seuilStagnation).toBe(3);
  });

  it('juge chaque date avec les règles importées avant elle', () => {
    const toutes = [r('b', '2026-12-10T00:00:00Z'), r('a', '2026-12-01T00:00:00Z')];
    expect(reglesEnVigueur(toutes, new Date('2026-11-30T00:00:00Z')).id).toBe('defaut');
    expect(reglesEnVigueur(toutes, new Date('2026-12-05T00:00:00Z')).id).toBe('a');
    expect(reglesEnVigueur(toutes, new Date('2026-12-20T00:00:00Z')).id).toBe('b');
  });
});
