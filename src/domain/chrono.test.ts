import { describe, expect, it } from 'vitest';
import {
  CHRONO_ZERO, affichage, basculer, demarrerRepos, ecouleMs, enMarche, pause, prolonger, reinitialiser,
  relancer, reprendre, signalADonner,
} from './chrono';

const T = 1_000_000;

describe('chrono basé sur des horodatages', () => {
  it('le temps écoulé se calcule depuis l’heure de départ, même après une longue absence', () => {
    const c = demarrerRepos(90, T);
    expect(ecouleMs(c, T + 30_000)).toBe(30_000);
    // L'app fermée 10 minutes : le chrono a continué.
    expect(ecouleMs(c, T + 600_000)).toBe(600_000);
  });

  it('pause puis reprise : la pause ne compte pas', () => {
    let c = demarrerRepos(90, T);
    c = pause(c, T + 20_000);
    expect(enMarche(c)).toBe(false);
    expect(ecouleMs(c, T + 500_000)).toBe(20_000);
    c = reprendre(c, T + 500_000);
    expect(ecouleMs(c, T + 505_000)).toBe(25_000);
  });

  it('basculer alterne pause et reprise', () => {
    const c = basculer(CHRONO_ZERO, T);
    expect(enMarche(c)).toBe(true);
    expect(enMarche(basculer(c, T + 1000))).toBe(false);
  });

  it('réinitialiser : à 0 et à l’arrêt, repos conseillé gardé', () => {
    const c = reinitialiser(demarrerRepos(90, T));
    expect(c).toEqual({ ecouleAvantMs: 0, cibleSec: 90 });
  });

  it('relancer : à 0 et départ immédiat', () => {
    const c = relancer(pause(demarrerRepos(90, T), T + 40_000), T + 60_000);
    expect(enMarche(c)).toBe(true);
    expect(ecouleMs(c, T + 61_000)).toBe(1000);
    expect(c.cibleSec).toBe(90);
  });

  it('une horloge qui recule ne donne pas de temps négatif', () => {
    expect(ecouleMs(demarrerRepos(90, T), T - 5000)).toBe(0);
  });
});

describe('affichage', () => {
  it('compte à rebours pendant le repos', () => {
    const c = demarrerRepos(90, T);
    expect(affichage(c, T).texte).toBe('1:30');
    expect(affichage(c, T + 500).texte).toBe('1:30');
    expect(affichage(c, T + 60_000)).toMatchObject({ texte: '0:30', depasse: false });
  });

  it('au-delà du repos conseillé : dépassement « +0:23 », sans s’arrêter', () => {
    const c = demarrerRepos(90, T);
    expect(affichage(c, T + 90_000)).toMatchObject({ texte: '+0:00', depasse: true });
    expect(affichage(c, T + 113_000)).toMatchObject({ texte: '+0:23', depasse: true });
    expect(affichage(c, T + 90_000 + 125_000).texte).toBe('+2:05');
  });

  it('chrono libre : temps écoulé', () => {
    const c = reprendre(CHRONO_ZERO, T);
    expect(affichage(c, T + 75_400)).toEqual({ texte: '1:15', depasse: false });
    expect(affichage(CHRONO_ZERO, T).texte).toBe('0:00');
  });

  it('+15 s rallonge le repos et réarme le signal', () => {
    const c = prolonger({ ...demarrerRepos(60, T), signale: true }, 15);
    expect(c).toMatchObject({ cibleSec: 75, signale: false });
    expect(prolonger(CHRONO_ZERO, 15)).toBe(CHRONO_ZERO);
  });
});

describe('signal de fin de repos', () => {
  const c = demarrerRepos(90, T);
  it('rien avant la fin', () => {
    expect(signalADonner(c, T + 89_000)).toBeNull();
  });
  it('son et flash juste à la fin', () => {
    expect(signalADonner(c, T + 91_000)).toBe('sonner');
  });
  it('fin passée depuis longtemps (retour dans l’app) : on marque sans sonner', () => {
    expect(signalADonner(c, T + 300_000)).toBe('marquer');
  });
  it('une seule fois par repos', () => {
    expect(signalADonner({ ...c, signale: true }, T + 91_000)).toBeNull();
  });
  it('jamais pour le chrono libre', () => {
    expect(signalADonner(reprendre(CHRONO_ZERO, T), T + 999_000)).toBeNull();
  });
});
