// Partage d'un fichier via le menu iOS, avec repli sur le téléchargement.
export type IssuePartage = 'partage' | 'telechargement' | 'annule';

/**
 * Données passées au menu de partage : le fichier seul. Avec un `title` ou un `text`, certaines
 * apps iOS (dont Claude) ne reçoivent que ce texte, sous forme de fichier texte, et pas le fichier.
 */
export const donneesPartage = (fichier: File): ShareData => ({ files: [fichier] });

export async function partagerFichier(fichier: File): Promise<IssuePartage> {
  const donnees = donneesPartage(fichier);
  if (navigator.canShare?.(donnees)) {
    try {
      await navigator.share(donnees);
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
