import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { nouvelExercice } from '../domain/catalogue';
import {
  EXERCICES_DEPART, chargerCatalogueDepart, enregistrerExercice, initialiserCatalogue,
  supprimerExercice, validerMuscles,
} from './catalogue';
import { revenirAuDernierInstantane } from './sauvegarde';

let n = 0;
let base: BaseLoulou;
const nouvelleBase = () => (base = new BaseLoulou(`cat-${++n}`));
afterEach(async () => { await base.delete(); });

const serie = { ts: '2026-12-01T18:00:00Z', poids: 10, reps: 10, echauffement: false };

describe('initialiserCatalogue', () => {
  it('charge les 22 muscles et les 36 exercices au premier lancement', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    expect(await base.muscles.count()).toBe(22);
    expect(await base.exercices.count()).toBe(36);
  });

  it('ne recharge pas les exercices supprimés aux lancements suivants', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    await supprimerExercice('squat', base);
    await initialiserCatalogue(base);
    expect(await base.exercices.get('squat')).toBeUndefined();
  });

  it('remet un muscle manquant', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    await base.muscles.delete('biceps');
    await initialiserCatalogue(base);
    expect(await base.muscles.get('biceps')).toBeDefined();
  });

  it('chargerCatalogueDepart ajoute seulement les fiches absentes', async () => {
    nouvelleBase();
    await base.exercices.add({ ...EXERCICES_DEPART[0], note: 'réglage 4' });
    expect(await chargerCatalogueDepart(base)).toBe(35);
    expect((await base.exercices.get(EXERCICES_DEPART[0].id))?.note).toBe('réglage 4');
  });
});

describe('enregistrerExercice', () => {
  it('crée une fiche avec un identifiant tiré du nom, nettoyée', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    const id = await enregistrerExercice({
      ...nouvelExercice(), nom: '  Squat  ', groupe: 'Jambes', materiel: 'Machine', marque: ' Technogym ', note: ' ',
      muscles: [{ muscleId: 'quadriceps', niveau: 'principal' }],
    }, base).catch((e) => e.erreurs);
    expect(id).toEqual(['Un exercice porte déjà ce nom.']);

    const id2 = await enregistrerExercice({
      ...nouvelExercice(), nom: 'Squat (Technogym)', groupe: 'Jambes', materiel: 'Machine', marque: ' Technogym ', note: ' ',
      muscles: [{ muscleId: 'quadriceps', niveau: 'principal' }],
    }, base);
    expect(id2).toMatch(/^squat-technogym-[a-z0-9]{4}$/);
    const fiche = await base.exercices.get(id2);
    expect(fiche).toMatchObject({ marque: 'Technogym', note: undefined, creeDansApp: true });
  });

  it('garde le même identifiant après un renommage', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    const dips = (await base.exercices.get('dips'))!;
    const id = await enregistrerExercice({ ...dips, nom: 'Dips lestés' }, base);
    expect(id).toBe('dips');
    expect(await base.exercices.get('dips')).toMatchObject({ nom: 'Dips lestés' });
    expect((await base.exercices.get('dips'))?.creeDansApp).toBeUndefined();
  });
});

describe('validerMuscles', () => {
  it('retire la mention « créé dans l’app » de cette fiche seulement', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    const id = await enregistrerExercice({
      ...nouvelExercice(), nom: 'Butterfly machine', groupe: 'Pecs', materiel: 'Machine',
      muscles: [{ muscleId: 'pecs-milieu', niveau: 'principal' }],
    }, base);
    await base.exercices.update('dips', { creeDansApp: true });
    await validerMuscles(id, base);
    expect((await base.exercices.get(id))?.creeDansApp).toBeUndefined();
    expect((await base.exercices.get('dips'))?.creeDansApp).toBe(true);
  });
});

describe('supprimerExercice', () => {
  it('supprime un exercice jamais utilisé sans copie', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    await supprimerExercice('dips', base);
    expect(await base.exercices.get('dips')).toBeUndefined();
    expect(await base.instantanes.count()).toBe(0);
  });

  it('supprime l’historique avec l’exercice, après une copie automatique réversible', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    await base.seances.add({ id: 's1', debut: '2026-12-01', type: 'libre', decharge: false,
      exercices: [{ exerciceId: 'dips', rangReel: 1, series: [serie] }] });
    await supprimerExercice('dips', base);
    expect(await base.seances.count()).toBe(0);
    expect(await base.instantanes.count()).toBe(1);

    await revenirAuDernierInstantane(base);
    expect(await base.exercices.get('dips')).toBeDefined();
    expect(await base.seances.count()).toBe(1);
  });

  it('refuse si un programme utilise l’exercice', async () => {
    nouvelleBase();
    await initialiserCatalogue(base);
    await base.versionsProgramme.add({ id: 'v1', programmeId: 'p1', date: '2026-12-01', source: 'import',
      seances: [{ nom: 'Push', ordre: 1, exercices: [
        { exerciceId: 'dips', ordre: 1, series: 3, repsMin: 8, repsMax: 12, reposSec: 120 },
      ] }] });
    await expect(supprimerExercice('dips', base)).rejects.toThrow('programme');
    expect(await base.exercices.get('dips')).toBeDefined();
  });
});
