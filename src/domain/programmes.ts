// Programmes : lecture du fichier Excel, rapprochement avec le catalogue, versions, différences, export.
import { formaterDuree, formaterNombre, normaliser } from './catalogue';
import type { Exercice, ExerciceProgramme, Muscle, Niveau, Programme, Seance, VersionProgramme } from './types';
import { apportParCible } from './volume';

export const COLONNES = [
  'Programme', 'Séance', 'Ordre', 'Exercice', 'Muscle principal', 'Muscles secondaires',
  'Muscles tertiaires', 'Stabilisateurs', 'Type de charge', 'Séries', 'Reps min', 'Reps max',
  'Poids cible (kg)', 'Repos (s)', 'Superset', 'Note', 'ID exercice',
] as const;

const OBLIGATOIRES = ['Programme', 'Séance', 'Ordre', 'Exercice', 'Séries', 'Reps min', 'Reps max'];
export const REPOS_DEFAUT = 120;

export interface LigneProgramme {
  numero: number;              // numéro de ligne dans le fichier (1 = en-têtes)
  programme: string;
  seance: string;
  ordre: number;
  exercice: string;
  /** Colonne facultative « ID exercice » : identifiant de la feuille Catalogue du dernier export. */
  idExercice?: string;
  musclePrincipal?: string;
  musclesSecondaires: string[];
  musclesTertiaires: string[];
  stabilisateurs: string[];
  typeCharge: Exercice['typeCharge'];
  series: number;
  repsMin: number;
  repsMax: number;
  poidsCible?: number;
  reposSec: number;
  superset: boolean;
  note?: string;
}

export interface ErreurLigne { ligne: number; message: string }

const texte = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

function nombre(v: unknown): number {
  if (typeof v === 'number') return v;
  const t = texte(v).replace(',', '.');
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}

const VRAI = new Set(['oui', 'x', '1', 'true', 'vrai', 'yes', 'o', 'avec suivant']);

const TYPES: Record<string, Exercice['typeCharge']> = {
  externe: 'externe', 'charge externe': 'externe',
  corps: 'corps', 'poids du corps': 'corps', 'poids de corps': 'corps',
  assiste: 'assiste',
};

/** Résout un nom de muscle (ou son identifiant) en identifiant. « Pecs » seul = Pecs milieu. */
export function indexMuscles(muscles: Muscle[]): (nom: string) => string | undefined {
  const index = new Map<string, string>();
  for (const m of muscles) {
    index.set(normaliser(m.nom), m.id);
    index.set(normaliser(m.id), m.id);
    index.set(normaliser(m.id.replace(/-/g, ' ')), m.id);
  }
  const alias: Record<string, string> = {
    pecs: 'pecs-milieu', pectoraux: 'pecs-milieu', trapezes: 'haut-du-dos', 'haut du dos': 'haut-du-dos',
    'avant-bras': 'brachial-avant-bras', 'avant bras': 'brachial-avant-bras', abducteurs: 'moyen-fessier',
    'moyen fessier': 'moyen-fessier', 'coiffe des rotateurs': 'coiffe', dos: 'dorsaux', 'grand dorsal': 'dorsaux',
    epaules: 'epaules-avant', deltoides: 'epaules-avant', quadri: 'quadriceps', abdominaux: 'abdos',
  };
  for (const [a, id] of Object.entries(alias)) if (!index.has(a) && muscles.some((m) => m.id === id)) index.set(a, id);
  return (nom) => index.get(normaliser(nom));
}

/**
 * Lit les lignes d'une feuille (première ligne = en-têtes). Les lignes vides sont ignorées ;
 * les lignes incomplètes sont signalées et écartées.
 */
