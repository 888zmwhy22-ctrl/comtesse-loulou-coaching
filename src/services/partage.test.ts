import { afterEach, describe, expect, it, vi } from 'vitest';
import { donneesPartage, partagerFichier } from './partage';

afterEach(() => vi.unstubAllGlobals());

describe('partage de fichier', () => {
  const fichier = new File(['{}'], 'sauvegarde.json', { type: 'application/json' });

  it('ne passe que le fichier, sans titre ni texte (sinon iOS envoie le titre seul)', () => {
    expect(donneesPartage(fichier)).toEqual({ files: [fichier] });
  });

  it('partage le fichier seul via le menu iOS', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await partagerFichier(fichier)).toBe('partage');
    expect(share).toHaveBeenCalledWith({ files: [fichier] });
    const donnees = share.mock.calls[0][0];
    expect(donnees).not.toHaveProperty('title');
    expect(donnees).not.toHaveProperty('text');
  });

  it('signale un partage annulé', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('annulé', 'AbortError'));
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await partagerFichier(fichier)).toBe('annule');
  });
});
