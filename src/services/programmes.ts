// Programmes : import, versions, programme actif, export.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { ajouterAlias, genererId, normaliser, validerExercice } from '../domain/catalogue';
import {
  cleLigne, comparerVersions, construireVersion, derniereVersion, exerciceDepuisLigne, lignesExport, seancesAFiger,
  type LigneProgramme,
} from '../domain/programmes';
import type { Exercice, Programme, Seance, VersionProgramme } from '../domain/types';
import { ecrireClasseur } from './excel';
import { dateFichier, nomPropre, partagerFichier } from './partage';
import { prendreInstantane } from './sauvegarde';

export const nouvelId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

/** `manuel` : association choisie par l'utilisateur ; le nom importé devient un alias de la fiche. */
export type Decision = { type: 'existant'; exerciceId: string; manuel?: boolean } | { type: 'creer' };

export async function versionActive(base: BaseLoulou = dbParDefaut) {
  const p = (await base.programmes.toArray()).find((x) => x.actif && !x.archive);
  if (!p) return undefined;
  const v = derniereVersion(await base.versionsProgramme.where('programmeId').equals(p.id).toArray(), p.id);
  return v ? { programme: p, version: v } : undefined;
}

/** Dernière version du programme d'une séance, et cette séance dedans ; undefined si l'un des deux n'existe plus. */
export async function seanceDuProgramme(
  s: Pick<Seance, 'programmeId' | 'versionProgrammeId' | 'nomSeance'>, base: BaseLoulou = dbParDefaut,
) {
  const programmeId = s.programmeId
    ?? (s.versionProgrammeId ? (await base.versionsProgramme.get(s.versionProgrammeId))?.programmeId : undefined);
  if (!programmeId || !s.nomSeance) return undefined;
  const version = derniereVersion(await base.versionsProgramme.where('programmeId').equals(programmeId).toArray(), programmeId);
  const seance = version?.seances.find((x) => normaliser(x.nom) === normaliser(s.nomSeance!));
  return version && seance ? { programmeId, version, seance } : undefined;
}

async function rendreActif(id: string, base: BaseLoulou) {
  await base.programmes.toCollection().modify((p) => { p.actif = p.id === id; if (p.id === id) p.archive = false; });
}

/**
 * Importe un programme lu dans un fichier Excel : crée les fiches inconnues que l'utilisateur
 * a choisi de créer, enregistre les alias des associations manuelles, crée ou retrouve le
 * programme (par son nom), et ajoute une version datée. La mention « créé dans l'app »
 * n'est retirée que pour les exercices cités par leur ID dans le fichier.
 */
export async function importerProgramme(
  lignes: LigneProgramme[], decisions: Record<string, Decision>, actif: boolean,
  base: BaseLoulou = dbParDefaut,
): Promise<string> {
  return base.transaction('rw', [base.exercices, base.muscles, base.programmes, base.versionsProgramme], async () => {
    const catalogue = await base.exercices.toArray();
    const muscles = await base.muscles.toArray();
    const correspondance: Record<string, string> = {};
    for (const l of lignes) {
      const cle = cleLigne(l);
      if (correspondance[cle]) continue;
      const d = decisions[cle];
      if (!d) throw new Error(`Aucune décision pour « ${l.exercice} ».`);
      if (d.type === 'existant') {
        correspondance[cle] = d.exerciceId;
        const fiche = catalogue.find((e) => e.id === d.exerciceId);
        if (d.manuel && fiche) {
          const avecAlias = ajouterAlias(fiche, l.exercice);
          if (avecAlias !== fiche) { await base.exercices.put(avecAlias); catalogue[catalogue.indexOf(fiche)] = avecAlias; }
        }
        continue;
      }
      const fiche = exerciceDepuisLigne(l, genererId(l.exercice, catalogue.map((e) => e.id)));
      const erreurs = validerExercice(fiche, catalogue, muscles);
      if (erreurs.length) throw new Error(`« ${l.exercice} » : ${erreurs.join(' ')}`);
      await base.exercices.add(fiche);
      catalogue.push(fiche);
      correspondance[cle] = fiche.id;
    }

    const nom = lignes[0].programme;
    const existant = (await base.programmes.toArray()).find((p) => normaliser(p.nom) === normaliser(nom));
    const programme: Programme = existant ?? { id: nouvelId(), nom, actif: false, archive: false };
    if (!existant) await base.programmes.add(programme);
    const version = construireVersion(lignes, correspondance, nouvelId(), programme.id, new Date().toISOString(), 'import');
    await base.versionsProgramme.add(version);
    // Le coach connaît un exercice créé dans l'app seulement s'il le cite par son ID.
    const citesParId = new Set(lignes.map((l) => l.idExercice).filter((x): x is string => !!x));
    await base.exercices.where('id').anyOf([...citesParId]).modify((e) => { delete e.creeDansApp; });
    const aucunActif = !(await base.programmes.toArray()).some((p) => p.actif && !p.archive);
    if (actif || aucunActif) await rendreActif(programme.id, base);
    return programme.id;
  });
}

