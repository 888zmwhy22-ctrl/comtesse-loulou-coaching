import { describe, expect, it } from 'vitest';
import { lireNombre } from './catalogue';
import { pasPoids, poidsSigne, sensDe, texteCharge } from './poids';

describe('saisie du poids', () => {
  it('accepte 2,5 comme 2.5, et les saisies du clavier décimal', () => {
    expect(lireNombre('2,5')).toBe(2.5);
    expect(lireNombre('2.5')).toBe(2.5);
    expect(lireNombre('2,')).toBe(2);
    expect(lireNombre(',5')).toBe(0.5);
    expect(lireNombre('−20')).toBe(-20);
    expect(lireNombre('+5')).toBe(5);
    expect(lireNombre('1 000')).toBe(1000);
    expect(lireNombre(',')).toBeNaN();
    expect(lireNombre('2,5,5')).toBeNaN();
  });

  it('− / + passent de −2,5 à 0 puis à +2,5 sans bloquer', () => {
    expect(pasPoids(-2.5, 2.5, 1)).toBe(0);
    expect(pasPoids(0, 2.5, 1)).toBe(2.5);
    expect(pasPoids(2.5, 2.5, -1)).toBe(0);
    expect(pasPoids(0, 2.5, -1)).toBe(-2.5);
    expect(Object.is(pasPoids(2.5, 2.5, -1), -0)).toBe(false);
  });

  it('s’arrête à 0 en traversant, même hors du pas', () => {
    expect(pasPoids(-1, 2.5, 1)).toBe(0);
    expect(pasPoids(1, 5, -1)).toBe(0);
  });

  it('arrondit et respecte le minimum (charge externe)', () => {
    expect(pasPoids(0.1, 0.2, 1)).toBe(0.3);
    expect(pasPoids(0, 2.5, -1, 0)).toBe(0);
  });
});

describe('assistance et lest', () => {
  it('assistance enregistrée en négatif, lest en positif', () => {
    expect(poidsSigne(20, 'assistance')).toBe(-20);
    expect(poidsSigne(5, 'lest')).toBe(5);
    expect(poidsSigne(-5, 'lest')).toBe(5);
    expect(poidsSigne(0, 'assistance')).toBe(0);
  });

  it('le sens se lit au signe ; à 0, on garde le choix en cours', () => {
    expect(sensDe(-20)).toBe('assistance');
    expect(sensDe(5)).toBe('lest');
    expect(sensDe(0, 'lest')).toBe('lest');
  });

  it('affichage', () => {
    expect(texteCharge(-20, 'assiste')).toBe('−20 kg (assistance)');
    expect(texteCharge(5, 'assiste')).toBe('+5 kg (lest)');
    expect(texteCharge(2.5, 'assiste')).toBe('+2,5 kg (lest)');
    expect(texteCharge(0, 'assiste')).toBe('0 kg');
    expect(texteCharge(62.5, 'externe')).toBe('62,5 kg');
  });
});
