import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { GROUPES, filtrerExercices, grouperParGroupe, musclePrincipal } from '../domain/catalogue';
import { CLE_AVERTISSEMENT_VU, chargerCatalogueDepart } from '../services/catalogue';
import { BoutonRond, EnTete, IconeChevron, IconePlus } from '../ui/controles';

export interface Annonce { texte: string; annulable?: boolean }

export function ListeCatalogue({ onRetour, onOuvrir, onNouveau, annonce, onAnnuler, onFermerAnnonce }: {
  onRetour: () => void;
  onOuvrir: (id: string) => void;
  onNouveau: () => void;
  annonce: Annonce | null;
  onAnnuler: () => void;
  onFermerAnnonce: () => void;
}) {
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const avertissementVu = useLiveQuery(async () => !!(await db.meta.get(CLE_AVERTISSEMENT_VU)), []);
  const [recherche, setRecherche] = useState('');
  const [groupe, setGroupe] = useState<string | undefined>();

  if (!exercices || !muscles) return null;
  const nomsMuscles = new Map(muscles.map((m) => [m.id, m.nom]));
  const groupes = grouperParGroupe(filtrerExercices(exercices, recherche, groupe));

  return (
    <>
      <EnTete titre="Catalogue" onRetour={onRetour} retourLibelle="Programmes"
        action={<BoutonRond onClick={onNouveau} libelle="Nouvel exercice"><IconePlus /></BoutonRond>} />

      {annonce && (
        <div className="message ok annonce">
          <span>{annonce.texte}</span>
          {annonce.annulable
            ? <button className="lien" onClick={onAnnuler}>Annuler</button>
            : <button className="lien" onClick={onFermerAnnonce}>OK</button>}
        </div>
      )}

      {avertissementVu === false && exercices.length > 0 && (
        <section className="carte">
          <h2>Catalogue de départ</h2>
          <p className="secondaire">
            Les muscles, le pas de charge et le repos de chaque exercice sont des valeurs de départ.
            Vérifie-les en salle et corrige-les en touchant l'exercice.
          </p>
          <button className="lien" onClick={() => db.meta.put({ cle: CLE_AVERTISSEMENT_VU, valeur: true })}>
            Compris
          </button>
        </section>
      )}

      {exercices.length === 0 ? (
        <section className="carte vide">
          <p className="secondaire">Le catalogue est vide.</p>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton secondaire" onClick={() => chargerCatalogueDepart()}>
              Charger le catalogue de départ
            </button>
          </div>
        </section>
      ) : (
        <>
          <input className="recherche" type="search" placeholder="Rechercher un exercice"
            value={recherche} onChange={(e) => setRecherche(e.target.value)} enterKeyHint="search" />
          <div className="puces">
            <button className={`puce ${!groupe ? 'actif' : ''}`} onClick={() => setGroupe(undefined)}>Tous</button>
            {GROUPES.map((g) => (
              <button key={g} className={`puce ${groupe === g ? 'actif' : ''}`}
                onClick={() => setGroupe(groupe === g ? undefined : g)}>{g}</button>
            ))}
          </div>

          {groupes.length === 0 && (
            <p className="secondaire" style={{ textAlign: 'center', marginTop: 24 }}>Aucun exercice trouvé.</p>
          )}

          {groupes.map(({ groupe: g, exercices: liste }) => (
            <section key={g}>
              <h2 className="titre-section">{g} · {liste.length}</h2>
              <div className="liste">
                {liste.map((ex) => {
                  const principal = musclePrincipal(ex);
                  const details = [ex.materiel, ex.marque, principal && nomsMuscles.get(principal)].filter(Boolean);
                  return (
                    <button key={ex.id} className="ligne-lien" onClick={() => onOuvrir(ex.id)}>
                      <span className="corps">
                        <p className="titre">
                          {ex.nom}
                          <span className="etiquettes">
                            {ex.typeCharge === 'corps' && <span className="etiquette">Poids du corps</span>}
                            {ex.typeCharge === 'assiste' && <span className="etiquette">Assisté</span>}
                            {ex.unilateral && <span className="etiquette bleue">G / D</span>}
                            {ex.creeDansApp && <span className="etiquette">Créé dans l'app</span>}
                            {ex.categorie !== 'muscu' && <span className="etiquette">{ex.categorie}</span>}
                          </span>
                        </p>
                        <p className="sous">{details.join(' · ')}</p>
                      </span>
                      <IconeChevron />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
