import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { resumeProgramme, trierProgrammes } from '../domain/programmes';
import { definirActif } from '../services/programmes';
import { Feuille } from '../ui/Feuille';
import { IconeCroix } from '../ui/controles';
import { dateCourte } from './format';

/**
 * Liste de tous les programmes : une touche rend le programme actif.
 * Utilisée par l'onglet Programmes (« Programme du moment ») et par « Démarrer une séance ».
 */
export function ChoixProgramme({ onFermer, onChoisi }: { onFermer: () => void; onChoisi?: (id: string, nom: string) => void }) {
  const donnees = useLiveQuery(async () => ({
    programmes: trierProgrammes(await db.programmes.toArray()),
    versions: await db.versionsProgramme.toArray(),
  }), []);

  return (
    <Feuille onFermer={onFermer}>
      <div className="entete-feuille">
        <h2>Changer de programme</h2>
        <button className="fermer" onClick={onFermer} aria-label="Fermer"><IconeCroix /></button>
      </div>
      <p className="secondaire petit" style={{ margin: '0 0 8px' }}>
        Touche un programme pour le rendre actif. Les séances déjà faites restent comptées pour leur programme.
      </p>
      {donnees?.programmes.length === 0 && <p className="secondaire">Aucun programme.</p>}
      {donnees?.programmes.map((p) => {
        const r = resumeProgramme(p, donnees.versions);
        return (
          <button key={p.id} className={`choix choix-programme ${p.actif ? 'actuel' : ''}`} aria-pressed={p.actif}
            onClick={async () => {
              if (!p.actif) await definirActif(p.id);
              onChoisi?.(p.id, p.nom);
              onFermer();
            }}>
            <span className="corps">
              <span className="nom">{p.nom}</span>
              <span className="detail">
                {r.seances} séance{r.seances > 1 ? 's' : ''}{r.date ? ` · version du ${dateCourte(r.date)}` : ' · vide'}{p.archive ? ' · archivé' : ''}
              </span>
            </span>
            {p.actif && <span className="badge">Actif</span>}
          </button>
        );
      })}
    </Feuille>
  );
}
