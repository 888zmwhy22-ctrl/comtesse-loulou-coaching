import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formaterDuree } from '../domain/catalogue';
import { sonFinRepos } from '../services/appareil';
import { CLE_REPOS } from '../services/seance';

/** Minuteur de repos : compte à rebours, son et flash bleu à la fin. Survit à une fermeture de l'app. */
export function BarreRepos({ onFin }: { onFin: () => void }) {
  const repos = useLiveQuery(() => db.meta.get(CLE_REPOS), []);
  const fin = (repos?.valeur as { fin: number; duree: number } | undefined);
  const [maintenant, setMaintenant] = useState(Date.now());
  const signale = useRef<number | null>(null);

  useEffect(() => {
    if (!fin) return;
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    return () => clearInterval(t);
  }, [fin]);

  useEffect(() => {
    if (!fin || maintenant < fin.fin || signale.current === fin.fin) return;
    signale.current = fin.fin;
    if (maintenant - fin.fin < 10_000) { sonFinRepos(); onFin(); }
    void db.meta.delete(CLE_REPOS);
  }, [fin, maintenant, onFin]);

  if (!fin) return null;
  const reste = Math.max(0, Math.ceil((fin.fin - maintenant) / 1000));
  const part = Math.min(1, reste / Math.max(1, fin.duree));
  return (
    <div className="barre-repos" role="timer" aria-live="off">
      <div className="jauge" style={{ transform: `scaleX(${part})` }} />
      <span>Repos <b>{formaterDuree(reste)}</b></span>
      <span>
        <button onClick={() => db.meta.put({ cle: CLE_REPOS, valeur: { ...fin, fin: fin.fin + 15_000, duree: fin.duree + 15 } })}>+15 s</button>
        <button onClick={() => db.meta.delete(CLE_REPOS)}>passer</button>
      </span>
    </div>
  );
}
