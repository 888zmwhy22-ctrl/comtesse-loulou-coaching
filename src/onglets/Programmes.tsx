import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { ListeCatalogue, type Annonce } from '../catalogue/ListeCatalogue';
import { derniereVersion } from '../domain/programmes';
import { DetailProgramme } from '../programmes/DetailProgramme';
import { ReglesCoach } from '../coach/ReglesCoach';
import { reglesEnVigueur } from '../domain/regles';
import { EditeurProgramme } from '../programmes/EditeurProgramme';
import { ImportProgramme } from '../programmes/ImportProgramme';
import { ImportRoutine } from '../historique/ImportRoutine';
import { SOURCE, dateCourte, totalSeries } from '../programmes/format';
import { creerProgramme, exporterProgramme } from '../services/programmes';
import { revenirAuDernierInstantane } from '../services/sauvegarde';
import { Feuille } from '../ui/Feuille';
import { BoutonRond, IconeChevron, IconePlus } from '../ui/controles';
import { usePile } from '../ui/pile';

export type EcranProgrammes =
  | { type: 'catalogue' } | { type: 'exercice'; id?: string }
  | { type: 'programme'; id: string } | { type: 'editeur'; id: string } | { type: 'import' } | { type: 'importRoutine' } | { type: 'coach' };

