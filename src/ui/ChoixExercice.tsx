import { useMemo, useState } from 'react';
import { filtrerExercices, grouperParGroupe } from '../domain/catalogue';
import type { Exercice } from '../domain/types';
import { Feuille } from './Feuille';
import { IconeCroix } from './controles';

/** Choisir un exercice du catalogue : recherche, suggestions en tête, liste par groupe. */
export function ChoixExercice({ titre, exercices, suggestions = [], exclus = [], texteSuggestions, texteVide, onChoisir, onFermer, onCreer }: {
  titre: string;
  exercices: Exercice[];
  suggestions?: string[];
  exclus?: string[];
  texteSuggestions?: string;
  /** Message quand il n'y a rien à proposer (sans recherche). */
  texteVide?: string;
  onChoisir: (id: string) => void;
  onFermer: () => void;
  onCreer?: () => void;
}) {
  const [recherche, setRecherche] = useState('');
  const disponibles = useMemo(() => exercices.filter((e) => !exclus.includes(e.id)), [exercices, exclus]);
  const trouves = filtrerExercices(disponibles, recherche);
  const proposes = recherche ? [] : suggestions.map((id) => disponibles.find((e) => e.id === id)).filter((e): e is Exercice => !!e);

  return (
    <Feuille onFermer={onFermer}>
      <div className="entete-feuille">
        <h2>{titre}</h2>
        <button className="fermer" onClick={onFermer} aria-label="Fermer"><IconeCroix /></button>
      </div>
      <input className="recherche" type="search" placeholder="Rechercher" value={recherche}
        onChange={(e) => setRecherche(e.target.value)} style={{ marginTop: 8 }} />
      <div className="liste-choix">
        {proposes.length > 0 && (
          <>
            <h3 className="titre-section">{texteSuggestions ?? 'Suggestions'}</h3>
            {proposes.map((e) => (
              <button key={`s-${e.id}`} className="choix" onClick={() => onChoisir(e.id)}>
                {e.nom} <span className="detail">· {[e.materiel, e.marque].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </>
        )}
        {grouperParGroupe(trouves).map((g) => (
          <div key={g.groupe}>
            <h3 className="titre-section">{g.groupe}</h3>
            {g.exercices.map((e) => (
              <button key={e.id} className="choix" onClick={() => onChoisir(e.id)}>
                {e.nom} <span className="detail">· {[e.materiel, e.marque].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </div>
        ))}
        {trouves.length === 0 && <p className="secondaire" style={{ padding: '16px 0' }}>{(!recherche && texteVide) || 'Aucun exercice trouvé.'}</p>}
      </div>
      {onCreer && (
        <button className="ajout-pointille" onClick={onCreer}>+ Créer un exercice</button>
      )}
    </Feuille>
  );
}