export function lireLignesProgramme(
  feuille: unknown[][], muscles: Muscle[],
): { lignes: LigneProgramme[]; erreurs: ErreurLigne[] } {
  const erreurs: ErreurLigne[] = [];
  const [entetes = [], ...donnees] = feuille;
  const position = new Map<string, number>();
  entetes.forEach((e, i) => position.set(normaliser(texte(e)), i));
  const col = (nom: string) => position.get(normaliser(nom));

  const manquantes = OBLIGATOIRES.filter((c) => col(c) === undefined);
  if (manquantes.length) {
    return { lignes: [], erreurs: [{ ligne: 1, message: `Colonnes absentes : ${manquantes.join(', ')}.` }] };
  }
  const muscle = indexMuscles(muscles);
  const lignes: LigneProgramme[] = [];

  donnees.forEach((brute, i) => {
    const numero = i + 2;
    const val = (nom: string) => { const c = col(nom); return c === undefined ? undefined : brute?.[c]; };
    if (!brute || brute.every((c) => texte(c) === '')) return;
    const problemes: string[] = [];

    const listeMuscles = (nom: string) => texte(val(nom)).split(/[,;/]/).map((m) => m.trim()).filter(Boolean).map((m) => {
      const id = muscle(m);
      if (!id) problemes.push(`muscle inconnu « ${m} »`);
      return id;
    }).filter((x): x is string => !!x);

    const programme = texte(val('Programme'));
    const seance = texte(val('Séance'));
    const exercice = texte(val('Exercice'));
    if (!programme) problemes.push('programme manquant');
    if (!seance) problemes.push('séance manquante');
    if (!exercice) problemes.push('exercice manquant');
    const ordre = nombre(val('Ordre'));
    const series = nombre(val('Séries'));
    const repsMin = nombre(val('Reps min'));
    const repsMax = nombre(val('Reps max'));
    if (!Number.isInteger(ordre) || ordre < 1) problemes.push('ordre invalide');
    if (!Number.isInteger(series) || series < 1) problemes.push('séries invalides');
    if (!Number.isInteger(repsMin) || repsMin < 1) problemes.push('reps min invalides');
    if (!Number.isInteger(repsMax) || repsMax < repsMin) problemes.push('reps max invalides');

    const principalBrut = texte(val('Muscle principal'));
    const musclePrincipal = principalBrut ? muscle(principalBrut) : undefined;
    if (principalBrut && !musclePrincipal) problemes.push(`muscle inconnu « ${principalBrut} »`);
    const musclesSecondaires = listeMuscles('Muscles secondaires');
    const musclesTertiaires = listeMuscles('Muscles tertiaires');
    const stabilisateurs = listeMuscles('Stabilisateurs');

    const typeBrut = normaliser(texte(val('Type de charge')));
    const typeCharge = typeBrut ? TYPES[typeBrut] : 'externe';
    if (!typeCharge) problemes.push(`type de charge inconnu « ${texte(val('Type de charge'))} »`);

    const poidsBrut = texte(val('Poids cible (kg)'));
    const poidsCible = poidsBrut ? nombre(poidsBrut) : undefined;
    if (poidsCible !== undefined && Number.isNaN(poidsCible)) problemes.push('poids cible invalide');
    const reposBrut = texte(val('Repos (s)'));
    const reposSec = reposBrut ? nombre(reposBrut) : REPOS_DEFAUT;
    if (!Number.isFinite(reposSec) || reposSec < 0) problemes.push('repos invalide');

    if (problemes.length) {
      erreurs.push({ ligne: numero, message: `${exercice || 'Ligne'} : ${problemes.join(', ')}.` });
      return;
    }
    lignes.push({
      numero, programme, seance, ordre, exercice, idExercice: texte(val('ID exercice')) || undefined, musclePrincipal,
      musclesSecondaires, musclesTertiaires, stabilisateurs, typeCharge: typeCharge!,
      series, repsMin, repsMax, poidsCible, reposSec,
      superset: VRAI.has(normaliser(texte(val('Superset')))),
      note: texte(val('Note')) || undefined,
    });
  });

  const programmes = [...new Set(lignes.map((l) => l.programme))];
  if (programmes.length > 1) {
    erreurs.unshift({ ligne: 1, message: `Plusieurs programmes dans le fichier : ${programmes.join(', ')}. Un seul par fichier.` });
  }
  return { lignes, erreurs };
}

export interface Rapprochement {
  nom: string;
  cle: string;
  exerciceId?: string;   // fiche du catalogue retrouvée, s'il y en a une
  /** Comment la fiche a été retrouvée. */
  par?: 'id' | 'nom' | 'alias';
  ligne: LigneProgramme; // première ligne où l'exercice apparaît
}

/** Clé d'un exercice du fichier : son ID s'il en a un, sinon son nom. */
export const cleLigne = (l: Pick<LigneProgramme, 'exercice' | 'idExercice'>) =>
  (l.idExercice ? `id:${l.idExercice}` : normaliser(l.exercice));

