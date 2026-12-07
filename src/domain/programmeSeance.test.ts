import { describe, expect, it } from 'vitest';
import {
  choisirApresSuppression, nomProgrammeDeSeance, programmeDeSeance, resumeProgramme, seancesAFiger, seancesDuProgramme, trierProgrammes,
} from './programmes';
import { creerSeance } from './seance';
import { cyclesTousProgrammes } from './tableau';
import type { Programme, Seance, VersionProgramme } from './types';

const version = (id: string, programmeId: string, noms: string[], date = '2026-11-01T10:00:00.000Z'): VersionProgramme => ({
  id, programmeId, date, source: 'import',
  seances: noms.map((nom, i) => ({ nom, ordre: i + 1, exercices: [] })),
});
const programmes: Programme[] = [
  { id: 'a', nom: 'Grand Loulou', actif: false, archive: false },
  { id: 'b', nom: 'Petit Loulou', actif: true, archive: false },
];
const versions = [version('va', 'a', ['Push', 'Pull']), version('vb', 'b', ['Haut', 'Bas'], '2026-11-20T10:00:00.000Z')];
const seance = (jour: number, nomSeance: string, extra: Partial<Seance>): Seance => ({
  id: `s${jour}`, type: 'programme', nomSeance, decharge: false,
  debut: `2026-11-${String(jour).padStart(2, '0')}T18:00:00.000Z`, fin: `2026-11-${String(jour).padStart(2, '0')}T19:00:00.000Z`, ...extra,
});

describe('programme de chaque séance', () => {
  it('une nouvelle séance garde le programme actif et son nom', () => {
    const s = creerSeance('x', new Date('2026-12-01T18:00:00Z'), 'programme', versions[1], 'Haut', false, 'Petit Loulou');
    expect(s).toMatchObject({ versionProgrammeId: 'vb', programmeId: 'b', nomProgramme: 'Petit Loulou' });
    expect(creerSeance('y', new Date(), 'libre')).not.toHaveProperty('programmeId');
  });
  it('se déduit de la version pour les séances anciennes', () => {
    const parId = new Map(versions.map((v) => [v.id, v]));
    expect(programmeDeSeance(seance(1, 'Push', { versionProgrammeId: 'va' }), parId)).toBe('a');
    expect(programmeDeSeance(seance(1, 'Push', { programmeId: 'zz' }), parId)).toBe('zz');
    expect(programmeDeSeance(seance(1, 'Push', { type: 'libre' }), parId)).toBeUndefined();
  });
  it('l’historique garde le nom du programme de la séance, même renommé ensuite', () => {
    expect(nomProgrammeDeSeance(seance(1, 'Push', { versionProgrammeId: 'va', nomProgramme: 'Ancien nom' }), versions, programmes)).toBe('Ancien nom');
    expect(nomProgrammeDeSeance(seance(1, 'Push', { versionProgrammeId: 'va' }), versions, programmes)).toBe('Grand Loulou');
  });
});

describe('statistiques et bilan par programme', () => {
  // Programme A du 1er au 4, puis changement pour B : les séances de A restent à A.
  const seances = [
    seance(1, 'Push', { versionProgrammeId: 'va' }), seance(2, 'Pull', { versionProgrammeId: 'va' }),
    seance(3, 'Push', { versionProgrammeId: 'va' }), seance(4, 'Pull', { versionProgrammeId: 'va' }),
    seance(10, 'Haut', { programmeId: 'b', versionProgrammeId: 'vb' }), seance(11, 'Bas', { programmeId: 'b', versionProgrammeId: 'vb' }),
    // Une séance « Push » faite avec B ne ferme pas un cycle de A.
    seance(12, 'Push', { programmeId: 'b' }),
  ];
  it('sépare les séances par programme', () => {
    expect(seancesDuProgramme(seances, versions, 'a').map((s) => s.id)).toEqual(['s1', 's2', 's3', 's4']);
    expect(seancesDuProgramme(seances, versions, 'b').map((s) => s.id)).toEqual(['s10', 's11', 's12']);
  });
  it('compte les cycles de chaque programme, triés par date de fin', () => {
    const cycles = cyclesTousProgrammes(seances, versions, programmes);
    expect(cycles.map((c) => [c.debut.slice(0, 10), c.fin.slice(0, 10)]))
      .toEqual([['2026-11-01', '2026-11-02'], ['2026-11-03', '2026-11-04'], ['2026-11-10', '2026-11-11']]);
  });
  it('garde les cycles d’un programme supprimé', () => {
    const figees = seancesAFiger(programmes[0], seances, versions);
    expect(figees.map((s) => [s.programmeId, s.nomProgramme])).toEqual(Array(4).fill(['a', 'Grand Loulou']));
    const apres = seances.map((s) => figees.find((f) => f.id === s.id) ?? s).map((s) => (s.versionProgrammeId === 'va' ? { ...s, versionProgrammeId: undefined } : s));
    expect(cyclesTousProgrammes(apres, [versions[1]], [programmes[1]])).toHaveLength(3);
  });
});

describe('Mes programmes', () => {
  it('résumé et ordre : l’actif d’abord, archivés à la fin', () => {
    expect(resumeProgramme(programmes[1], versions)).toEqual({ seances: 2, date: '2026-11-20T10:00:00.000Z' });
    expect(resumeProgramme({ id: 'c', nom: 'Vide', actif: false, archive: false }, versions)).toEqual({ seances: 0, date: undefined });
    const ordre = trierProgrammes([...programmes, { id: 'z', nom: 'Ancien', actif: false, archive: true }, { id: 'c', nom: 'Autre', actif: false, archive: false }]);
    expect(ordre.map((p) => p.id)).toEqual(['b', 'c', 'a', 'z']);
  });
});

describe('après la suppression d’un programme', () => {
  const actif = programmes[1];
  it('propose de choisir un nouveau programme actif s’il en reste', () => {
    expect(choisirApresSuppression(actif, [programmes[0]])).toBe(true);
    expect(choisirApresSuppression(actif, [{ id: 'z', nom: 'Ancien', actif: false, archive: true }])).toBe(true);
  });
  it('ne propose rien s’il n’en reste aucun, ou si le programme supprimé n’était pas actif', () => {
    expect(choisirApresSuppression(actif, [])).toBe(false);
    expect(choisirApresSuppression(actif, [actif])).toBe(false);
    expect(choisirApresSuppression(programmes[0], [actif])).toBe(false);
  });
});
