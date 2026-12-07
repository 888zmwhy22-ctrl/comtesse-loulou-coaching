import { NOMS_ROUTINE, type CategorieRoutine } from '../domain/routines';
import type { Exercice } from '../domain/types';
import { ajouterARoutine } from '../services/routines';
import { ChoixExercice } from '../ui/ChoixExercice';

/** « + Ajouter un exercice » d'une routine : exercices de la catégorie hors routine (retirés compris), ou créer. */
export function ChoixAjoutRoutine({ categorie, ajoutables, onFermer, onCreer, onAjoute }: {
  categorie: CategorieRoutine; ajoutables: Exercice[];
  onFermer: () => void; onCreer: () => void; onAjoute: (texte: string) => void;
}) {
  return (
    <ChoixExercice titre="Ajouter un exercice" exercices={ajoutables}
      texteVide={`Tous les exercices de ${NOMS_ROUTINE[categorie].toLowerCase()} sont déjà dans la routine. Crée-en un nouveau.`}
      onFermer={onFermer}
      onCreer={() => { onFermer(); onCreer(); }}
      onChoisir={(id) => {
        onFermer();
        ajouterARoutine(id, categorie).then(() => onAjoute('Exercice ajouté à la fin de la routine.')).catch(() => {});
      }} />
  );
}

/** Un exercice créé depuis « + Ajouter un exercice » prend explicitement la dernière place, avec son numéro. */
export function placerExerciceCree(id: string, categorie: CategorieRoutine, onAjoute: (texte: string) => void) {
  ajouterARoutine(id, categorie)
    .then(() => onAjoute('Exercice créé et ajouté à la fin de la routine.'))
    .catch(() => {}); // catégorie changée dans la fiche : l'exercice n'appartient pas à cette routine
}
