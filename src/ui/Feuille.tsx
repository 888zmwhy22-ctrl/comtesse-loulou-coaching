import type { ReactNode } from 'react';

/** Feuille de confirmation qui monte du bas de l'écran. */
export function Feuille({ children, onFermer }: { children: ReactNode; onFermer: () => void }) {
  return (
    <div className="voile" onClick={onFermer}>
      <div className="feuille" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
