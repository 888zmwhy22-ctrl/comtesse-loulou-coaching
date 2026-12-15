import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import { historiqueExercice } from './progression';
import {
  ajouterSerie, calculerRangs, creerSeance, derniereFois, dureeMinutes, faitesCetteSemaine, preRemplir,
  minutesEcoulees, msAvantMinuteSuivante, seanceSuggeree, serieDepuisSaisie, texteDuree, texteOrdre, texteSerie,
} from './seance';
import type { Exercice, Seance, VersionProgramme } from './types';

const cat = new Map((seed.exercices as Exercice[]).map((e) => [e.id, e]));
const version: VersionProgramme = {
  id: 'v1', programmeId: 'p', date: '2026-11-01', source: 'import', seances: [
    { nom: 'Push', ordre: 1, exercices: [
      { exerciceId: 'dips', ordre: 1, series: 3, repsMin: 8, repsMax: 12, reposSec: 120, poidsCible: -20 },
      { exerciceId: 'butterfly', ordre: 2, series: 3, repsMin: 10, repsMax: 15, reposSec: 90 },
    ] },
    { nom: 'Pull', ordre: 2, exercices: [] },
    { nom: 'Upper', ordre: 3, exercices: [] },
  ],
};
const faite = (nom: string, jour: number): Seance => ({
  id: `${nom}${jour}`, debut: new Date(2026, 11, jour, 18).toISOString(), fin: 'x', type: 'programme', nomSeance: nom, decharge: false,
});

describe('creerSeance', () => {
  it('reprend les exercices de la séance du programme, rangs prévus compris', () => {
    const s = creerSeance('s', new Date(2026, 11, 7), 'programme', version, 'Push');
    expect(s).toMatchObject({ versionProgrammeId: 'v1', nomSeance: 'Push', decharge: false });
    expect(s.exercices!.map((e) => [e.exerciceId, e.rangPrevu, e.rangReel])).toEqual([['dips', 1, 0], ['butterfly', 2, 0]]);
  });
  it('séance libre : vide', () => {
    expect(creerSeance('s', new Date(), 'libre')).toMatchObject({ nomSeance: 'Séance libre', exercices: [] });
  });
});

describe('séance suggérée', () => {
  const maintenant = new Date(2026, 11, 10, 9);
  it('d’abord une séance jamais faite, dans l’ordre', () => {
    expect(seanceSuggeree(version, [faite('Push', 8)], maintenant)).toBe('Pull');
  });
  it('sinon celle faite il y a le plus longtemps', () => {
    const s = [faite('Push', 4), faite('Pull', 9), faite('Upper', 6), faite('Push', 1)];
    expect(seanceSuggeree(version, s, maintenant)).toBe('Push');
    expect(derniereFois(version, s, maintenant)).toEqual({ Push: 6, Pull: 1, Upper: 4 });
  });
  it('ignore séances en cours et supprimées', () => {
    const s = [{ ...faite('Push', 9), fin: undefined }, { ...faite('Pull', 9), supprimeeLe: 'x' }, faite('Upper', 9)];
    expect(seanceSuggeree(version, s, maintenant)).toBe('Push');
  });
  it('compte les séances distinctes faites cette semaine', () => {
    expect(faitesCetteSemaine(version, [faite('Push', 7), faite('Push', 9), faite('Pull', 6)], maintenant)).toBe(1);
  });
});

describe('rang réel', () => {
  it('suit l’heure de la première série validée', () => {
    const t = (m: number) => ({ ts: new Date(2026, 11, 7, 18, m).toISOString(), poids: 10, reps: 10, echauffement: false });
    const r = calculerRangs([
      { exerciceId: 'a', rangPrevu: 1, rangReel: 0, series: [t(20)] },
      { exerciceId: 'b', rangPrevu: 2, rangReel: 0, series: [] },
      { exerciceId: 'c', rangPrevu: 3, rangReel: 0, series: [t(30), t(5)] },
    ]);
    expect(r.map((e) => e.rangReel)).toEqual([2, 0, 1]);
    expect(texteOrdre(r[2])).toBe('Fait en 1er · prévu 3e');
    expect(texteOrdre(r[0])).toBe('Fait en 2e · prévu 1er');
    expect(texteOrdre({ rangReel: 2, rangPrevu: 2 })).toBeUndefined();
    expect(texteOrdre({ rangReel: 0, rangPrevu: 2 })).toBeUndefined();
  });

  it('ajouterSerie recalcule les rangs', () => {
    let s = creerSeance('s', new Date(2026, 11, 7), 'programme', version, 'Push');
    s = ajouterSerie(s, 1, { ts: new Date(2026, 11, 7, 18).toISOString(), poids: 30, reps: 12, echauffement: false });
    expect(s.exercices!.map((e) => e.rangReel)).toEqual([0, 1]);
  });
});

