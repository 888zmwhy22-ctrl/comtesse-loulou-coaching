import { useState } from 'react';
import { db } from '../db/db';
import { choisirApresSuppression } from '../domain/programmes';
import type { Programme } from '../domain/types';
import { supprimerProgramme } from '../services/programmes';
import { Feuille } from '../ui/Feuille';

/** Confirmation avant de supprimer un programme (copie de sécurité automatique, historique conservé). */
export function ConfirmerSuppression({ programme, onFermer, onSupprime }: {
  programme: Programme; onFermer: () => void;
  /** `choisirAutre` : c'était le programme actif et il en reste d'autres. */
  onSupprime: (texte: string, choisirAutre: boolean) => void;
}) {
  const [enCours, setEnCours] = useState(false);
  return (
    <Feuille onFermer={onFermer}>
      <h2>Supprimer « {programme.nom} » ?</h2>
      <p className="secondaire">
        Le programme et toutes ses versions sont supprimés. Les séances déjà faites restent dans l'historique,
        avec le nom du programme, et comptent toujours dans les statistiques et le bilan.
        {programme.actif && ' C’est le programme actif : tu choisiras ensuite le nouveau programme actif.'}
      </p>
      <p className="secondaire petit">Une copie de sécurité est prise avant : tu peux annuler juste après.</p>
      <div className="boutons" style={{ marginTop: 14 }}>
        <button className="bouton neutre" onClick={onFermer}>Annuler</button>
        <button className="bouton danger" disabled={enCours} onClick={async () => {
          setEnCours(true);
          await supprimerProgramme(programme.id);
          const choisir = choisirApresSuppression(programme, await db.programmes.toArray());
          onSupprime(choisir ? `« ${programme.nom} » supprimé. Choisis le nouveau programme actif.` : `« ${programme.nom} » supprimé.`, choisir);
        }}>Supprimer</button>
      </div>
    </Feuille>
  );
}
