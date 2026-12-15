import { useEffect, useState } from 'react';
import { msAvantMinuteSuivante, minutesEcoulees } from '../domain/seance';

/**
 * Minutes écoulées depuis `debut` (heure de début enregistrée), rafraîchies à chaque changement
 * de minute et au retour dans l'app (après un verrouillage, les minuteurs sont suspendus).
 */
export function useMinutesEcoulees(debut: string | undefined): number {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    if (!debut) return;
    let t: ReturnType<typeof setTimeout>;
    const programmer = () => {
      const now = new Date();
      setMaintenant(now);
      t = setTimeout(programmer, msAvantMinuteSuivante(debut, now) + 50);
    };
    programmer();
    const reveil = () => { if (document.visibilityState === 'visible') { clearTimeout(t); programmer(); } };
    document.addEventListener('visibilitychange', reveil);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', reveil); };
  }, [debut]);
  return debut ? minutesEcoulees(debut, maintenant) : 0;
}
