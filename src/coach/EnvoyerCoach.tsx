import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { CLE_DERNIER_ENVOI, envoyerAuCoach } from '../services/coach';
import { Feuille } from '../ui/Feuille';

const dateLongue = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Feuille « Envoyer au coach » : période, puis partage du classeur via le menu iOS. */
export function EnvoyerCoach({ onFermer }: { onFermer: (annonce?: string) => void }) {
  const dernier = useLiveQuery(async () => ((await db.meta.get(CLE_DERNIER_ENVOI))?.valeur as string | undefined) ?? null, []);
  const [periode, setPeriode] = useState<'depuis' | 'tout' | null>(null);
  const [enCours, setEnCours] = useState(false);
  if (dernier === undefined) return null;
  const choix = periode ?? (dernier ? 'depuis' : 'tout');

  async function envoyer() {
    setEnCours(true);
    try {
      const issue = await envoyerAuCoach(choix === 'depuis' && dernier ? new Date(dernier) : undefined);
      onFermer(issue === 'annule' ? undefined : issue === 'partage' ? 'Bilan envoyé.' : 'Bilan téléchargé : joins-le dans le projet Coach LDB.');
    } catch {
      setEnCours(false);
      onFermer('L\'export a échoué. Réessaie.');
    }
  }

  return (
    <Feuille onFermer={() => onFermer()}>
      <h2>Envoyer au coach</h2>
      <p className="secondaire">Un fichier Excel : une ligne par série, plus le volume par semaine, la natation, la course, les mesures et les gênes. Ouvre-le ensuite dans le projet Claude « Coach LDB ».</p>
      {dernier && (
        <>
          <button className={`choix-seance ${choix === 'depuis' ? 'suggeree' : ''}`} onClick={() => setPeriode('depuis')}>
            <span className="corps"><span className="nom">Depuis le dernier envoi</span><span className="info">le {dateLongue(dernier)}</span></span>
          </button>
          <button className={`choix-seance ${choix === 'tout' ? 'suggeree' : ''}`} onClick={() => setPeriode('tout')}>
            <span className="corps"><span className="nom">Tout l'historique</span></span>
          </button>
        </>
      )}
      <div className="boutons" style={{ marginTop: 14 }}>
        <button className="bouton neutre" onClick={() => onFermer()}>Annuler</button>
        <button className="bouton principal" disabled={enCours} onClick={envoyer}>{enCours ? 'Préparation…' : 'Partager'}</button>
      </div>
    </Feuille>
  );
}
