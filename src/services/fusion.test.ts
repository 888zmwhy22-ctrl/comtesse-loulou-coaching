import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { construireSauvegarde, donneesVides } from '../domain/sauvegarde';
import { importerHistorique, lireFichierHistorique } from './fusion';
import { revenirAuDernierInstantane } from './sauvegarde';

let n = 0;
let base: BaseLoulou;
afterEach(async () => { await base.delete(); });

function fichier() {
  const d = donneesVides();
  d.seances.push(
    { id: 'nouvelle', type: 'libre', decharge: false, debut: '2026-10-01T10:00:00.000Z', exercices: [] },
    { id: 'existante', type: 'libre', decharge: false, debut: '2026-10-02T10:00:00.000Z', fin: '2026-10-02T11:00:00.000Z', note: 'du fichier' },
  );
  d.mesures.push({ date: '2026-09-15', poidsKg: 71 }, { date: '2026-12-01', poidsKg: 99 });
  return new File([JSON.stringify(construireSauvegarde(d, new Date()))], 'historique.json', { type: 'application/json' });
}

describe('importerHistorique', () => {
  it('ajoute sans remplacer, avec copie automatique annulable', async () => {
    base = new BaseLoulou(`fusion-${++n}`);
    await base.seances.add({ id: 'existante', type: 'libre', decharge: false, debut: '2026-10-02T10:00:00.000Z', fin: '2026-10-02T11:00:00.000Z', note: 'de l\'iPhone' });
    await base.mesures.add({ date: '2026-12-01', poidsKg: 80 });

    const lu = await lireFichierHistorique(fichier(), base);
    if (!lu.ok) throw new Error(lu.erreur);
    expect(lu.apercu.seances.map((s) => s.id)).toEqual(['nouvelle']);
    expect(await base.seances.count()).toBe(1); // l'aperçu ne modifie rien

    expect(await importerHistorique(lu.apercu, base)).toEqual({ seances: 1, mesures: 1 });
    expect((await base.seances.get('existante'))?.note).toBe('de l\'iPhone');
    expect((await base.mesures.get('2026-12-01'))?.poidsKg).toBe(80);
    expect((await base.seances.get('nouvelle'))?.fin).toBe('2026-10-01T10:00:00.000Z');
    expect(await base.instantanes.count()).toBe(1);

    await revenirAuDernierInstantane(base);
    expect(await base.seances.count()).toBe(1);
    expect(await base.mesures.count()).toBe(1);
  });
  it('refuse un fichier qui n\'est pas une sauvegarde', async () => {
    base = new BaseLoulou(`fusion-${++n}`);
    expect(await lireFichierHistorique(new File(['{}'], 'x.json'), base)).toMatchObject({ ok: false });
  });
});
