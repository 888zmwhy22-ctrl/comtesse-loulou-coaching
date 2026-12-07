import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { MUSCLES_DEPART } from './catalogue';
import { importerRegles, lireFichierRegles, reglesActuelles } from './coach';

let n = 0;
let base: BaseLoulou;
const nouvelleBase = async () => { base = new BaseLoulou(`coach-${++n}`); await base.muscles.bulkAdd(MUSCLES_DEPART); };
afterEach(async () => { await base.delete(); });

describe('règles du coach', () => {
  it('lit un fichier JSON, importe, et les nouvelles règles deviennent actuelles', async () => {
    await nouvelleBase();
    expect((await reglesActuelles(base)).id).toBe('defaut');
    const fichier = new File([JSON.stringify({ cibles: { pecs: [14, 18] }, seuilStagnation: 4 })], 'regles.json', { type: 'application/json' });
    const lu = await lireFichierRegles(fichier, base);
    if (!lu.ok) throw new Error(lu.erreur);
    await importerRegles(lu.regles, base);
    const r = await reglesActuelles(base);
    expect(r.cibles.pecs).toEqual([14, 18]);
    expect(r.seuilStagnation).toBe(4);
  });
  it('fichier illisible', async () => {
    await nouvelleBase();
    const lu = await lireFichierRegles(new File(['n’importe quoi'], 'x.xlsx'), base);
    expect(lu.ok).toBe(false);
  });
});
