import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import type { Seance } from '../domain/types';
import {
  enregistrerMesure, mettreALaCorbeille, purgerCorbeille, sortirDeLaCorbeille, supprimerDefinitivement, supprimerMesure,
} from './historique';
import { revenirAuDernierInstantane } from './sauvegarde';

let n = 0;
let base: BaseLoulou;
const nouvelleBase = () => (base = new BaseLoulou(`histo-${++n}`));
afterEach(async () => { await base.delete(); });

const seance = (id: string, extra: Partial<Seance> = {}): Seance =>
  ({ id, debut: '2026-12-01T18:00:00Z', fin: '2026-12-01T19:00:00Z', type: 'libre', decharge: false, ...extra });

describe('corbeille', () => {
  it('mettre à la corbeille puis restaurer', async () => {
    nouvelleBase();
    await base.seances.add(seance('a'));
    await mettreALaCorbeille('a', base);
    expect((await base.seances.get('a'))?.supprimeeLe).toBeDefined();
    await sortirDeLaCorbeille('a', base);
    expect((await base.seances.get('a'))?.supprimeeLe).toBeUndefined();
  });
  it('une séance abandonnée sans fin reçoit une fin en sortant de la corbeille', async () => {
    nouvelleBase();
    await base.seances.add(seance('b', { fin: undefined, supprimeeLe: '2026-12-02' }));
    await sortirDeLaCorbeille('b', base);
    expect((await base.seances.get('b'))?.fin).toBe('2026-12-01T18:00:00Z');
  });
  it('purge après 30 jours, avec copie automatique annulable', async () => {
    nouvelleBase();
    await base.seances.bulkAdd([seance('vieille', { supprimeeLe: '2026-11-01T00:00:00Z' }), seance('recente', { supprimeeLe: '2026-12-20T00:00:00Z' })]);
    expect(await purgerCorbeille(new Date('2026-12-31T00:00:00Z'), base)).toBe(1);
    expect((await base.seances.toArray()).map((s) => s.id)).toEqual(['recente']);
    expect(await base.instantanes.count()).toBe(1);
    await revenirAuDernierInstantane(base);
    expect(await base.seances.count()).toBe(2);
  });
  it('rien à purger : pas de copie', async () => {
    nouvelleBase();
    await supprimerDefinitivement([], 'x', base);
    expect(await purgerCorbeille(new Date(), base)).toBe(0);
    expect(await base.instantanes.count()).toBe(0);
  });
});

describe('mesures', () => {
  it('une par jour, la nouvelle saisie complète la précédente', async () => {
    nouvelleBase();
    await enregistrerMesure({ date: '2026-12-07', poidsKg: 80 }, base);
    await enregistrerMesure({ date: '2026-12-07', tourTailleCm: 84, poidsKg: undefined }, base);
    expect(await base.mesures.get('2026-12-07')).toEqual({ date: '2026-12-07', poidsKg: 80, tourTailleCm: 84 });
  });
  it('supprimer une mesure prend une copie avant', async () => {
    nouvelleBase();
    await enregistrerMesure({ date: '2026-12-07', poidsKg: 80 }, base);
    await supprimerMesure('2026-12-07', base);
    expect(await base.mesures.count()).toBe(0);
    expect(await base.instantanes.count()).toBe(1);
  });
});
