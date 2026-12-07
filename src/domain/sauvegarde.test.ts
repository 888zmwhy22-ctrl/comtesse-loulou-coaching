import { describe, expect, it } from 'vitest';
import {
  FORMAT_SAUVEGARDE, VERSION_SAUVEGARDE, compterDonnees, construireSauvegarde, donneesVides,
  etatSauvegarde, joursEntre, lireSauvegarde, nomFichierSauvegarde, texteAnciennete,
} from './sauvegarde';
import type { DonneesApp } from './sauvegarde';

function exemple(): DonneesApp {
  const d = donneesVides();
  d.muscles.push({ id: 'biceps', nom: 'Biceps', groupeCible: 'biceps', suiviSansCible: false });
  d.seances.push({
    id: 's1', debut: '2026-12-01T18:00:00.000Z', type: 'programme', decharge: false,
    exercices: [{ exerciceId: 'curl', rangReel: 1, series: [
      { ts: '2026-12-01T18:05:00.000Z', poids: 12, reps: 10, echauffement: false },
    ] }],
  });
  d.mesures.push({ date: '2026-12-01', poidsKg: 78.4 });
  return d;
}

describe('construireSauvegarde', () => {
  it("contient le format, la version, la date d'export et toutes les données", () => {
    const s = construireSauvegarde(exemple(), new Date('2026-12-07T10:00:00.000Z'));
    expect(s.format).toBe(FORMAT_SAUVEGARDE);
    expect(s.version).toBe(VERSION_SAUVEGARDE);
    expect(s.exporteLe).toBe('2026-12-07T10:00:00.000Z');
    expect(s.donnees.seances).toHaveLength(1);
  });
});

describe('lireSauvegarde', () => {
  it('relit à l’identique une sauvegarde construite (aller-retour)', () => {
    const s = construireSauvegarde(exemple(), new Date('2026-12-07T10:00:00.000Z'));
    const r = lireSauvegarde(JSON.stringify(s));
    expect(r).toEqual({ ok: true, sauvegarde: s });
  });

  it('refuse un texte qui n’est pas du JSON', () => {
    const r = lireSauvegarde('pas du json');
    expect(r.ok).toBe(false);
  });

  it('refuse un JSON qui n’est pas une sauvegarde de l’app', () => {
    const r = lireSauvegarde(JSON.stringify({ format: 'autre', version: 1 }));
    expect(r).toMatchObject({ ok: false, erreur: expect.stringContaining('pas une sauvegarde') });
  });

  it('refuse une version plus récente que celle de l’app', () => {
    const s = { ...construireSauvegarde(exemple(), new Date()), version: VERSION_SAUVEGARDE + 1 };
    const r = lireSauvegarde(JSON.stringify(s));
    expect(r).toMatchObject({ ok: false, erreur: expect.stringContaining('plus récente') });
  });

  it('refuse une date d’export illisible', () => {
    const s = { ...construireSauvegarde(exemple(), new Date()), exporteLe: 'hier' };
    expect(lireSauvegarde(JSON.stringify(s)).ok).toBe(false);
  });

  it('traite une table absente comme vide', () => {
    const s = construireSauvegarde(exemple(), new Date()) as unknown as { donnees: Record<string, unknown> };
    delete s.donnees.programmes;
    const r = lireSauvegarde(JSON.stringify(s));
    expect(r.ok && r.sauvegarde.donnees.programmes).toEqual([]);
  });

  it('refuse une table qui n’est pas une liste', () => {
    const s = construireSauvegarde(exemple(), new Date()) as unknown as { donnees: Record<string, unknown> };
    s.donnees.seances = { id: 's1' };
    expect(lireSauvegarde(JSON.stringify(s))).toMatchObject({ ok: false });
  });

  it('refuse une ligne sans identifiant', () => {
    const s = construireSauvegarde(exemple(), new Date());
    (s.donnees.seances as unknown[]).push({ debut: '2026-12-02' });
    expect(lireSauvegarde(JSON.stringify(s))).toMatchObject({ ok: false });
  });

  it('identifie les mesures par leur date', () => {
    const s = construireSauvegarde(exemple(), new Date());
    (s.donnees.mesures as unknown[]).push({ poidsKg: 80 });
    expect(lireSauvegarde(JSON.stringify(s))).toMatchObject({ ok: false });
  });

  it('refuse les doublons d’identifiant', () => {
    const d = exemple();
    d.seances.push({ ...d.seances[0] });
    const r = lireSauvegarde(JSON.stringify(construireSauvegarde(d, new Date())));
    expect(r).toMatchObject({ ok: false, erreur: expect.stringContaining('Doublon') });
  });
});

describe('compterDonnees', () => {
  it('compte les lignes de chaque table', () => {
    expect(compterDonnees(exemple())).toEqual({
      muscles: 1, exercices: 0, programmes: 0, versionsProgramme: 0,
      reglesCoach: 0, seances: 1, mesures: 1,
    });
  });
});

describe('nomFichierSauvegarde', () => {
  it('utilise la date et l’heure locales', () => {
    expect(nomFichierSauvegarde(new Date(2026, 11, 7, 9, 5))).toBe(
      'comtesse-loulou-sauvegarde-2026-12-07-0905.json',
    );
  });
});

describe('joursEntre', () => {
  it('compte des jours calendaires, pas des tranches de 24 h', () => {
    expect(joursEntre(new Date(2026, 11, 6, 23, 59), new Date(2026, 11, 7, 0, 1))).toBe(1);
    expect(joursEntre(new Date(2026, 11, 7, 0, 1), new Date(2026, 11, 7, 23, 59))).toBe(0);
  });

  it('reste juste lors du passage à l’heure d’été', () => {
    expect(joursEntre(new Date(2026, 2, 28, 12), new Date(2026, 2, 30, 12))).toBe(2);
  });
});

describe('etatSauvegarde', () => {
  const maintenant = new Date(2026, 11, 15, 12);

  it('jamais sauvegardé', () => {
    expect(etatSauvegarde(undefined, maintenant)).toEqual({ niveau: 'jamais' });
    expect(etatSauvegarde('n’importe quoi', maintenant)).toEqual({ niveau: 'jamais' });
  });

  it('ok jusqu’à 7 jours inclus', () => {
    const e = etatSauvegarde(new Date(2026, 11, 8, 20).toISOString(), maintenant);
    expect(e).toMatchObject({ niveau: 'ok', jours: 7 });
  });

  it('orange au-delà de 7 jours', () => {
    const e = etatSauvegarde(new Date(2026, 11, 7, 8).toISOString(), maintenant);
    expect(e).toMatchObject({ niveau: 'ancienne', jours: 8 });
  });

  it('une date dans le futur compte comme aujourd’hui', () => {
    const e = etatSauvegarde(new Date(2026, 11, 20).toISOString(), maintenant);
    expect(e).toMatchObject({ niveau: 'ok', jours: 0 });
  });
});

describe('texteAnciennete', () => {
  it('formule en français', () => {
    expect(texteAnciennete(0)).toBe("aujourd'hui");
    expect(texteAnciennete(1)).toBe('hier');
    expect(texteAnciennete(9)).toBe('il y a 9 jours');
  });
});
