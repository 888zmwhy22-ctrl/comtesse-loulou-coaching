import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou, CLE_DERNIERE_SAUVEGARDE } from '../db/db';
import { construireSauvegarde, donneesVides, lireSauvegarde } from '../domain/sauvegarde';
import {
  annulerDerniereRestauration, lireToutesLesDonnees, prendreInstantane, restaurer,
} from './sauvegarde';

let n = 0;
let base: BaseLoulou;
const nouvelleBase = () => (base = new BaseLoulou(`test-${++n}`));

afterEach(async () => {
  await base.delete();
});

function donneesA() {
  const d = donneesVides();
  d.programmes.push({ id: 'p1', nom: 'Programme A', actif: true, archive: false });
  d.mesures.push({ date: '2026-12-01', poidsKg: 78 });
  return d;
}

describe('restauration', () => {
  it('aller-retour : export puis restauration redonne les mêmes données', async () => {
    nouvelleBase();
    await base.programmes.bulkAdd(donneesA().programmes);
    await base.mesures.bulkAdd(donneesA().mesures);
    const texte = JSON.stringify(construireSauvegarde(await lireToutesLesDonnees(base), new Date()));

    await base.programmes.clear();
    await base.seances.add({ id: 's9', debut: '2026-12-05', type: 'libre', decharge: false });

    const lu = lireSauvegarde(texte);
    if (!lu.ok) throw new Error(lu.erreur);
    await restaurer(lu.sauvegarde, base);

    expect(await lireToutesLesDonnees(base)).toEqual(donneesA());
    const meta = await base.meta.get(CLE_DERNIERE_SAUVEGARDE);
    expect(meta?.valeur).toBe(lu.sauvegarde.exporteLe);
  });

  it('prend une copie automatique avant de remplacer, et permet de revenir en arrière', async () => {
    nouvelleBase();
    await base.seances.add({ id: 's1', debut: '2026-12-05', type: 'libre', decharge: false });
    await restaurer(construireSauvegarde(donneesA(), new Date()), base);
    expect(await base.seances.count()).toBe(0);
    expect(await base.instantanes.count()).toBe(1);

    expect(await annulerDerniereRestauration(base)).toBe(true);
    expect(await base.seances.count()).toBe(1);
    expect(await base.programmes.count()).toBe(0);
    expect(await base.instantanes.count()).toBe(0);
  });

  it('remet aussi la date de dernière sauvegarde d’avant', async () => {
    nouvelleBase();
    await restaurer(construireSauvegarde(donneesA(), new Date('2026-11-20T10:00:00Z')), base);
    await annulerDerniereRestauration(base);
    expect(await base.meta.get(CLE_DERNIERE_SAUVEGARDE)).toBeUndefined();

    await base.meta.put({ cle: CLE_DERNIERE_SAUVEGARDE, valeur: '2026-12-01T10:00:00.000Z' });
    await restaurer(construireSauvegarde(donneesA(), new Date('2026-11-20T10:00:00Z')), base);
    await annulerDerniereRestauration(base);
    expect((await base.meta.get(CLE_DERNIERE_SAUVEGARDE))?.valeur).toBe('2026-12-01T10:00:00.000Z');
  });

  it('ne garde que les 3 dernières copies automatiques', async () => {
    nouvelleBase();
    for (let i = 0; i < 5; i++) await prendreInstantane(`copie ${i}`, base);
    const restantes = await base.instantanes.toArray();
    expect(restantes.map((r) => r.raison)).toEqual(['copie 2', 'copie 3', 'copie 4']);
  });
});
