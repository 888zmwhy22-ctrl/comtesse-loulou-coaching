// Chrono enregistré dans la base locale : il survit à une fermeture de l'app.
import { db as dbParDefaut, type BaseLoulou } from '../db/db';
import { CHRONO_ZERO, demarrerRepos, type Chrono } from '../domain/chrono';

export const CLE_CHRONO = 'chrono';

export async function lireChrono(base: BaseLoulou = dbParDefaut): Promise<Chrono> {
  return ((await base.meta.get(CLE_CHRONO))?.valeur as Chrono | undefined) ?? CHRONO_ZERO;
}

export async function ecrireChrono(c: Chrono, base: BaseLoulou = dbParDefaut) {
  await base.meta.put({ cle: CLE_CHRONO, valeur: c });
}

/** Applique une transformation à l'état enregistré, avec l'heure du moment. */
export async function changerChrono(f: (c: Chrono, maintenant: number) => Chrono, base: BaseLoulou = dbParDefaut) {
  await ecrireChrono(f(await lireChrono(base), Date.now()), base);
}

export async function lancerRepos(cibleSec: number, maintenant = Date.now(), base: BaseLoulou = dbParDefaut) {
  await ecrireChrono(demarrerRepos(cibleSec, maintenant), base);
}

/** Fin de séance : le chrono revient à 0, en chrono libre. */
export async function effacerChrono(base: BaseLoulou = dbParDefaut) {
  await base.meta.delete(CLE_CHRONO);
}
