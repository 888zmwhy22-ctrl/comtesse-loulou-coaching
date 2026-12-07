import { describe, expect, it } from 'vitest';
import seed from '../../seed/catalogue.json';
import {
  ajouterAlias, apportParSerie, estUtilise, exercicesProches, genererIdApp, nomsProches, suggestionsRemplacement, filtrerExercices, formaterDuree, genererId, grouperParGroupe,
  lireNombre, niveauSuivant, normaliser, nouvelExercice, retirerDeHistorique, usagesExercice,
  validerExercice,
} from './catalogue';
import type { Exercice, Muscle, Seance, VersionProgramme } from './types';

const muscles = seed.muscles as Muscle[];
const catalogue = seed.exercices as Exercice[];

function exo(partiel: Partial<Exercice> = {}): Exercice {
  return {
    ...nouvelExercice(), id: 'x', nom: 'Curl test', groupe: 'Bras', materiel: 'Haltères',
    muscles: [{ muscleId: 'biceps', niveau: 'principal' }], ...partiel,
  };
}

describe('catalogue de départ', () => {
  it('contient 22 muscles, dont 8 suivis sans cible', () => {
    expect(muscles).toHaveLength(22);
    expect(muscles.filter((m) => m.suiviSansCible)).toHaveLength(8);
  });

  it('a 36 exercices, tous valides et aux identifiants uniques', () => {
    expect(catalogue).toHaveLength(36);
    expect(new Set(catalogue.map((e) => e.id)).size).toBe(36);
    for (const ex of catalogue) expect(validerExercice(ex, catalogue, muscles), ex.nom).toEqual([]);
  });
});

describe('normaliser et genererId', () => {
  it('ignore accents, majuscules et espaces', () => {
    expect(normaliser('  Écarté   Pec Deck ')).toBe('ecarte pec deck');
  });

  it('tire un identifiant du nom', () => {
    expect(genererId('Développé incliné (Hammer)', [])).toBe('developpe-incline-hammer');
  });

  it('ajoute un suffixe si l’identifiant est pris', () => {
    expect(genererId('Dips', ['dips', 'dips-2'])).toBe('dips-3');
  });

  it('a une valeur de repli pour un nom sans lettres', () => {
    expect(genererId('???', [])).toBe('exercice');
  });
});

describe('lireNombre et formats', () => {
  it('accepte la virgule', () => {
    expect(lireNombre('2,5')).toBe(2.5);
    expect(lireNombre(' 12 ')).toBe(12);
    expect(lireNombre('-20')).toBe(-20);
  });
  it('refuse le texte', () => {
    expect(lireNombre('')).toBeNaN();
    expect(lireNombre('2,5kg')).toBeNaN();
  });
  it('formate le repos en minutes', () => {
    expect(formaterDuree(90)).toBe('1:30');
    expect(formaterDuree(120)).toBe('2:00');
    expect(formaterDuree(45)).toBe('0:45');
  });
});

describe('niveauSuivant', () => {
  it('fait le tour des quatre niveaux', () => {
    expect(niveauSuivant('principal')).toBe('secondaire');
    expect(niveauSuivant('stabilisateur')).toBe('principal');
  });
});

