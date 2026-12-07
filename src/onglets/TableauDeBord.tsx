import { useEffect, useState } from 'react';
import type { Seance } from '../domain/types';
import { CarteSauvegarde } from '../ui/CarteSauvegarde';

export function TableauDeBord({ onDemarrer, enCours, annonce, onFermerAnnonce }: {
  onDemarrer: () => void; enCours?: Seance; annonce?: string; onFermerAnnonce: () => void;
}) {
  const [protege, setProtege] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtege).catch(() => setProtege(null));
  }, []);

  return (
    <>
      <h1 className="titre-page">Tableau de bord</h1>
      {annonce && (
        <div className="message ok annonce"><span>{annonce}</span><button className="lien" onClick={onFermerAnnonce}>OK</button></div>
      )}
      <button className="bouton-valider" style={{ margin: '0 0 14px' }} onClick={onDemarrer}>
        {enCours ? `Reprendre · ${enCours.nomSeance ?? 'séance'}` : 'Démarrer une séance'}
      </button>
      <CarteSauvegarde />
      <section className="carte">
        <h2>Volume, fréquence, progrès</h2>
        <p className="secondaire">Les blocs du tableau de bord arriveront avec les premières séances.</p>
      </section>
      <p className="pied">
        Données stockées sur cet appareil uniquement
        {protege !== null && <> · stockage {protege ? 'protégé' : 'non protégé'}</>}
        <br />
        Version du {__DATE_VERSION__}
      </p>
    </>
  );
}