describe('preRemplir', () => {
  const dips = cat.get('dips')!;
  const couche = cat.get('developpe-couche-iso-lateral')!;
  const ligne = { repsMin: 8, repsMax: 12, poidsCible: -20 };
  const passe = (series: { poids: number; reps: number }[]): Seance => ({
    id: 'p', debut: '2026-12-01T18:00:00Z', fin: 'x', type: 'programme', decharge: false,
    exercices: [{ exerciceId: couche.id, rangReel: 1, series: series.map((x) => ({ ...x, ts: 't', echauffement: false })) }],
  });

  it('première fois : poids cible du programme', () => {
    expect(preRemplir(dips, undefined, [], ligne)).toEqual({ poids: -20, reps: 8, repsG: 8, repsD: 8 });
  });
  it('sinon : dernière performance', () => {
    const h = historiqueExercice([passe([{ poids: 60, reps: 10 }, { poids: 60, reps: 9 }])], couche);
    expect(preRemplir(couche, undefined, h, { repsMin: 8, repsMax: 12 })).toMatchObject({ poids: 60, reps: 10 });
  });
  it('prêt à monter : nouvelle charge, bas de fourchette', () => {
    const h = historiqueExercice([passe([{ poids: 60, reps: 12 }, { poids: 60, reps: 12 }])], couche);
    expect(preRemplir(couche, undefined, h, { repsMin: 8, repsMax: 12 })).toMatchObject({ poids: 62.5, reps: 8 });
  });
  it('pendant la séance : la série précédente du jour', () => {
    const se = { exerciceId: couche.id, rangReel: 1, series: [{ ts: 't', poids: 57.5, reps: 11, echauffement: false }] };
    expect(preRemplir(couche, se, [], ligne)).toMatchObject({ poids: 57.5, reps: 11 });
  });
});

describe('séries et durée', () => {
  it('construit une série selon le type d’exercice', () => {
    const saisie = { poids: 12, reps: 10, repsG: 10, repsD: 9 };
    expect(serieDepuisSaisie(saisie, cat.get('mono-extension-triceps-un-bras')!, new Date(0))).toEqual({ ts: new Date(0).toISOString(), poids: 12, repsG: 10, repsD: 9, echauffement: false });
    expect(serieDepuisSaisie(saisie, cat.get('dips')!, new Date(0), true)).toMatchObject({ reps: 10, echauffement: true });
    expect(texteSerie({ ts: '', poids: 57.5, reps: 10, echauffement: false })).toBe('57,5×10');
    expect(texteSerie({ ts: '', poids: 12, repsG: 10, repsD: 9, echauffement: false })).toBe('12×10/9');
  });
  it('durée', () => {
    expect(dureeMinutes({ debut: '2026-12-07T18:00:00Z', fin: '2026-12-07T19:12:00Z' })).toBe(72);
    expect(texteDuree(72)).toBe('1 h 12');
    expect(texteDuree(45)).toBe('45 min');
  });
});

describe('durée de la séance en cours', () => {
  const debut = '2026-12-15T18:00:00Z';
  const a = (iso: string) => new Date(iso);

  it('compte les minutes entières écoulées depuis l’heure de début', () => {
    expect(minutesEcoulees(debut, a('2026-12-15T18:00:00Z'))).toBe(0);
    expect(minutesEcoulees(debut, a('2026-12-15T18:00:59Z'))).toBe(0);
    expect(minutesEcoulees(debut, a('2026-12-15T18:38:00Z'))).toBe(38);
    expect(minutesEcoulees(debut, a('2026-12-15T18:38:59Z'))).toBe(38);
    expect(texteDuree(minutesEcoulees(debut, a('2026-12-15T19:05:10Z')))).toBe('1 h 05');
  });

  it('ne descend jamais sous 0 (horloge décalée)', () => {
    expect(minutesEcoulees(debut, a('2026-12-15T17:59:00Z'))).toBe(0);
  });

  it('attend juste le prochain changement de minute', () => {
    expect(msAvantMinuteSuivante(debut, a('2026-12-15T18:00:00Z'))).toBe(60_000);
    expect(msAvantMinuteSuivante(debut, a('2026-12-15T18:38:45Z'))).toBe(15_000);
    expect(msAvantMinuteSuivante(debut, a('2026-12-15T17:59:30Z'))).toBe(30_000);
  });
});