describe('validerExercice', () => {
  it('accepte une fiche complète', () => {
    expect(validerExercice(exo(), [], muscles)).toEqual([]);
  });

  it('exige un nom unique, sans tenir compte des accents ni des majuscules', () => {
    const autre = exo({ id: 'y', nom: 'CURL TÉST' });
    expect(validerExercice(exo(), [autre], muscles)).toContain('Un exercice porte déjà ce nom.');
  });

  it('autorise à garder son propre nom en modification', () => {
    expect(validerExercice(exo(), [exo()], muscles)).toEqual([]);
  });

  it('exige exactement un muscle principal en muscu', () => {
    expect(validerExercice(exo({ muscles: [] }), [], muscles)).toContain('Choisis un muscle principal.');
    const deux = exo({ muscles: [
      { muscleId: 'biceps', niveau: 'principal' }, { muscleId: 'triceps', niveau: 'principal' },
    ] });
    expect(validerExercice(deux, [], muscles)).toContain('Un seul muscle principal par exercice.');
  });

  it('n’exige pas de muscle pour la mobilité', () => {
    expect(validerExercice(exo({ categorie: 'mobilite', muscles: [], dureeSec: 60 }), [], muscles)).toEqual([]);
  });

  it('refuse un muscle inconnu ou en double', () => {
    const e = exo({ muscles: [
      { muscleId: 'biceps', niveau: 'principal' }, { muscleId: 'biceps', niveau: 'secondaire' },
      { muscleId: 'oreilles', niveau: 'tertiaire' },
    ] });
    const erreurs = validerExercice(e, [], muscles);
    expect(erreurs).toContain('Un muscle est listé deux fois.');
    expect(erreurs).toContain('Muscle inconnu : oreilles.');
  });

  it('vérifie reps, repos et pas de charge', () => {
    const erreurs = validerExercice(exo({ repsMin: 0, repsMax: -1, reposSec: -5, pasCharge: 0 }), [], muscles);
    expect(erreurs).toHaveLength(4);
    expect(validerExercice(exo({ repsMin: 12, repsMax: 8 }), [], muscles))
      .toContain('Reps maximum : au moins égal au minimum.');
  });

  it('« un bras à la fois » exige un exercice unilatéral', () => {
    expect(validerExercice(exo({ saisieParCote: true }), [], muscles)).toHaveLength(1);
    expect(validerExercice(exo({ saisieParCote: true, unilateral: true }), [], muscles)).toEqual([]);
  });

  it('exige groupe et matériel', () => {
    expect(validerExercice(exo({ groupe: '', materiel: ' ' }), [], muscles)).toEqual([
      'Choisis un groupe.', 'Indique le matériel.',
    ]);
  });
});

describe('apportParSerie', () => {
  it('liste les coefficients non nuls, du principal au tertiaire', () => {
    const v = catalogue.find((e) => e.id === 'squat')!;
    expect(apportParSerie(v, muscles).map((m) => [m.nom, m.coefficient])).toEqual([
      ['Quadriceps', 1], ['Fessiers', 0.5], ['Adducteurs', 0.5],
    ]);
  });
});

describe('filtrerExercices et grouperParGroupe', () => {
  it('cherche sans accents, sur plusieurs mots et sur la marque', () => {
    expect(filtrerExercices(catalogue, 'presse hammer').map((e) => e.id)).toEqual(['presse-a-cuisses-hammer']);
    expect(filtrerExercices(catalogue, 'ecarte').map((e) => e.id)).toEqual(['ecarte-pec-deck-hammer']);
  });

  it('filtre par groupe', () => {
    expect(filtrerExercices(catalogue, '', 'Abdos')).toHaveLength(3);
  });

  it('range les groupes dans l’ordre fixe et les exercices par nom', () => {
    const g = grouperParGroupe(catalogue);
    expect(g.map((x) => x.groupe)).toEqual(['Pecs', 'Dos', 'Épaules', 'Bras', 'Jambes', 'Abdos']);
    expect(g.find((x) => x.groupe === 'Abdos')!.exercices.map((e) => e.nom)).toEqual([
      'Crunch poulie haute', 'Enroulé de jambes (banc incliné)', 'Pallof press',
    ]);
  });
});

