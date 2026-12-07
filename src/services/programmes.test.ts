import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { COLONNES, lireLignesProgramme } from '../domain/programmes';
import { initialiserCatalogue } from './catalogue';
import { dupliquer, enregistrerVersion, importerProgramme, versionActive } from './programmes';

let n = 0;
let base: BaseLoulou;
afterEach(async () => { await base.delete(); });
async function prete() { base = new BaseLoulou(`prog-${++n}`); await initialiserCatalogue(base); }

const feuille = [[...COLONNES],
  ['Grand Loulou', 'Push', 1, 'Dips', '', '', '', '', 'Assisté', 3, 8, 12, -20, 120, '', ''],
  ['Grand Loulou', 'Push', 2, 'Curl araignée', 'Biceps', '', '', '', '', 3, 10, 12, '', 60, '', ''],
];

describe('importerProgramme', () => {
  it('crée le programme, la fiche inconnue et une version active', async () => {
    await prete();
    const { lignes, erreurs } = lireLignesProgramme(feuille, await base.muscles.toArray());
    expect(erreurs).toEqual([]);
    const id = await importerProgramme(lignes, {
      dips: { type: 'existant', exerciceId: 'dips' }, 'curl araignee': { type: 'creer' },
    }, false, base);
    expect(await base.exercices.get('curl-araignee')).toMatchObject({ groupe: 'Bras', materiel: 'À préciser' });
    const actif = await versionActive(base);
    expect(actif?.programme.id).toBe(id);
    expect(actif?.version.seances[0].exercices.map((e) => e.exerciceId)).toEqual(['dips', 'curl-araignee']);

    // Second import du même programme : nouvelle version du même programme
    await importerProgramme(lignes, {
      dips: { type: 'existant', exerciceId: 'dips' }, 'curl araignee': { type: 'existant', exerciceId: 'curl-araignee' },
    }, false, base);
    expect(await base.programmes.count()).toBe(1);
    expect(await base.versionsProgramme.count()).toBe(2);
  });

  it('associe un inconnu à une fiche existante si demandé', async () => {
    await prete();
    const { lignes } = lireLignesProgramme(feuille, await base.muscles.toArray());
    await importerProgramme(lignes, {
      dips: { type: 'existant', exerciceId: 'dips' }, 'curl araignee': { type: 'existant', exerciceId: 'curl-halteres-assis' },
    }, true, base);
    expect(await base.exercices.get('curl-araignee')).toBeUndefined();
  });
});

describe('versions', () => {
  it('n’ajoute pas de version sans changement, et duplique la dernière', async () => {
    await prete();
    await base.programmes.add({ id: 'p', nom: 'P', actif: true, archive: false });
    const seances = [{ nom: 'Push', ordre: 1, exercices: [{ exerciceId: 'dips', ordre: 1, series: 3, repsMin: 8, repsMax: 12, reposSec: 120 }] }];
    expect(await enregistrerVersion('p', seances, 'edition', base)).toBe(true);
    expect(await enregistrerVersion('p', seances, 'edition', base)).toBe(false);
    const copie = await dupliquer('p', base);
    expect((await base.programmes.get(copie))?.nom).toBe('P (copie)');
    expect(await base.versionsProgramme.where('programmeId').equals(copie).count()).toBe(1);
  });
});