/** Enregistre une nouvelle version si elle diffère de la dernière. Renvoie false sinon. */
export async function enregistrerVersion(
  programmeId: string, seances: VersionProgramme['seances'], source: VersionProgramme['source'],
  base: BaseLoulou = dbParDefaut,
): Promise<boolean> {
  const precedente = derniereVersion(await base.versionsProgramme.where('programmeId').equals(programmeId).toArray(), programmeId);
  const nouvelle: VersionProgramme = {
    id: nouvelId(), programmeId, date: new Date().toISOString(), source,
    seances: seances.map((s, i) => ({ ...s, ordre: i + 1, exercices: s.exercices.map((e, j) => ({ ...e, ordre: j + 1 })) })),
  };
  const changeOrdreSeances = precedente && precedente.seances.map((s) => s.nom).join('|') !== nouvelle.seances.map((s) => s.nom).join('|');
  if (precedente && !changeOrdreSeances && comparerVersions(precedente, nouvelle, (x) => x).length === 0) return false;
  await base.versionsProgramme.add(nouvelle);
  return true;
}

export async function creerProgramme(nom: string, base: BaseLoulou = dbParDefaut): Promise<string> {
  const id = nouvelId();
  const aucunActif = !(await base.programmes.toArray()).some((p) => p.actif && !p.archive);
  await base.programmes.add({ id, nom: nom.trim() || 'Nouveau programme', actif: aucunActif, archive: false });
  return id;
}

export async function definirActif(id: string, base: BaseLoulou = dbParDefaut) {
  await base.transaction('rw', base.programmes, () => rendreActif(id, base));
}

export async function archiver(id: string, archive: boolean, base: BaseLoulou = dbParDefaut) {
  await base.programmes.update(id, archive ? { archive: true, actif: false } : { archive: false });
}

export async function renommer(id: string, nom: string, base: BaseLoulou = dbParDefaut) {
  if (nom.trim()) await base.programmes.update(id, { nom: nom.trim() });
}

export async function dupliquer(id: string, base: BaseLoulou = dbParDefaut): Promise<string> {
  return base.transaction('rw', [base.programmes, base.versionsProgramme], async () => {
    const p = await base.programmes.get(id);
    if (!p) throw new Error('Programme introuvable.');
    const copie: Programme = { id: nouvelId(), nom: `${p.nom} (copie)`, actif: false, archive: false };
    await base.programmes.add(copie);
    const v = derniereVersion(await base.versionsProgramme.where('programmeId').equals(id).toArray(), id);
    if (v) await base.versionsProgramme.add({ ...structuredClone(v), id: nouvelId(), programmeId: copie.id, date: new Date().toISOString(), source: 'edition' });
    return copie.id;
  });
}

/**
 * Supprime un programme et ses versions, après une copie de sécurité automatique. Les séances faites avec lui
 * gardent son identifiant et son nom : l'historique, les statistiques et le bilan ne changent pas.
 * S'il était actif, aucun programme ne l'est plus.
 */
export async function supprimerProgramme(id: string, base: BaseLoulou = dbParDefaut) {
  const p = await base.programmes.get(id);
  if (!p) return;
  await prendreInstantane(`Avant suppression du programme « ${p.nom} »`, base);
  await base.transaction('rw', [base.programmes, base.versionsProgramme, base.seances], async () => {
    const versions = await base.versionsProgramme.toArray();
    await base.seances.bulkPut(seancesAFiger(p, await base.seances.toArray(), versions));
    await base.versionsProgramme.where('programmeId').equals(id).delete();
    await base.programmes.delete(id);
  });
}

export async function exporterProgramme(id: string, base: BaseLoulou = dbParDefaut) {
  const p = await base.programmes.get(id);
  const v = derniereVersion(await base.versionsProgramme.where('programmeId').equals(id).toArray(), id);
  if (!p || !v) throw new Error('Programme vide.');
  const exercices = new Map((await base.exercices.toArray()).map((e): [string, Exercice] => [e.id, e]));
  const lignes = lignesExport(p, v, exercices, await base.muscles.toArray());
  const fichier = await ecrireClasseur([{ nom: 'Programme', lignes }], `${nomPropre(p.nom)}-${dateFichier()}.xlsx`);
  return partagerFichier(fichier);
}
