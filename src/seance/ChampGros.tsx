import { useEffect, useState } from 'react';
import { formaterNombre, lireNombre } from '../domain/catalogue';

/** Gros chiffre modifiable au clavier, avec boutons − / + (cibles de 56 px). */
export function ChampGros({ libelle, valeur, pas, min, unite, onChange, entier }: {
  libelle: string; valeur: number; pas: number; min?: number; unite?: string;
  onChange: (n: number) => void; entier?: boolean;
}) {
  const [texte, setTexte] = useState(formaterNombre(valeur));
  useEffect(() => { setTexte(formaterNombre(valeur)); }, [valeur]);
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  const borne = (n: number) => (min !== undefined ? Math.max(min, n) : n);
  return (
    <div className="champ-gros">
      <span className="libelle">{libelle}</span>
      <div className="commandes">
        <button aria-label={`${libelle} moins`} onClick={() => onChange(borne(arrondi(valeur - pas)))}>−</button>
        <span className="valeur">
          <input inputMode={entier ? 'numeric' : 'decimal'} value={texte} aria-label={libelle}
            onChange={(e) => setTexte(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              const n = lireNombre(texte);
              if (Number.isNaN(n)) setTexte(formaterNombre(valeur));
              else onChange(borne(entier ? Math.round(n) : arrondi(n)));
            }} />
          {unite && <small>{unite}</small>}
        </span>
        <button aria-label={`${libelle} plus`} onClick={() => onChange(arrondi(valeur + pas))}>+</button>
      </div>
    </div>
  );
}