/** Rapproche chaque exercice du fichier d'une fiche du catalogue : par ID, puis nom exact, puis alias. */
export function rapprocherExercices(lignes: LigneProgramme[], catalogue: Exercice[]): Rapprochement[] {
  const ids = new Set(catalogue.map((e) => e.id));
  const parNom = new Map(catalogue.map((e) => [normaliser(e.nom), e.id]));
  const parAlias = new Map<string, string>();
  for (const e of catalogue) for (const a of e.alias ?? []) if (!parAlias.has(normaliser(a))) parAlias.set(normaliser(a), e.id);
  const vus = new Map<string, Rapprochement>();
  for (const l of lignes) {
    const cle = cleLigne(l);
    if (vus.has(cle)) continue;
    const nom = normaliser(l.exercice);
    const trouve: Pick<Rapprochement, 'exerciceId' | 'par'> =
      l.idExercice && ids.has(l.idExercice) ? { exerciceId: l.idExercice, par: 'id' }
        : parNom.has(nom) ? { exerciceId: parNom.get(nom), par: 'nom' }
          : parAlias.has(nom) ? { exerciceId: parAlias.get(nom), par: 'alias' }
            : {};
    vus.set(cle, { nom: l.exercice, cle, ligne: l, ...trouve });
  }
  return [...vus.values()];
}

const GROUPE_PAR_MUSCLE: Record<string, string> = {
  'pecs-haut': 'Pecs', 'pecs-milieu': 'Pecs', 'pecs-bas': 'Pecs',
  'epaules-laterales': 'Épaules', 'epaules-arriere': 'Épaules', 'epaules-avant': 'Épaules', coiffe: 'Épaules',
  triceps: 'Bras', biceps: 'Bras', 'brachial-avant-bras': 'Bras',
  dorsaux: 'Dos', 'haut-du-dos': 'Dos', lombaires: 'Dos',
  abdos: 'Abdos', obliques: 'Abdos', 'flechisseurs-hanche': 'Abdos',
  quadriceps: 'Jambes', ischios: 'Jambes', fessiers: 'Jambes', mollets: 'Jambes',
  adducteurs: 'Jambes', 'moyen-fessier': 'Jambes',
};

export const groupeDuMuscle = (id: string) => GROUPE_PAR_MUSCLE[id] ?? 'Jambes';

/** Fiche à créer pour un exercice inconnu, avec les muscles du fichier. */
export function exerciceDepuisLigne(l: LigneProgramme, id: string): Exercice {
  const muscles: Exercice['muscles'] = [];
  const ajouter = (ids: string[], niveau: Niveau) => {
    for (const m of ids) if (!muscles.some((x) => x.muscleId === m)) muscles.push({ muscleId: m, niveau });
  };
  if (l.musclePrincipal) ajouter([l.musclePrincipal], 'principal');
  ajouter(l.musclesSecondaires, 'secondaire');
  ajouter(l.musclesTertiaires, 'tertiaire');
  ajouter(l.stabilisateurs, 'stabilisateur');
  return {
    id, nom: l.exercice, groupe: l.musclePrincipal ? groupeDuMuscle(l.musclePrincipal) : 'Jambes',
    materiel: 'À préciser', typeCharge: l.typeCharge, unilateral: false, saisieParCote: false,
    pasCharge: 2.5, repsMin: l.repsMin, repsMax: l.repsMax, reposSec: l.reposSec,
    muscles, archive: false, categorie: 'muscu',
  };
}

/** Construit la version de programme à partir des lignes et des correspondances nom → fiche. */
export function construireVersion(
  lignes: LigneProgramme[], correspondance: Record<string, string>,
  id: string, programmeId: string, date: string, source: VersionProgramme['source'],
): VersionProgramme {
  const seances: VersionProgramme['seances'] = [];
  for (const l of lignes) {
    let s = seances.find((x) => normaliser(x.nom) === normaliser(l.seance));
    if (!s) { s = { nom: l.seance, ordre: seances.length + 1, exercices: [] }; seances.push(s); }
    const exerciceId = correspondance[cleLigne(l)];
    if (!exerciceId) throw new Error(`Exercice non rapproché : ${l.exercice}`);
    s.exercices.push({
      exerciceId, ordre: l.ordre, series: l.series, repsMin: l.repsMin, repsMax: l.repsMax,
      poidsCible: l.poidsCible, reposSec: l.reposSec,
      supersetAvecSuivant: l.superset || undefined, note: l.note,
    });
  }
  for (const s of seances) {
    s.exercices.sort((a, b) => a.ordre - b.ordre);
    s.exercices.forEach((e, i) => { e.ordre = i + 1; });
  }
  return { id, programmeId, date, source, seances };
}

