import { describe, expect, it } from 'vitest';
import { finDeduite, preparerFusion } from './fusion';
import { construireSauvegarde, donneesVides } from './sauvegarde';
import type { Seance } from './types';

const serie = (ts: string) => ({ ts, poids: 50, reps: 10, echauffement: false });
const muscu = (id: string, debut: string, extra: Partial<Seance> = {}): Seance => ({
  id, debut, type: 'libre', decharge: false,
  exercices: [
    { exerciceId: 'butterfly', rangReel: 1, series: [serie('2026-10-01T10:05:00.000Z'), serie('2026-10-01T10:40:00.000Z')] },
    { exerciceId: 'curl-inconnu', rangReel: 2, series: [serie('2026-10-01T10:50:00.000Z')] },
  ],
  ...extra,
});

function fichier() {
  const d = donneesVides();
  d.seances.push(
    muscu('a', '2026-10-01T10:00:00.000Z'),
    muscu('deja', '2026-09-01T10:00:00.000Z', { fin: '2026-09-01T11:00:00.000Z' }),
    { id: 'n', type: 'natation', decharge: false, debut: '2026-09-20T07:00:00.000Z',
      natation: { lignes: [{ nage: 'Crawl', distanceM: 1000, dureeSec: 1500, equipement: 'Aucun' }] } },
    muscu('b', '2026-09-25T10:00:00.000Z', { fin: '2026-09-25T11:00:00.000Z' }),
  );
  d.mesures.push({ date: '2026-09-15', poidsKg: 71 }, { date: '2026-12-01', poidsKg: 80 });
  d.programmes.push({ id: 'p', nom: 'Ancien', actif: true, archive: false });
  return construireSauvegarde(d, new Date('2026-12-07T15:00:00Z'));
}

describe('preparerFusion', () => {
  const a = preparerFusion(fichier(), { seanceIds: ['deja'], datesMesures: ['2026-12-01'], exerciceIds: ['butterfly'] });

  it('ajoute seulement ce qui manque, sans rien remplacer', () => {
    expect(a.seances.map((s) => s.id)).toEqual(['n', 'b', 'a']);
    expect(a.seancesDejaPresentes).toBe(1);
    expect(a.mesures).toEqual([{ date: '2026-09-15', poidsKg: 71 }]);
    expect(a.mesuresDejaPresentes).toBe(1);
  });
  it('retire les exercices absents du catalogue', () => {
    expect(a.exercicesInconnus).toEqual(['curl-inconnu']);
    expect(a.seances.find((s) => s.id === 'a')!.exercices!.map((e) => e.exerciceId)).toEqual(['butterfly']);
  });
  it('termine les séances sans fin, sinon elles passeraient pour une séance en cours', () => {
    expect(a.finsCompletees).toBe(2);
    expect(a.seances.find((s) => s.id === 'a')!.fin).toBe('2026-10-01T10:40:00.000Z');
    expect(a.seances.find((s) => s.id === 'n')!.fin).toBe('2026-09-20T07:25:00.000Z');
    expect(a.seances.find((s) => s.id === 'b')!.fin).toBe('2026-09-25T11:00:00.000Z');
  });
  it('signale les tables non importées et la période', () => {
    expect(a.tablesIgnorees).toEqual(['programmes']);
    expect([a.premiere, a.derniere]).toEqual(['2026-09-20T07:00:00.000Z', '2026-10-01T10:00:00.000Z']);
  });
});

describe('finDeduite', () => {
  it('début si rien d\'autre', () => {
    expect(finDeduite({ id: 'x', type: 'libre', decharge: false, debut: '2026-10-01T10:00:00.000Z' })).toBe('2026-10-01T10:00:00.000Z');
  });
});
