import { describe, expect, it } from 'vitest';
import { validerExercice } from './catalogue';
import {
  COLONNES_ROUTINE, deplacer, exerciceRoutineDepuisLigne, exercicesDeRoutine, lireLignesRoutine, ordreApresImport,
  ordresDepuisListe, passages, ajouterEnFin, ajoutablesARoutine, preparerImportRoutine, rapprocherRoutine, retiresParImport, texteMesure,
} from './routines';
import type { Exercice } from './types';

const ex = (id: string, nom: string, categorie: Exercice['categorie'], extra: Partial<Exercice> = {}): Exercice => ({
  id, nom, groupe: '', materiel: 'Aucun', typeCharge: 'corps', unilateral: false, saisieParCote: false, pasCharge: 2.5,
  repsMin: 8, repsMax: 12, reposSec: 0, muscles: [], archive: false, categorie, ...extra,
});

const catalogue: Exercice[] = [
  ex('cercles-bras', 'Cercles de bras', 'echauffement', { ordreRoutine: 2 }),
  ex('jumping-jacks', 'Jumping jacks', 'echauffement', { ordreRoutine: 1, alias: ['JJ'] }),
  ex('bandes', 'Bandes élastiques', 'echauffement'),
  ex('a-rotations', 'Rotations de hanche', 'echauffement'),
  ex('chat-vache', 'Chat-vache', 'mobilite', { creeDansApp: true }),
  ex('butterfly', 'Butterfly', 'muscu', { groupe: 'Pecs' }),
];