/** Version la plus récente d'un programme. */
export function derniereVersion(versions: VersionProgramme[], programmeId: string): VersionProgramme | undefined {
  return versions
    .filter((v) => v.programmeId === programmeId)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
}

export interface Changement {
  type: 'seance-ajoutee' | 'seance-retiree' | 'exercice-ajoute' | 'exercice-retire' | 'exercice-modifie';
  seance: string;
  exercice?: string;
  details?: string[];
}

const kg = (n?: number) => (n === undefined ? '—' : `${formaterNombre(n)} kg`);

/** Différences entre la version active et la nouvelle, lisibles par un humain. */
export function comparerVersions(
  avant: VersionProgramme | undefined, apres: VersionProgramme, nomExercice: (id: string) => string,
): Changement[] {
  const changements: Changement[] = [];
  const seancesAvant = avant?.seances ?? [];
  for (const s of apres.seances) {
    const ancienne = seancesAvant.find((x) => normaliser(x.nom) === normaliser(s.nom));
    if (!ancienne) { changements.push({ type: 'seance-ajoutee', seance: s.nom }); continue; }
    for (const e of s.exercices) {
      const old = ancienne.exercices.find((x) => x.exerciceId === e.exerciceId);
      if (!old) { changements.push({ type: 'exercice-ajoute', seance: s.nom, exercice: nomExercice(e.exerciceId) }); continue; }
      const details: string[] = [];
      if (old.series !== e.series) details.push(`Séries ${old.series} → ${e.series}`);
      if (old.repsMin !== e.repsMin || old.repsMax !== e.repsMax) {
        details.push(`Reps ${old.repsMin}–${old.repsMax} → ${e.repsMin}–${e.repsMax}`);
      }
      if (old.poidsCible !== e.poidsCible) details.push(`Poids cible ${kg(old.poidsCible)} → ${kg(e.poidsCible)}`);
      if (old.reposSec !== e.reposSec) details.push(`Repos ${formaterDuree(old.reposSec)} → ${formaterDuree(e.reposSec)}`);
      if (old.ordre !== e.ordre) details.push(`Ordre ${old.ordre} → ${e.ordre}`);
      if (!!old.supersetAvecSuivant !== !!e.supersetAvecSuivant) {
        details.push(e.supersetAvecSuivant ? 'Superset ajouté' : 'Superset retiré');
      }
      if ((old.note ?? '') !== (e.note ?? '')) details.push('Note modifiée');
      if (details.length) changements.push({ type: 'exercice-modifie', seance: s.nom, exercice: nomExercice(e.exerciceId), details });
    }
    for (const old of ancienne.exercices) {
      if (!s.exercices.some((x) => x.exerciceId === old.exerciceId)) {
        changements.push({ type: 'exercice-retire', seance: s.nom, exercice: nomExercice(old.exerciceId) });
      }
    }
  }
  for (const s of seancesAvant) {
    if (!apres.seances.some((x) => normaliser(x.nom) === normaliser(s.nom))) {
      changements.push({ type: 'seance-retiree', seance: s.nom });
    }
  }
  return changements;
}

const LIBELLE_TYPE: Record<Exercice['typeCharge'], string> = { externe: 'Externe', corps: 'Poids du corps', assiste: 'Assisté' };

/** Lignes du fichier Excel d'export (en-têtes compris), même format qu'à l'import. */
export function lignesExport(
  programme: Programme, version: VersionProgramme, exercices: Map<string, Exercice>, muscles: Muscle[],
): (string | number)[][] {
  const noms = new Map(muscles.map((m) => [m.id, m.nom]));
  const liste = (ex: Exercice | undefined, niveau: Niveau) =>
    (ex?.muscles ?? []).filter((m) => m.niveau === niveau).map((m) => noms.get(m.muscleId) ?? m.muscleId).join(', ');
  const lignes: (string | number)[][] = [[...COLONNES]];
  for (const s of [...version.seances].sort((a, b) => a.ordre - b.ordre)) {
    for (const e of s.exercices) {
      const ex = exercices.get(e.exerciceId);
      lignes.push([
        programme.nom, s.nom, e.ordre, ex?.nom ?? e.exerciceId,
        liste(ex, 'principal'), liste(ex, 'secondaire'), liste(ex, 'tertiaire'), liste(ex, 'stabilisateur'),
        LIBELLE_TYPE[ex?.typeCharge ?? 'externe'], e.series, e.repsMin, e.repsMax,
        e.poidsCible ?? '', e.reposSec, e.supersetAvecSuivant ? 'Oui' : '', e.note ?? '', e.exerciceId,
      ]);
    }
  }
  return lignes;
}

