import { useRef, useState, type ReactNode } from 'react';

export interface ActionGlisse { libelle: string; ton: 'vert' | 'bleu' | 'orange'; action: () => void }

const SEUIL = 80;
const MAX = 120;

/**
 * Ligne qu'on glisse à droite ou à gauche pour déclencher une action (chaque geste a aussi un bouton visible ailleurs).
 * Le glissement horizontal ne remonte pas aux parents : il ne change pas d'exercice en séance.
 */
export function Glissable({ children, droite, gauche, onDebut }: {
  children: ReactNode; droite?: ActionGlisse; gauche?: ActionGlisse;
  /** Appelé dès qu'un glissement horizontal commence (pour annuler un appui long, par exemple). */
  onDebut?: () => void;
}) {
  const depart = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const vientDeGlisser = useRef(false);
  const [dx, setDx] = useState(0);
  const [retour, setRetour] = useState(false);

  function debut(e: React.TouchEvent) {
    depart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, horizontal: null };
    setRetour(false);
  }
  function mouvement(e: React.TouchEvent) {
    const d = depart.current;
    if (!d) return;
    const x = e.touches[0].clientX - d.x;
    const y = e.touches[0].clientY - d.y;
    if (d.horizontal === null && (Math.abs(x) > 8 || Math.abs(y) > 8)) {
      d.horizontal = Math.abs(x) > Math.abs(y);
      if (d.horizontal) onDebut?.();
    }
    if (!d.horizontal) return;
    e.stopPropagation();
    const permis = (x > 0 && droite) || (x < 0 && gauche) ? x : x / 4;
    setDx(Math.max(-MAX, Math.min(MAX, permis)));
  }
  function fin(e: React.TouchEvent) {
    const d = depart.current;
    depart.current = null;
    if (!d?.horizontal) return;
    e.stopPropagation();
    vientDeGlisser.current = true;
    setTimeout(() => { vientDeGlisser.current = false; }, 350);
    if (dx >= SEUIL && droite) droite.action();
    else if (dx <= -SEUIL && gauche) gauche.action();
    setRetour(true);
    setDx(0);
  }

  const visible = dx > 0 ? droite : dx < 0 ? gauche : undefined;
  const pret = Math.abs(dx) >= SEUIL;
  return (
    <div className="glissable" onTouchStart={debut} onTouchMove={mouvement} onTouchEnd={fin} onTouchCancel={fin}
      onClickCapture={(e) => { if (vientDeGlisser.current) { e.stopPropagation(); e.preventDefault(); } }}>
      {visible && (
        <div className={`fond-glisse ${visible.ton} ${dx > 0 ? 'a-gauche' : 'a-droite'} ${pret ? 'pret' : ''}`} aria-hidden="true">
          <span>{visible.libelle}</span>
        </div>
      )}
      <div className="contenu-glisse" style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: retour ? 'transform .2s ease' : undefined }}>
        {children}
      </div>
    </div>
  );
}
