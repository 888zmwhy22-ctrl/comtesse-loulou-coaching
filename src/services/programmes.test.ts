import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BaseLoulou } from '../db/db';
import { COLONNES, lireLignesProgramme } from '../domain/programmes';
import { garderSupersets } from '../domain/superset';
import { initialiserCatalogue } from './catalogue';
import { dupliquer, enregistrerVersion, importerProgramme, seanceDuProgramme, supprimerProgramme, versionActive } from './programmes';
import { demarrerSeance } from './seance';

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

  it('association manuelle : alias ajouté une seule fois ; association automatique : aucun alias', async () => {
    await prete();
    const { lignes } = lireLignesProgramme(feuille, await base.muscles.toArray());
    const d = {
      dips: { type: 'existant' as const, exerciceId: 'dips' },
      'curl araignee': { type: 'existant' as const, exerciceId: 'curl-halteres-assis', manuel: true },
    };
    await importerProgramme(lignes, d, true, base);
    await importerProgramme(lignes, d, true, base);
    expect((await base.exercices.get('curl-halteres-assis'))?.alias).toEqual(['Curl araignée']);
    expect((await base.exercices.get('dips'))?.alias).toBeUndefined();
  });

  it('« créé dans l’app » : retiré seulement si l’exercice est cité par son ID', async () => {
    await prete();
    await base.exercices.bulkUpdate([
      { key: 'dips', changes: { creeDansApp: true } }, { key: 'tractions', changes: { creeDansApp: true } },
      { key: 'butterfly', changes: { creeDansApp: true } },
    ]);
    // Import sans ID : ni les exercices absents, ni ceux cités par leur nom ne perdent la mention.
    const { lignes } = lireLignesProgramme(feuille, await base.muscles.toArray());
    await importerProgramme(lignes, {
      dips: { type: 'existant', exerciceId: 'dips' }, 'curl araignee': { type: 'creer' },
    }, true, base);
    expect((await base.exercices.get('dips'))?.creeDansApp).toBe(true);
    expect((await base.exercices.get('tractions'))?.creeDansApp).toBe(true);
    expect((await base.exercices.get('curl-araignee'))?.creeDansApp).toBeUndefined();

    // Import qui cite « tractions » par son ID : seule cette fiche perd la mention.
    const f = [[...COLONNES], ['Grand Loulou', 'Pull', 1, 'Tractions', '', '', '', '', 'Assisté', 3, 6, 12, '', 120, '', '', 'tractions']];
    const relu = lireLignesProgramme(f, await base.muscles.toArray());
    await importerProgramme(relu.lignes, { 'id:tractions': { type: 'existant', exerciceId: 'tractions' } }, true, base);
    expect((await base.exercices.get('tractions'))?.creeDansApp).toBeUndefined();
    expect((await base.exercices.get('dips'))?.creeDansApp).toBe(true);
    expect((await base.exercices.get('butterfly'))?.creeDansApp).toBe(true);
  });

  it('colonne « ID exercice » : rapprochement par identifiant, même sous un autre nom', async () => {
    await prete();
    const f = [[...COLONNES], ['Grand Loulou', 'Push', 1, 'Dips aux barres', '', '', '', '', 'Assisté', 3, 8, 12, -20, 120, '', '', 'dips']];
    const { lignes } = lireLignesProgramme(f, await base.muscles.toArray());
    await importerProgramme(lignes, { 'id:dips': { type: 'existant', exerciceId: 'dips' } }, true, base);
    const actif = await versionActive(base);
    expect(actif?.version.seances[0].exercices[0].exerciceId).toBe('dips');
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

describe('supprimerProgramme', () => {
  it('supprime le programme et ses versions, garde le programme sur les séances, avec copie de sécurité', async () => {
    await prete();
    const { lignes } = lireLignesProgramme(feuille, await base.muscles.toArray());
    const id = await importerProgramme(lignes, {
      dips: { type: 'existant', exerciceId: 'dips' }, 'curl araignee': { type: 'creer' },
    }, true, base);
    const seance = await demarrerSeance('programme', (await versionActive(base))!.version, 'Push', base);
    expect(seance).toMatchObject({ programmeId: id, nomProgramme: 'Grand Loulou' });

    await supprimerProgramme(id, base);
    expect(await base.programmes.get(id)).toBeUndefined();
    expect(await base.versionsProgramme.where('programmeId').equals(id).count()).toBe(0);
    expect(await base.seances.get(seance.id)).toMatchObject({ programmeId: id, nomProgramme: 'Grand Loulou' });
    expect(await base.instantanes.count()).toBeGreaterThan(0);
  });
});

describe('superset gardé à la fin d’une séance', () => {
  it('crée une version depuis la plus récente et laisse la précédente intacte', async () => {
    await prete();
    const ligne = (exerciceId: string, ordre: number) => ({ exerciceId, ordre, series: 3, repsMin: 8, repsMax: 12, reposSec: 90 });
    const ancienne = { id: 'v1', programmeId: 'p', date: '2026-12-01', source: 'import' as const,
      seances: [{ nom: 'Push', ordre: 1, exercices: [ligne('dips', 1), ligne('butterfly', 2)] }] };
    const recente = { ...ancienne, id: 'v2', date: '2026-12-20',
      seances: [{ nom: 'Push', ordre: 1, exercices: [ligne('dips', 1), ligne('butterfly', 2), ligne('curl-halteres-assis', 3)] }] };
    await base.programmes.add({ id: 'p', nom: 'P', actif: true, archive: false });
    await base.versionsProgramme.bulkAdd([ancienne, recente]);
    // Séance commencée avec l'ancienne version.
    const s = await demarrerSeance('programme', ancienne, 'Push', base);
    const prevue = (await seanceDuProgramme(s, base))!;
    expect(prevue.version.id).toBe('v2');
    const paire = { premierId: 'dips', secondId: 'curl-halteres-assis' };
    expect(await enregistrerVersion('p', garderSupersets(prevue.version.seances, 'Push', [paire], (id) => ligne(id, 0)), 'edition', base)).toBe(true);
    const apres = (await seanceDuProgramme(s, base))!;
    expect(apres.seance.exercices.map((e) => [e.exerciceId, !!e.supersetAvecSuivant]))
      .toEqual([['dips', true], ['curl-halteres-assis', false], ['butterfly', false]]);
    expect(await base.versionsProgramme.get('v2')).toEqual(recente);
    expect(await seanceDuProgramme({ ...s, nomSeance: 'Disparue' }, base)).toBeUndefined();
  });
});
