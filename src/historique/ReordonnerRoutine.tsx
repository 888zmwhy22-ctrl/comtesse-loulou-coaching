import { useRef, useState } from 'react';
import { deplacer, texteMesure } from '../domain/routines';
import type { Exercice } from '../domain/types';
import { enregistrerOrdreRoutine } from '../services/routines';
import { EnTete } from '../ui/controles';

/**
 * Ordre d'une routine : glisser la poignée (≡) pour déplacer un exercice, ou utiliser ↑ ↓.
 * L'ordre est enregistré à chaque déplacement.
 */
export function ReordonnerRoutine({ titre, exercices, onFermer }: { titre: string; exercices: Exercice[]; onFermer: () => void }) {
  const [liste, setListe] = useState(() => exercices.map((e) => e.id));
  const [glisse, setGlisse] = useState<{ id: string; dy: number } | null>(null);
  const depart = useRef(0);
  const lignes = useRef(new Map<string, HTMLDivElement>());
  const parId = new Map(exercices.map((e) => [e.id, e]));

  const changer = (nouvelle: string[]) => {
    setListe(nouvelle);
    enregistrerOrdreRoutine(nouvelle).catch(() => {});
  };

  function debut(e: React.PointerEvent, id: string) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    depart.current = e.clientY;
    setGlisse({ id, dy: 0 });
  }

  function mouvement(e: React.PointerEvent) {
    if (!glisse) return;
    let dy = e.clientY - depart.current;
    let l = liste;
    let i = l.indexOf(glisse.id);
    // Échange avec le voisin dès qu'on a passé la moitié de sa hauteur.
    for (;;) {
      const suivant = l[i + 1] && lignes.current.get(l[i + 1])?.offsetHeight;
      const precedent = l[i - 1] && lignes.current.get(l[i - 1])?.offsetHeight;
      if (suivant && dy > suivant / 2) { l = deplacer(l, i, i + 1); i++; dy -= suivant; depart.current += suivant; continue; }
      if (precedent && dy < -precedent / 2) { l = deplacer(l, i, i - 1); i--; dy += precedent; depart.current -= precedent; continue; }
      break;
    }
    if (l !== liste) setListe(l);
    setGlisse({ id: glisse.id, dy });
  }

  function fin() {
    if (!glisse) return;
    setGlisse(null);
    changer(liste);
  }

  return (
    <>
      <EnTete titre={titre} onRetour={onFermer} retourLibelle="Routine"
        action={<button className="bouton principal petit" onClick={onFermer}>OK</button>} />
      <p className="secondaire" style={{ margin: '-8px 4px 14px' }}>Glisse la poignée ≡ pour déplacer un exercice, ou utilise les flèches.</p>
      <div className="liste">
        {liste.map((id, i) => {
          const ex = parId.get(id);
          if (!ex) return null;
          const enCours = glisse?.id === id;
          return (
            <div key={id} ref={(el) => { if (el) lignes.current.set(id, el); else lignes.current.delete(id); }}
              className={`ligne-routine ligne-ordre ${enCours ? 'glissee' : ''}`}
              style={enCours ? { transform: `translateY(${glisse!.dy}px)` } : undefined}>
              <span className="rang-routine">{i + 1}</span>
              <span className="corps">
                <span className="titre">{ex.nom}</span>
                <span className="sous">{texteMesure(ex)}</span>
              </span>
              <button className="fleche-ordre" aria-label={`Monter ${ex.nom}`} disabled={i === 0}
                onClick={() => changer(deplacer(liste, i, i - 1))}>↑</button>
              <button className="fleche-ordre" aria-label={`Descendre ${ex.nom}`} disabled={i === liste.length - 1}
                onClick={() => changer(deplacer(liste, i, i + 1))}>↓</button>
              <span className="poignee" role="button" aria-label={`Déplacer ${ex.nom}`}
                onPointerDown={(e) => debut(e, id)} onPointerMove={mouvement} onPointerUp={fin} onPointerCancel={fin}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" /></svg>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
