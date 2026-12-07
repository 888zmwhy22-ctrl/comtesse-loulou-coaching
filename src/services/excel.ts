// Lecture et écriture de classeurs Excel avec SheetJS (chargé à la demande).
export async function lireFeuilles(fichier: File): Promise<{ nom: string; lignes: unknown[][] }[]> {
  const XLSX = await import('xlsx');
  const classeur = XLSX.read(await fichier.arrayBuffer(), { type: 'array' });
  return classeur.SheetNames.map((nom) => ({
    nom,
    lignes: XLSX.utils.sheet_to_json<unknown[]>(classeur.Sheets[nom], { header: 1, defval: '', blankrows: false }),
  }));
}

export async function ecrireClasseur(feuilles: { nom: string; lignes: unknown[][] }[], nomFichier: string): Promise<File> {
  const XLSX = await import('xlsx');
  const classeur = XLSX.utils.book_new();
  for (const f of feuilles) {
    const feuille = XLSX.utils.aoa_to_sheet(f.lignes);
    const largeurs = (f.lignes[0] ?? []).map((_, i) => ({
      wch: Math.min(40, Math.max(8, ...f.lignes.map((l) => String(l[i] ?? '').length + 2))),
    }));
    feuille['!cols'] = largeurs;
    XLSX.utils.book_append_sheet(classeur, feuille, f.nom.slice(0, 31));
  }
  const donnees = XLSX.write(classeur, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new File([donnees], nomFichier, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
