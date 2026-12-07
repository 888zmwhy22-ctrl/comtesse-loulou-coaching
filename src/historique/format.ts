// Petits formats partagés par les écrans de l'historique.
export const ZONES_GENE = [
  { valeur: 'epaule' as const, libelle: 'Épaule' }, { valeur: 'coude' as const, libelle: 'Coude' },
  { valeur: 'poignet' as const, libelle: 'Poignet' }, { valeur: 'genou' as const, libelle: 'Genou' },
  { valeur: 'dos' as const, libelle: 'Dos' },
];

export const dateLongue = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export const dateListe = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }).replace('.', '');

export const heure = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** Valeur pour un champ <input type="datetime-local"> (heure locale). */
export function versChampDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const depuisChampDate = (v: string) => (v ? new Date(v) : undefined);

export const NAGES = ['Crawl', 'Brasse', 'Dos', 'Papillon', '4 nages', 'Éducatifs', 'Jambes'];
export const EQUIPEMENTS = ['Aucun', 'Pull-buoy', 'Palmes', 'Plaquettes', 'Planche', 'Tuba'];
export const TYPES_COURSE = ['Footing', 'Fractionné', 'Seuil', 'Sortie longue', 'Tapis'];

export const NOMS_ROUTINE = { echauffement: 'Échauffement', mobilite: 'Mobilité', etirement: 'Étirements' } as const;
export type CategorieRoutine = keyof typeof NOMS_ROUTINE;
