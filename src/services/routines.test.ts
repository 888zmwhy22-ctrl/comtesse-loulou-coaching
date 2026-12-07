import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { COLONNES_ROUTINE, exercicesDeRoutine, lireLignesRoutine } from '../domain/routines';
import { initialiserCatalogue } from './catalogue';
import { enregistrerOrdreRoutine, importerRoutine } from './routines';

let n = 0;
let base: BaseLoulou;
afterEach(async () => { await base.delete(); });
async function prete() { base = new BaseLoulou(`routine-${++n}`); await initialiserCatalogue(base); }

describe('importerRoutine', () => {
  it('crée les fiches, fixe l’ordre et prend une copie de sécurité', async () => {
    await prete();
    const { lignes } = lireLignesRoutine([[...COLONNES_ROUTINE],
      ['Mobilité', 2, '', 'Pigeon', 'Durée', 40, '', 2, 'Oui', 'Dos droit'],
      ['Mobilité', 1, '', 'Chat-vache', 'Reps', '', 10, 1, 'Non', ''],
    ]);
    const routines = await importerRoutine(lignes, { 'mobilite|pigeon': { type: 'creer' }, 'mobilite|chat-vache': { type: 'creer' } }, base);
    expect(routines).toEqual(['mobilite']);
    const liste = exercicesDeRoutine(await base.exercices.toArray(), 'mobilite');
    expect(liste.map((e) => e.nom)).toEqual(['Chat-vache', 'Pigeon']);
    expect(liste[1]).toMatchObject({ dureeSec: 40, seriesRoutine: 2, parCote: true, note: 'Dos droit', mesure: 'duree' });
    expect(await base.instantanes.count()).toBe(1);

    await enregistrerOrdreRoutine([liste[1].id, liste[0].id], base);
    expect(exercicesDeRoutine(await base.exercices.toArray(), 'mobilite').map((e) => e.nom)).toEqual(['Pigeon', 'Chat-vache']);
  });
});
