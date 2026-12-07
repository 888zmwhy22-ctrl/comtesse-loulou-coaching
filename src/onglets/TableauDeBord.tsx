import { useEffect, useState } from 'react';
import { CarteSauvegarde } from '../ui/CarteSauvegarde';

export function TableauDeBord() {
  const [protege, setProtege] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtege).catch(() => setProtege(null));
  }, []);

  return (
    <>
      <h1 className="titre-page">Tableau de bord</h1>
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