describe('ordre des routines', () => {
  it('suit l’ordre défini, puis le nom pour les exercices sans place', () => {
    expect(exercicesDeRoutine(catalogue, 'echauffement').map((e) => e.id))
      .toEqual(['jumping-jacks', 'cercles-bras', 'bandes', 'a-rotations']);
  });
  it('déplace un élément et numérote à partir de 1', () => {
    expect(deplacer(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(deplacer(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(deplacer(['a', 'b'], 1, 9)).toEqual(['a', 'b']);
    expect(ordresDepuisListe(['b', 'a'])).toEqual({ b: 1, a: 2 });
  });
  it('après import : le fichier seul par défaut, puis les exercices gardés dans leur ordre actuel', () => {
    expect(retiresParImport(catalogue, 'echauffement', ['bandes', 'jumping-jacks']).map((e) => e.id))
      .toEqual(['cercles-bras', 'a-rotations']);
    expect(ordreApresImport(catalogue, 'echauffement', ['bandes', 'jumping-jacks'])).toEqual(['bandes', 'jumping-jacks']);
    expect(ordreApresImport(catalogue, 'echauffement', ['bandes', 'jumping-jacks'], ['a-rotations', 'cercles-bras']))
      .toEqual(['bandes', 'jumping-jacks', 'cercles-bras', 'a-rotations']);
  });
  it('n’affiche pas les exercices retirés de la routine', () => {
    const c = catalogue.map((e) => (e.id === 'cercles-bras' ? { ...e, horsRoutine: true } : e));
    expect(exercicesDeRoutine(c, 'echauffement').map((e) => e.id)).toEqual(['jumping-jacks', 'bandes', 'a-rotations']);
  });
});

describe('mesure', () => {
  it('affiche reps, séries et côté', () => {
    expect(texteMesure({ mesure: 'reps', repsRoutine: 3, seriesRoutine: 2, parCote: true })).toBe('3 reps × 2 · par côté');
    expect(texteMesure({ dureeSec: 30, seriesRoutine: 2 })).toBe('0:30 × 2');
    expect(texteMesure({})).toBe('1:00');
  });
  it('compte les passages du minuteur', () => {
    expect(passages({ seriesRoutine: 2, parCote: true })).toBe(4);
    expect(passages({})).toBe(1);
  });
  it('valide les reps d’un exercice en reps', () => {
    const base = ex('x', 'X', 'mobilite');
    expect(validerExercice({ ...base, mesure: 'reps' }, [], [])).toContain('Répétitions : au moins 1.');
    expect(validerExercice({ ...base, mesure: 'reps', repsRoutine: 5, seriesRoutine: 2 }, [], [])).toEqual([]);
    expect(validerExercice({ ...base, seriesRoutine: 0 }, [], [])).toContain('Séries : au moins 1.');
  });
});

const entetes = [...COLONNES_ROUTINE];
const feuille: unknown[][] = [
  entetes,
  ['Échauffement', 2, '', 'jj', 'Reps', '', 20, 2, 'Non', ''],
  ['echauffement', 1, '', 'Bandes élastiques', 'Durée', 45, '', '', 'oui', 'Coudes serrés'],
  [],
  ['Mobilité', 1, 'chat-vache', 'Chat vache', 'Reps', '', '8', 1, '', ''],
  ['Mobilité', 2, '', 'Pigeon', '', '', 3, 2, 'Oui', ''],
  ['Yoga', 1, '', 'Lotus', 'Durée', 30, '', 1, 'Non', ''],
  ['Mobilité', 3, '', 'Pigeon', 'Durée', 0, '', 1, 'peut-être', ''],
  ['Mobilité', 4, '', 'pigeon', 'Durée', 30, '', 1, 'non', ''],
];

describe('lireLignesRoutine', () => {
  const { lignes, erreurs } = lireLignesRoutine(feuille);
  it('lit et trie les lignes par routine puis par ordre', () => {
    expect(lignes.map((l) => l.exercice)).toEqual(['Bandes élastiques', 'jj', 'Chat vache', 'Pigeon']);
    expect(lignes[0]).toMatchObject({ categorie: 'echauffement', mesure: 'duree', dureeSec: 45, series: 1, parCote: true, consigne: 'Coudes serrés' });
    expect(lignes[1]).toMatchObject({ mesure: 'reps', reps: 20, series: 2, parCote: false });
    expect(lignes[2]).toMatchObject({ idExercice: 'chat-vache', reps: 8 });
  });
  it('déduit la mesure quand elle manque', () => {
    expect(lignes[3]).toMatchObject({ mesure: 'reps', reps: 3, series: 2, parCote: true });
  });
  it('signale les lignes invalides et les doublons', () => {
    expect(erreurs.map((e) => e.ligne)).toEqual([7, 8, 9]);
    expect(erreurs[0].message).toContain('routine inconnue');
    expect(erreurs[1].message).toMatch(/durée invalide.*Par côté/);
    expect(erreurs[2].message).toContain('déjà dans la routine');
  });
  it('exige les colonnes Routine, Ordre et Exercice', () => {
    expect(lireLignesRoutine([['Routine', 'Exercice']]).erreurs[0].message).toBe('Colonnes absentes : Ordre.');
  });
});

describe('import d’une routine', () => {
  const { lignes } = lireLignesRoutine(feuille);
  it('rapproche par ID, nom exact puis alias, et repère une autre catégorie', () => {
    const r = rapprocherRoutine([...lignes, { ...lignes[0], exercice: 'BUTTERFLY', categorie: 'etirement' }], catalogue);
    expect(r.map((x) => [x.exerciceId, x.par])).toEqual([
      ['bandes', 'nom'], ['jumping-jacks', 'alias'], ['chat-vache', 'id'], [undefined, undefined], ['butterfly', 'nom'],
    ]);
    expect(r[4].autreCategorie).toBe('muscu');
  });
  it('crée une fiche valide dans la bonne catégorie', () => {
    const f = exerciceRoutineDepuisLigne(lignes[3], 'pigeon');
    expect(f).toMatchObject({ categorie: 'mobilite', mesure: 'reps', repsRoutine: 3, seriesRoutine: 2, parCote: true });
    expect(validerExercice(f, catalogue, [])).toEqual([]);
  });
  it('met à jour mesures, alias, mention « créé dans l’app » et ordre ; retire les absents par défaut', () => {
    const { fiches, routines, retires } = preparerImportRoutine(lignes, { 'mobilite|pigeon': { type: 'creer' } }, catalogue, () => 'pigeon');
    const parId = new Map(fiches.map((f) => [f.id, f]));
    expect(routines).toEqual(['echauffement', 'mobilite']);
    expect(parId.get('bandes')).toMatchObject({ ordreRoutine: 1, dureeSec: 45, parCote: true, note: 'Coudes serrés' });
    expect(parId.get('jumping-jacks')).toMatchObject({ ordreRoutine: 2, mesure: 'reps', repsRoutine: 20, alias: ['JJ'] });
    expect(retires).toEqual(['cercles-bras', 'a-rotations']);
    expect(parId.get('cercles-bras')).toMatchObject({ horsRoutine: true, categorie: 'echauffement', nom: 'Cercles de bras' });
    expect(parId.get('cercles-bras')?.ordreRoutine).toBeUndefined();
    expect(parId.get('a-rotations')?.horsRoutine).toBe(true);
    expect(parId.get('chat-vache')).toMatchObject({ ordreRoutine: 1, repsRoutine: 8 });
    expect(parId.get('chat-vache')?.creeDansApp).toBeUndefined();
    expect(parId.get('pigeon')).toMatchObject({ ordreRoutine: 2, categorie: 'mobilite' });
    expect(parId.has('butterfly')).toBe(false);
  });
  it('garde à la fin les exercices absents cochés', () => {
    const { fiches, retires } = preparerImportRoutine(lignes, { 'mobilite|pigeon': { type: 'creer' } }, catalogue, () => 'pigeon', ['a-rotations']);
    const parId = new Map(fiches.map((f) => [f.id, f]));
    expect(retires).toEqual(['cercles-bras']);
    expect(parId.get('a-rotations')).toMatchObject({ ordreRoutine: 3 });
    expect(parId.get('a-rotations')?.horsRoutine).toBeUndefined();
  });
  it('remet dans la routine un exercice retiré que le fichier cite à nouveau', () => {
    const c = catalogue.map((e) => (e.id === 'bandes' ? { ...e, horsRoutine: true } : e));
    const { fiches } = preparerImportRoutine(lignes, { 'mobilite|pigeon': { type: 'creer' } }, c, () => 'pigeon');
    const bandes = fiches.find((f) => f.id === 'bandes')!;
    expect(bandes.horsRoutine).toBeUndefined();
    expect(bandes.ordreRoutine).toBe(1);
  });
  it('enregistre le nom importé comme alias lors d’une association manuelle', () => {
    const l = lireLignesRoutine([entetes, ['Échauffement', 1, '', 'Moulinets', 'Durée', 30, '', 1, 'Non', '']]).lignes;
    const { fiches } = preparerImportRoutine(l, { 'echauffement|moulinets': { type: 'existant', exerciceId: 'cercles-bras', manuel: true } }, catalogue, () => 'x');
    expect(fiches.find((f) => f.id === 'cercles-bras')).toMatchObject({ alias: ['Moulinets'], ordreRoutine: 1 });
  });
  it('refuse un exercice d’une autre catégorie', () => {
    const l = lireLignesRoutine([entetes, ['Étirements', 1, '', 'Butterfly', 'Durée', 30, '', 1, 'Non', '']]).lignes;
    expect(() => preparerImportRoutine(l, {}, catalogue, () => 'x')).toThrow(/autre catégorie/);
  });
});

describe('ajouter un exercice à la routine', () => {
  const c = catalogue.map((e) => (e.id === 'cercles-bras' ? { ...e, horsRoutine: true, ordreRoutine: undefined } : e));
  it('propose les exercices retirés de la même catégorie', () => {
    expect(ajoutablesARoutine(c, 'echauffement').map((e) => e.id)).toEqual(['cercles-bras']);
    expect(ajoutablesARoutine(c, 'mobilite')).toEqual([]);
  });
  it('remet un exercice retiré à la fin et renumérote la routine', () => {
    const modifiees = ajouterEnFin(c, 'echauffement', 'cercles-bras');
    const apres = c.map((e) => modifiees.find((m) => m.id === e.id) ?? e);
    expect(exercicesDeRoutine(apres, 'echauffement').map((e) => [e.id, e.ordreRoutine]))
      .toEqual([['jumping-jacks', 1], ['bandes', 2], ['a-rotations', 3], ['cercles-bras', 4]]);
    expect(modifiees.find((m) => m.id === 'cercles-bras')?.horsRoutine).toBeUndefined();
    expect(modifiees.some((m) => m.id === 'jumping-jacks')).toBe(false);
  });
  it('refuse un exercice d’une autre catégorie', () => {
    expect(() => ajouterEnFin(c, 'echauffement', 'butterfly')).toThrow(/n'est pas un exercice/);
  });
});