/** Séries par cible et par semaine que produit le programme, si chaque séance est faite une fois. */
export function volumeProgramme(
  version: Pick<VersionProgramme, 'seances'>, exercices: Map<string, Exercice>, muscles: Muscle[],
  coefficients: Record<Niveau, number>,
): Record<string, number> {
  const index = new Map(muscles.map((m) => [m.id, m]));
  const total: Record<string, number> = {};
  for (const s of version.seances) {
    for (const e of s.exercices) {
      const ex = exercices.get(e.exerciceId);
      if (!ex || ex.categorie !== 'muscu') continue;
      for (const [c, apport] of Object.entries(apportParCible(ex, index, coefficients))) {
        total[c] = Math.round(((total[c] ?? 0) + e.series * apport) * 100) / 100;
      }
    }
  }
  return total;
}

/** Ligne de programme par défaut pour un exercice ajouté à la main. */
export function exerciceProgrammeDefaut(ex: Exercice, ordre: number): ExerciceProgramme {
  return { exerciceId: ex.id, ordre, series: 3, repsMin: ex.repsMin, repsMax: ex.repsMax, reposSec: ex.reposSec };
}

// ---------- Programme de chaque séance ----------

/** Programme d'une séance : celui enregistré à son départ, sinon celui de sa version (séances anciennes). */
export function programmeDeSeance(s: Seance, versionsParId: Map<string, VersionProgramme>): string | undefined {
  return s.programmeId ?? (s.versionProgrammeId ? versionsParId.get(s.versionProgrammeId)?.programmeId : undefined);
}

/** Séances faites avec un programme donné (celui qui était actif à ce moment-là). */
export function seancesDuProgramme(seances: Seance[], versions: VersionProgramme[], programmeId: string): Seance[] {
  const parId = new Map(versions.map((v) => [v.id, v]));
  return seances.filter((s) => programmeDeSeance(s, parId) === programmeId);
}

/** Nom du programme à afficher dans l'historique : celui gardé sur la séance, sinon le nom actuel du programme. */
export function nomProgrammeDeSeance(s: Seance, versions: VersionProgramme[], programmes: Programme[]): string | undefined {
  if (s.nomProgramme) return s.nomProgramme;
  const id = programmeDeSeance(s, new Map(versions.map((v) => [v.id, v])));
  return id ? programmes.find((p) => p.id === id)?.nom : undefined;
}

/**
 * Avant de supprimer un programme : chaque séance faite avec lui garde son identifiant et son nom,
 * pour que l'historique, les statistiques et le bilan restent justes. Renvoie les séances à mettre à jour.
 */
export function seancesAFiger(programme: Programme, seances: Seance[], versions: VersionProgramme[]): Seance[] {
  return seancesDuProgramme(seances, versions, programme.id)
    .filter((s) => s.programmeId !== programme.id || !s.nomProgramme)
    .map((s) => ({ ...s, programmeId: programme.id, nomProgramme: s.nomProgramme ?? programme.nom }));
}

/** Ligne « Mes programmes » : nombre de séances et date de la dernière version. */
export function resumeProgramme(p: Programme, versions: VersionProgramme[]): { seances: number; date?: string } {
  const v = derniereVersion(versions, p.id);
  return { seances: v?.seances.length ?? 0, date: v?.date };
}

/** Ordre de « Mes programmes » : l'actif d'abord, puis par nom ; les archivés à la fin. */
export function trierProgrammes(programmes: Programme[]): Programme[] {
  return [...programmes].sort((a, b) => Number(b.actif) - Number(a.actif) || Number(a.archive) - Number(b.archive)
    || a.nom.localeCompare(b.nom, 'fr'));
}

/** Après la suppression du programme actif : s'il en reste d'autres, on propose aussitôt d'en choisir un. */
export const choisirApresSuppression = (supprime: Programme, restants: Programme[]): boolean =>
  supprime.actif && restants.some((p) => p.id !== supprime.id);
