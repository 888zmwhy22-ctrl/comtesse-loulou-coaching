import type { Muscle } from '../domain/types';
import { Feuille } from '../ui/Feuille';
import { IconeCroix } from '../ui/controles';

/** Liste fermée des muscles : pas de texte libre, pour que les compteurs restent justes. */
export function ChoixMuscle({ muscles, dejaChoisis, onChoisir, onFermer }: {
  muscles: Muscle[]; dejaChoisis: string[]; onChoisir: (id: string) => void; onFermer: () => void;
}) {
  const disponibles = muscles.filter((m) => !dejaChoisis.includes(m.id));
  const avecCible = disponibles.filter((m) => !m.suiviSansCible);
  const suivis = disponibles.filter((m) => m.suiviSansCible);
  const ordre = new Map(muscles.map((m, i) => [m.id, i]));
  const trier = (l: Muscle[]) => [...l].sort((a, b) => ordre.get(a.id)! - ordre.get(b.id)!);

  return (
    <Feuille onFermer={onFermer}>
      <div className="entete-feuille">
        <h2>Ajouter un muscle</h2>
        <button className="fermer" onClick={onFermer} aria-label="Fermer"><IconeCroix /></button>
      </div>
      <div className="liste-choix">
        {avecCible.length > 0 && <h3 className="titre-section">Avec cible</h3>}
        {trier(avecCible).map((m) => (
          <button key={m.id} className="choix" onClick={() => onChoisir(m.id)}>{m.nom}</button>
        ))}
        {suivis.length > 0 && <h3 className="titre-section">Suivis sans cible</h3>}
        {trier(suivis).map((m) => (
          <button key={m.id} className="choix" onClick={() => onChoisir(m.id)}>{m.nom}</button>
        ))}
      </div>
    </Feuille>
  );
}