describe('usages et suppression', () => {
  const serie = { ts: '2026-12-01T18:00:00Z', poids: 10, reps: 10, echauffement: false };
  const seances: Seance[] = [
    { id: 's1', debut: '2026-12-01', type: 'programme', decharge: false, exercices: [
      { exerciceId: 'dips', rangReel: 1, series: [serie, serie] },
      { exerciceId: 'butterfly', rangReel: 2, series: [serie] },
    ] },
    { id: 's2', debut: '2026-12-03', type: 'libre', decharge: false, exercices: [
      { exerciceId: 'dips', rangReel: 1, series: [serie] },
    ] },
    { id: 's3', debut: '2026-12-04', type: 'programme', decharge: false, exercices: [
      { exerciceId: 'ecarte-pec-deck-hammer', remplaceExerciceId: 'dips', rangReel: 1, series: [serie] },
    ] },
    { id: 's4', debut: '2026-12-05', type: 'course', decharge: false, course: { distanceKm: 5, dureeSec: 1500, type: 'footing' } },
  ];
  const versions: VersionProgramme[] = [
    { id: 'v1', programmeId: 'p1', date: '2026-12-01', source: 'import', seances: [
      { nom: 'Push', ordre: 1, exercices: [{ exerciceId: 'dips', ordre: 1, series: 3, repsMin: 8, repsMax: 12, reposSec: 120 }] },
    ] },
  ];

  it('compte séances, séries et programmes', () => {
    expect(usagesExercice('dips', seances, versions)).toEqual({
      seances: 2, series: 3, versions: 1, programmeIds: ['p1'],
    });
    const libre = usagesExercice('leg-extension', seances, versions);
    expect(estUtilise(libre)).toBe(false);
  });

  it('retire l’exercice, supprime les séances devenues vides, garde les remplacements', () => {
    const r = retirerDeHistorique('dips', seances);
    expect(r.supprimees).toEqual(['s2']);
    expect(r.modifiees.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(r.modifiees[0].exercices!.map((e) => e.exerciceId)).toEqual(['butterfly']);
    expect(r.modifiees[1].exercices![0]).not.toHaveProperty('remplaceExerciceId');
  });
});

describe('suggestionsRemplacement', () => {
  it('même muscle principal, puis même cible, puis même groupe', () => {
    const cible = (id?: string) => muscles.find((m) => m.id === id)?.groupeCible ?? id;
    const dips = catalogue.find((e) => e.id === 'dips')!;
    const s = suggestionsRemplacement(dips, catalogue, cible);
    // Aucun autre exercice n'a Pecs bas en principal : les autres exercices de pecs viennent en premier.
    expect(s.slice(0, 4)).toEqual(['butterfly', 'developpe-couche-iso-lateral', 'developpe-incline-convergent', 'ecarte-pec-deck-hammer']);
    expect(s).not.toContain('dips');
    expect(s).not.toContain('squat');
    const curl = catalogue.find((e) => e.id === 'curl-halteres-assis')!;
    expect(suggestionsRemplacement(curl, catalogue, cible).slice(0, 2)).toEqual(['curl-larry-scott-machine', 'curl-larry-scott-pupitre']);
  });
});

describe('identifiants et doublons', () => {
  const cat = catalogue;
  it('identifiant d’un exercice créé dans l’app : nom + suffixe aléatoire, unique', () => {
    let i = 0;
    const suite = [0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5];
    const id = genererIdApp('Développé couché (Technogym)', ['developpe-couche-technogym-aaaa'], () => suite[i++ % suite.length]);
    expect(id).toMatch(/^developpe-couche-technogym-[a-z0-9]{4}$/);
    expect(id).not.toBe('developpe-couche-technogym-aaaa');
  });

  it('noms proches : inclusion, faute de frappe, mots en commun', () => {
    expect(nomsProches('Butterfly', 'Butterfly machine')).toBe(true);
    expect(nomsProches('Butterfy', 'Butterfly')).toBe(true);
    expect(nomsProches('Développé incliné haltères', 'Développé incliné convergent')).toBe(true);
    expect(nomsProches('Leg extension', 'Leg curl couché')).toBe(false);
    expect(nomsProches('Squat', 'Hip thrust')).toBe(false);
  });

  it('avertit seulement pour le même muscle principal', () => {
    const nouveau = { id: '', nom: 'Butterfly machine', muscles: [{ muscleId: 'pecs-milieu', niveau: 'principal' as const }] };
    expect(exercicesProches(nouveau, cat).map((e) => e.id)).toEqual(['butterfly']);
    const autreMuscle = { ...nouveau, nom: 'Butterfly', muscles: [{ muscleId: 'epaules-arriere', niveau: 'principal' as const }] };
    expect(exercicesProches(autreMuscle, cat).map((e) => e.id)).toEqual(['reverse-butterfly']);
    expect(exercicesProches({ ...nouveau, muscles: [] }, cat)).toEqual([]);
  });

  it('les alias comptent aussi', () => {
    const avecAlias = cat.map((e) => (e.id === 'curl-halteres-assis' ? { ...e, alias: ['Curl araignée'] } : e));
    const nouveau = { id: '', nom: 'Curl araignee', muscles: [{ muscleId: 'biceps', niveau: 'principal' as const }] };
    expect(exercicesProches(nouveau, avecAlias).map((e) => e.id)).toContain('curl-halteres-assis');
  });

  it('ajouterAlias : sans doublon ni le nom lui-même', () => {
    const dips = cat.find((e) => e.id === 'dips')!;
    const a = ajouterAlias(dips, 'Dips aux barres');
    expect(a.alias).toEqual(['Dips aux barres']);
    expect(ajouterAlias(a, 'dips aux BARRES')).toBe(a);
    expect(ajouterAlias(dips, 'DIPS')).toBe(dips);
  });

  it('la recherche trouve aussi par alias', () => {
    const avecAlias = cat.map((e) => (e.id === 'dips' ? { ...e, alias: ['Barres parallèles'] } : e));
    expect(filtrerExercices(avecAlias, 'paralleles').map((e) => e.id)).toEqual(['dips']);
  });
});
