import type { Muscle, ReglesCoach } from '../domain/types';
import { formaterNombre } from '../domain/catalogue';
import { MUSCLES_DEPART } from '../services/catalogue';

/** Cibles dans l'ordre du cahier des charges. */
export const ORDRE_CIBLES = [...new Set(MUSCLES_DEPART.filter((m) => m.groupeCible).map((m) => m.groupeCible!))];

/** Séries par cible face aux cibles du coach, pour repérer les trous avant d'enregistrer. */
export function VolumeCibles({ volume, regles, muscles }: {
  volume: Record<string, number>; regles: ReglesCoach; muscles: Muscle[];
}) {
  const cibles = ORDRE_CIBLES;
  const nom = (c: string) => (c === 'pecs' ? 'Pecs' : muscles.find((m) => m.id === c)?.nom ?? c);
  return (
    <div className="volume-cibles">
      {cibles.map((c) => {
        const v = volume[c] ?? 0;
        const [min, max] = regles.cibles[c] ?? [0, 0];
        const etat = v < min ? 'sous' : v > max ? 'sur' : 'ok';
        return (
          <div key={c} className={`ligne-volume ${etat}`}>
            <span>{nom(c)}</span>
            <span><b>{formaterNombre(v)}</b> / {min}–{max}</span>
          </div>
        );
      })}
    </div>
  );
}
