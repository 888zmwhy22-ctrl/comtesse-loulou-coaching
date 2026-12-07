import { useEffect, useState } from 'react';
import { formaterNombre, lireNombre } from '../domain/catalogue';
import { pasPoids } from '../domain/poids';

const identite = (n: number) => n;

/**
 * Gros chiffre modifiable au clavier, avec boutons − / + (cibles de 56 px). Les boutons
 * s'arrêtent à 0 en le traversant (−2,5 → 0 → +2,5). `affiche` et `depuisSaisie` permettent
 * d'afficher une autre valeur que celle enregistrée (assistance : on voit 20, on enregistre −20).
 */
export function ChampGros({ libelle, valeur, pas, min, unite, onChange, entier, affiche = identite, depuisSaisie = identite }: {
  libelle: string; valeur: number; pas: number; min?: number; unite?: string;
  onChange: (n: number) => void; entier?: boolean;
  affiche?: (n: number) => number; depuisSaisie?: (n: number) => number;
}) {
  const [texte, setTexte] = useState(formaterNombre(affiche(valeur)));
  useEffect(() => { setTexte(formaterNombre(affiche(valeur))); }, [valeur, affiche]);
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  const borne = (n: number) => (min !== undefined ? Math.max(min, n) : n);
  return (
    <div className="champ-gros">
      <span className="libelle">{libelle}</span>
      <div className="commandes">
        <button aria-label={`${libelle} moins`} onClick={() => onChange(pasPoids(valeur, pas, -1, min))}>−</button>
        <span className="valeur">
          <input inputMode={entier ? 'numeric' : 'decimal'} value={texte} aria-label={libelle}
            onChange={(e) => setTexte(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
            onBlur={() => {
              const n = lireNombre(texte);
              if (Number.isNaN(n)) setTexte(formaterNombre(affiche(valeur)));
              else onChange(borne(depuisSaisie(entier ? Math.round(n) : arrondi(n))));
            }} />
          {unite && <small>{unite}</small>}
        </span>
        <button aria-label={`${libelle} plus`} onClick={() => onChange(pasPoids(valeur, pas, 1))}>+</button>
      </div>
    </div>
  );
}
