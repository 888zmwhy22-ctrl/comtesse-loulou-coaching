// Petits contrôles réutilisables : en-tête, sélecteur segmenté, compteur, interrupteur.
import type { ReactNode } from 'react';

export function EnTete({ titre, onRetour, retourLibelle, action }: {
  titre: string; onRetour?: () => void; retourLibelle?: string; action?: ReactNode;
}) {
  return (
    <div className="entete">
      {onRetour ? (
        <button className="retour" onClick={onRetour} aria-label={retourLibelle ?? 'Retour'}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          {retourLibelle}
        </button>
      ) : <span />}
      {action ?? <span />}
      <h1 className="titre-page">{titre}</h1>
    </div>
  );
}

export function BoutonRond({ onClick, libelle, children }: { onClick: () => void; libelle: string; children: ReactNode }) {
  return <button className="bouton-rond" onClick={onClick} aria-label={libelle}>{children}</button>;
}

export const IconePlus = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
export const IconeChevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A93A6" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);
export const IconeCroix = ({ taille = 18 }: { taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

export function Segments<T extends string>({ options, valeur, onChange, colonnes }: {
  options: { valeur: T; libelle: string }[]; valeur: T; onChange: (v: T) => void; colonnes?: number;
}) {
  return (
    <div className="segments" role="radiogroup"
      style={{ gridTemplateColumns: `repeat(${colonnes ?? options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={o.valeur} role="radio" aria-checked={o.valeur === valeur}
          className={o.valeur === valeur ? 'actif' : ''} onClick={() => onChange(o.valeur)}>
          {o.libelle}
        </button>
      ))}
    </div>
  );
}

export function Compteur({ valeur, pas, min, max, format, onChange, libelle }: {
  valeur: number; pas: number; min: number; max?: number; format?: (n: number) => string;
  onChange: (n: number) => void; libelle: string;
}) {
  const borner = (n: number) => Math.min(max ?? Infinity, Math.max(min, n));
  return (
    <div className="compteur">
      <button onClick={() => onChange(borner(valeur - pas))} aria-label={`${libelle} : moins`} disabled={valeur <= min}>−</button>
      <span aria-live="polite">{format ? format(valeur) : valeur}</span>
      <button onClick={() => onChange(borner(valeur + pas))} aria-label={`${libelle} : plus`} disabled={max !== undefined && valeur >= max}>+</button>
    </div>
  );
}

export function Interrupteur({ actif, onChange, libelle, detail }: {
  actif: boolean; onChange: (v: boolean) => void; libelle: string; detail?: string;
}) {
  return (
    <button className="ligne-interrupteur" role="switch" aria-checked={actif} onClick={() => onChange(!actif)}>
      <span>
        <span className="libelle">{libelle}</span>
        {detail && <span className="detail">{detail}</span>}
      </span>
      <span className={`interrupteur ${actif ? 'actif' : ''}`} aria-hidden="true"><span /></span>
    </button>
  );
}