export function Programmes({ extra }: { extra?: React.ReactNode }) {
  const { ecran, ouvrir, retour } = usePile<EcranProgrammes>();
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const [nouveau, setNouveau] = useState<string | null>(null);
  const donnees = useLiveQuery(async () => {
    const exercices = await db.exercices.toArray();
    const programmes = await db.programmes.toArray();
    const versions = await db.versionsProgramme.toArray();
    const regles = reglesEnVigueur(await db.reglesCoach.toArray(), new Date());
    return {
      regles,
      nbExercices: exercices.length,
      nbMuscles: new Set(exercices.flatMap((e) => e.muscles.map((m) => m.muscleId))).size,
      programmes: programmes.map((p) => ({ p, v: derniereVersion(versions, p.id) })),
    };
  }, []);

  if (ecran?.type === 'exercice') {
    return <FicheExercice key={ecran.id ?? 'nouveau'} id={ecran.id} onFermer={retour}
      onSupprime={(texte, annulable) => { setAnnonce({ texte, annulable }); retour(); }} />;
  }
  if (ecran?.type === 'catalogue') {
    return (
      <ListeCatalogue
        onRetour={() => { setAnnonce(null); retour(); }}
        onOuvrir={(id) => { setAnnonce(null); ouvrir({ type: 'exercice', id }); }}
        onNouveau={() => { setAnnonce(null); ouvrir({ type: 'exercice' }); }}
        annonce={annonce}
        onAnnuler={async () => { await revenirAuDernierInstantane(); setAnnonce({ texte: 'Suppression annulée.' }); }}
        onFermerAnnonce={() => setAnnonce(null)} />
    );
  }
  if (ecran?.type === 'programme') {
    return <DetailProgramme key={ecran.id} programmeId={ecran.id} onRetour={retour}
      onModifier={() => ouvrir({ type: 'editeur', id: ecran.id })}
      onOuvrirProgramme={(id) => ouvrir({ type: 'programme', id })} />;
  }
  if (ecran?.type === 'editeur') {
    return <EditeurProgramme programmeId={ecran.id} onFermer={(texte) => { if (texte) setAnnonce({ texte }); retour(); }} />;
  }
  if (ecran?.type === 'coach') return <ReglesCoach onRetour={retour} />;
  if (ecran?.type === 'import') {
    return <ImportProgramme onFermer={(texte) => { if (texte) setAnnonce({ texte }); retour(); }} />;
  }

  if (ecran?.type === 'importRoutine') {
    return <ImportRoutine onFermer={(texte) => { if (texte) setAnnonce({ texte }); retour(); }} />;
  }

  if (!donnees) return null;
  const actif = donnees.programmes.find((x) => x.p.actif && !x.p.archive);
  const autres = donnees.programmes.filter((x) => x !== actif)
    .sort((a, b) => Number(a.p.archive) - Number(b.p.archive) || a.p.nom.localeCompare(b.p.nom, 'fr'));
  const nbExos = (x: typeof actif) => new Set(x?.v?.seances.flatMap((s) => s.exercices.map((e) => e.exerciceId)) ?? []).size;

  return (
    <>
      <div className="entete">
        <span />
        <BoutonRond onClick={() => setNouveau('')} libelle="Nouveau programme"><IconePlus /></BoutonRond>
        <h1 className="titre-page">Programmes</h1>
      </div>

      {annonce && (
        <div className="message ok annonce"><span>{annonce.texte}</span>
          <button className="lien" onClick={() => setAnnonce(null)}>OK</button></div>
      )}

      {actif ? (
        <section className="carte carte-active">
          <button className="ligne-lien" onClick={() => ouvrir({ type: 'programme', id: actif.p.id })}>
            <span className="corps">
              <span className="badge">Actif</span>
              <p className="titre" style={{ fontSize: 19, fontWeight: 800, marginTop: 8 }}>{actif.p.nom}</p>
              <p className="sous">{actif.v ? `${SOURCE[actif.v.source]} le ${dateCourte(actif.v.date)} · ${nbExos(actif)} exercices` : 'Vide'}</p>
            </span>
            <IconeChevron />
          </button>
          <div style={{ marginTop: 8 }}>
            {actif.v?.seances.map((s) => (
              <div key={s.nom} className="ligne-seance" style={{ cursor: 'default' }}>
                <span className="nom">{s.nom}</span>
                <span className="info">{s.exercices.length} exos · {totalSeries(s)} séries</span>
              </div>
            ))}
          </div>
          <div className="grille-boutons">
            <button className="bouton neutre" onClick={() => exporterProgramme(actif.p.id).catch(() => {})} disabled={!actif.v}>Exporter Excel</button>
            <button className="bouton neutre" onClick={() => ouvrir({ type: 'editeur', id: actif.p.id })}>Modifier</button>
          </div>
        </section>
      ) : (
        <section className="carte vide">
          <p className="secondaire">Aucun programme actif. Importe un fichier Excel ou crée un programme avec le bouton +.</p>
        </section>
      )}

      <button className="ajout-pointille grand" onClick={() => ouvrir({ type: 'import' })}>Importer un programme Excel</button>
      <button className="ajout-pointille grand" onClick={() => ouvrir({ type: 'importRoutine' })}>Importer une routine Excel</button>

      {extra}

      <section className="carte">
        <button className="ligne-lien" onClick={() => ouvrir({ type: 'coach' })}>
          <span className="corps">
            <p className="titre">Coach</p>
            <p className="sous">{donnees.regles.id === 'defaut' ? 'Règles de départ' : `Règles du ${dateCourte(donnees.regles.date)}`} · envoyer le bilan</p>
          </span>
          <IconeChevron />
        </button>
      </section>

      <section className="carte">
        <button className="ligne-lien" onClick={() => ouvrir({ type: 'catalogue' })}>
          <span className="corps">
            <p className="titre">Catalogue d'exercices</p>
            <p className="sous">{donnees.nbExercices} exercices · {donnees.nbMuscles} muscles</p>
          </span>
          <IconeChevron />
        </button>
      </section>

      {autres.length > 0 && (
        <div className="liste">
          {autres.map((x) => (
            <button key={x.p.id} className="ligne-lien" onClick={() => ouvrir({ type: 'programme', id: x.p.id })}
              style={{ opacity: x.p.archive ? 0.7 : 1 }}>
              <span className="corps">
                <p className="titre">{x.p.nom}</p>
                <p className="sous">{x.p.archive ? 'Archivé · ' : ''}{x.v ? `${x.v.seances.length} séances` : 'Vide'}</p>
              </span>
              <IconeChevron />
            </button>
          ))}
        </div>
      )}

      {nouveau !== null && (
        <Feuille onFermer={() => setNouveau(null)}>
          <h2>Nouveau programme</h2>
          <input className="champ-ligne" placeholder="Nom du programme" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoFocus />
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton neutre" onClick={() => setNouveau(null)}>Annuler</button>
            <button className="bouton principal" disabled={!nouveau.trim()}
              onClick={async () => { const id = await creerProgramme(nouveau); setNouveau(null); ouvrir({ type: 'editeur', id }); }}>
              Créer
            </button>
          </div>
        </Feuille>
      )}
    </>
  );
}
