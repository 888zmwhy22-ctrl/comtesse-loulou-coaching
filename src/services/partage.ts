// Partage d'un fichier via le menu iOS, avec repli sur le téléchargement.
export type IssuePartage = 'partage' | 'telechargement' | 'annule';

export async function partagerFichier(fichier: File, titre: string): Promise<IssuePartage> {
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: titre });
      return 'partage';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'annule';
      // Partage refusé par le navigateur : on passe au téléchargement.
    }
  }
  const url = URL.createObjectURL(fichier);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = fichier.name;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'telechargement';
}

const deux = (n: number) => String(n).padStart(2, '0');
export const dateFichier = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

/** Nom de fichier sans caractères gênants. */
export const nomPropre = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fichier';
