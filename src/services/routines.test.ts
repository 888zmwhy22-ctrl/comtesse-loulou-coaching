import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { COLONNES_ROUTINE, exercicesDeRoutine, lireLignesRoutine } from '../domain/routines';
import { initialiserCatalogue } from './catalogue';
import { ajouterARoutine, enregistrerOrdreRoutine, importerRoutine } from './routines';
import { enregistrerExercice } from './catalogue';
import { nouvelExercice } from '../domain/catalogue';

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
    const routines = await importerRoutine(lignes, { 'mobilite|pigeon': { type: 'creer' }, 'mobilite|chat-vache': { type: 'creer' } }, [], base);
    expect(routines).toEqual(['mobilite']);
    const liste = exercicesDeRoutine(await base.exercices.toArray(), 'mobilite');
    expect(liste.map((e) => e.nom)).toEqual(['Chat-vache', 'Pigeon']);
    expect(liste[1]).toMatchObject({ dureeSec: 40, seriesRoutine: 2, parCote: true, note: 'Dos droit', mesure: 'duree' });
    expect(await base.instantanes.count()).toBe(1);

    await enregistrerOrdreRoutine([liste[1].id, liste[0].id], base);
    expect(exercicesDeRoutine(await base.exercices.toArray(), 'mobilite').map((e) => e.nom)).toEqual(['Pigeon', 'Chat-vache']);
  });

  it('retire de la routine sans toucher à l’historique de l’exercice', async () => {
    await prete();
    const lire = (l: unknown[][]) => lireLignesRoutine([[...COLONNES_ROUTINE], ...l]).lignes;
    await importerRoutine(lire([['Étirements', 1, '', 'Pigeon', 'Durée', 30, '', 1, 'Non', ''], ['Étirements', 2, '', 'Papillon', 'Durée', 30, '', 1, 'Non', '']]),
      { 'etirement|pigeon': { type: 'creer' }, 'etirement|papillon': { type: 'creer' } }, [], base);
    await base.seances.add({ id: 's1', type: 'routine', debut: '2026-12-01T07:00:00.000Z', fin: '2026-12-01T07:10:00.000Z', decharge: false,
      exercices: [{ exerciceId: 'papillon', rangReel: 1, series: [] }] });
    await importerRoutine(lire([['Étirements', 1, '', 'Pigeon', 'Durée', 30, '', 1, 'Non', '']]), {}, [], base);
    expect(exercicesDeRoutine(await base.exercices.toArray(), 'etirement').map((e) => e.id)).toEqual(['pigeon']);
    expect(await base.exercices.get('papillon')).toMatchObject({ horsRoutine: true, categorie: 'etirement' });
    expect((await base.seances.get('s1'))?.exercices?.[0].exerciceId).toBe('papillon');

    await ajouterARoutine('papillon', 'etirement', base);
    expect(exercicesDeRoutine(await base.exercices.toArray(), 'etirement').map((e) => e.id)).toEqual(['pigeon', 'papillon']);
  });

  it('place explicitement en dernier, avec son numéro, un exercice créé depuis « Ajouter un exercice »', async () => {
    await prete();
    const lire = (l: unknown[][]) => lireLignesRoutine([[...COLONNES_ROUTINE], ...l]).lignes;
    await importerRoutine(lire([['Mobilité', 1, '', 'Zèbre', 'Durée', 30, '', 1, 'Non', ''], ['Mobilité', 2, '', 'Yoga', 'Durée', 30, '', 1, 'Non', '']]),
      { 'mobilite|zebre': { type: 'creer' }, 'mobilite|yoga': { type: 'creer' } }, [], base);
    // Nom qui viendrait en tête par ordre alphabétique : seule sa place explicite le met à la fin.
    const id = await enregistrerExercice({ ...nouvelExercice(), nom: 'Abeille', materiel: 'Aucun', categorie: 'mobilite', dureeSec: 60 }, base);
    await ajouterARoutine(id, 'mobilite', base);
    const routine = exercicesDeRoutine(await base.exercices.toArray(), 'mobilite');
    expect(routine.map((e) => [e.nom, e.ordreRoutine])).toEqual([['Zèbre', 1], ['Yoga', 2], ['Abeille', 3]]);
  });
});
