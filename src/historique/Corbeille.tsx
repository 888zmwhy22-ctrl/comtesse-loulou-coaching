import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { enCorbeille, joursRestants, resumeSeance, titreSeance } from '../domain/historique';
import { sortirDeLaCorbeille, supprimerDefinitivement } from '../services/historique';
import { Feuille } from '../ui/Feuille';
import { EnTete } from '../ui/controles';
import { dateLongue } from './format';

/** « Supprimées récemment » : 30 jours pour récupérer une séance. */
export function Corbeille({ onRetour }: { onRetour: () => void }) {
  const seances = useLiveQuery(() => db.seances.toArray(), []);
  const [vider, setVider] = useState(false);
  const [annonce, setAnnonce] = useState<string | null>(null);
  if (!seances) return null;
  const maintenant = new Date();
  const liste = enCorbeille(seances, maintenant);

  return (
    <>
      <EnTete titre="Supprimées récemment" onRetour={onRetour} retourLibelle="Historique" />
      {annonce && <div className="message ok annonce"><span>{annonce}</span><button className="lien" onClick={() => setAnnonce(null)}>OK</button></div>}
      <p className="secondaire petit" style={{ margin: '-4px 4px 12px' }}>Les séances supprimées sont effacées pour de bon au bout de 30 jours.</p>

      {liste.length === 0 ? (
        <section className="carte vide"><p className="secondaire">Rien ici.</p></section>
      ) : (
        <>
          {liste.map((s) => (
            <section key={s.id} className="carte">
              <p style={{ margin: 0, fontWeight: 700 }}>{titreSeance(s)}</p>
              <p className="secondaire petit majuscule" style={{ margin: '2px 0 0' }}>{dateLongue(s.debut)}</p>
              <p className="secondaire petit" style={{ margin: '2px 0 10px' }}>
                {resumeSeance(s)} · encore {joursRestants(s, maintenant)} j
              </p>
              <button className="bouton secondaire petit" onClick={async () => { await sortirDeLaCorbeille(s.id); setAnnonce('Séance récupérée.'); }}>
                Récupérer
              </button>
            </section>
          ))}
          <button className="bouton neutre" style={{ width: '100%', color: 'var(--orange-texte)' }} onClick={() => setVider(true)}>
            Tout effacer maintenant
          </button>
        </>
      )}

      {vider && (
        <Feuille onFermer={() => setVider(false)}>
          <h2>Effacer {liste.length} séance{liste.length > 1 ? 's' : ''} ?</h2>
          <p className="secondaire">Elles disparaissent de l'app. Une copie automatique est prise juste avant, au cas où.</p>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton neutre" onClick={() => setVider(false)}>Annuler</button>
            <button className="bouton danger" onClick={async () => {
              await supprimerDefinitivement(liste.map((s) => s.id), 'Avant vidage de la corbeille');
              setVider(false); setAnnonce('Corbeille vidée.');
            }}>Effacer</button>
          </div>
        </Feuille>
      )}
    </>
  );
}
