import { useCallback, useEffect, useState } from 'react';

/**
 * Pile d'écrans dans un onglet, reliée à l'historique du navigateur :
 * le glissement « retour » d'iOS et le bouton retour ramènent à l'écran précédent.
 */
export function usePile<T>() {
  const [pile, setPile] = useState<T[]>([]);

  useEffect(() => {
    history.replaceState({ pile: [] }, '');
    const surRetour = (e: PopStateEvent) => setPile(((e.state?.pile as T[]) ?? []));
    addEventListener('popstate', surRetour);
    return () => removeEventListener('popstate', surRetour);
  }, []);

  const ouvrir = useCallback((ecran: T) => {
    setPile((p) => {
      const suivante = [...p, ecran];
      history.pushState({ pile: suivante }, '');
      return suivante;
    });
    scrollTo(0, 0);
  }, []);

  const retour = useCallback(() => history.back(), []);

  return { ecran: pile[pile.length - 1] as T | undefined, ouvrir, retour };
}
