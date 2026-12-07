// Chrono de repos et chrono libre : un état fait d'horodatages, pour survivre à un changement
// d'onglet, un verrouillage de l'écran ou une fermeture de l'app.

export interface Chrono {
  /** Heure (ms) du dernier départ ou de la dernière reprise ; absent quand le chrono est arrêté. */
  demarreLe?: number;
  /** Temps déjà écoulé avant ce départ (ms) : cumul des périodes de marche précédentes. */
  ecouleAvantMs: number;
  /** Repos conseillé (s) : présent pour un repos de séance, absent pour le chrono libre. */
  cibleSec?: number;
  /** Le signal de fin de repos (son et flash) a déjà été donné pour ce repos. */
  signale?: boolean;
}

export const CHRONO_ZERO: Chrono = { ecouleAvantMs: 0 };

export const enMarche = (c: Chrono) => c.demarreLe !== undefined;

/** Temps écoulé en ms, jamais négatif (une horloge qui recule ne fait pas un temps négatif). */
export function ecouleMs(c: Chrono, maintenant: number): number {
  const enCours = c.demarreLe !== undefined ? Math.max(0, maintenant - c.demarreLe) : 0;
  return c.ecouleAvantMs + enCours;
}

/** Repos de séance : départ à la validation d'une série, avec la durée conseillée. */
export function demarrerRepos(cibleSec: number, maintenant: number): Chrono {
  return { demarreLe: maintenant, ecouleAvantMs: 0, cibleSec };
}

export function pause(c: Chrono, maintenant: number): Chrono {
  if (!enMarche(c)) return c;
  return { ...c, demarreLe: undefined, ecouleAvantMs: ecouleMs(c, maintenant) };
}

export function reprendre(c: Chrono, maintenant: number): Chrono {
  if (enMarche(c)) return c;
  return { ...c, demarreLe: maintenant };
}

export const basculer = (c: Chrono, maintenant: number) => (enMarche(c) ? pause(c, maintenant) : reprendre(c, maintenant));

/** Remise à 0, à l'arrêt. Le repos conseillé est gardé. */
export function reinitialiser(c: Chrono): Chrono {
  return { ecouleAvantMs: 0, cibleSec: c.cibleSec };
}

/** Remise à 0 et départ immédiat. */
export function relancer(c: Chrono, maintenant: number): Chrono {
  return { demarreLe: maintenant, ecouleAvantMs: 0, cibleSec: c.cibleSec };
}

/** Ajoute du temps au repos conseillé (bouton +15 s). Sans repos conseillé, ne change rien. */
export function prolonger(c: Chrono, sec: number): Chrono {
  if (c.cibleSec === undefined) return c;
  return { ...c, cibleSec: c.cibleSec + sec, signale: false };
}

export interface Affichage {
  /** Texte m:ss : compte à rebours pendant le repos, « +m:ss » en dépassement, temps écoulé sinon. */
  texte: string;
  depasse: boolean;
  /** Part du repos restante, de 1 à 0 (jauge) ; absent pour le chrono libre. */
  part?: number;
}

const mss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export function affichage(c: Chrono, maintenant: number): Affichage {
  const ecoule = ecouleMs(c, maintenant);
  if (c.cibleSec === undefined) return { texte: mss(Math.floor(ecoule / 1000)), depasse: false };
  const cibleMs = c.cibleSec * 1000;
  if (ecoule < cibleMs) {
    return { texte: mss(Math.ceil((cibleMs - ecoule) / 1000)), depasse: false, part: (cibleMs - ecoule) / Math.max(1, cibleMs) };
  }
  return { texte: `+${mss(Math.floor((ecoule - cibleMs) / 1000))}`, depasse: true, part: 0 };
}

/**
 * Le signal de fin de repos est-il à donner maintenant ? Une seule fois par repos, et seulement
 * si la fin est récente (moins de 10 s) : on ne sonne pas au retour dans l'app une heure plus tard.
 */
export function signalADonner(c: Chrono, maintenant: number): 'sonner' | 'marquer' | null {
  if (c.cibleSec === undefined || c.signale) return null;
  const depassement = ecouleMs(c, maintenant) - c.cibleSec * 1000;
  if (depassement < 0) return null;
  return depassement < 10_000 && enMarche(c) ? 'sonner' : 'marquer';
}
