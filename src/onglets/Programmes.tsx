import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { ListeCatalogue, type Annonce } from '../catalogue/ListeCatalogue';
import { derniereVersion, resumeProgramme, trierProgrammes } from '../domain/programmes';
import { NOMS_ROUTINE, exercicesDeRoutine, type CategorieRoutine } from '../domain/routines';
import type { Programme } from '../domain/types';
import { DetailProgramme } from '../programmes/DetailProgramme';
import { ReglesCoach } from '../coach/ReglesCoach';
import { reglesEnVigueur } from '../domain/regles';
import { ChoixProgramme } from '../programmes/ChoixProgramme';
import { ConfirmerSuppression } from '../programmes/ConfirmerSuppression';
import { EditeurProgramme } from '../programmes/EditeurProgramme';
import { ImportProgramme } from '../programmes/ImportProgramme';
import { GestionRoutine } from '../historique/GestionRoutine';
import { ImportRoutine } from '../historique/ImportRoutine';
import { SOURCE, dateCourte, totalSeries } from '../programmes/format';
import { creerProgramme, definirActif, dupliquer, exporterProgramme } from '../services/programmes';
import { revenirAuDernierInstantane } from '../services/sauvegarde';
import { Feuille } from '../ui/Feuille';
import { Glissable } from '../ui/Glissable';
import { BoutonRond, IconeChevron, IconePlus } from '../ui/controles';
import { usePile } from '../ui/pile';

export type EcranProgrammes =
  | { type: 'catalogue' } | { type: 'exercice'; id?: string }
  | { type: 'programme'; id: string } | { type: 'editeur'; id: string } | { type: 'import' } | { type: 'importRoutine' }
  | { type: 'routine'; categorie: CategorieRoutine } | { type: 'coach' };

const CATEGORIES_ROUTINE = Object.keys(NOMS_ROUTINE) as CategorieRoutine[];

/** Message en haut de l'onglet ; `programmeId` : propose « Rendre actif » tant que ce programme ne l'est pas. */
type AnnonceProgrammes = Annonce & { programmeId?: string };

export function Programmes() {
  const { ecran, ouvrir, retour } = usePile<EcranProgrammes>();
  const [annonce, setAnnonce] = useState<AnnonceProgrammes | null>(null);
  const [nouveau, setNouveau] = useState<string | null>(null);
  const [changer, setChanger] = useState(false);
  const [actionsDe, setActionsDe] = useState<Programme | null>(null);
  const [aSupprimer, setASupprimer] = useState<Programme | null>(null);
  /** Après une suppression : message annulable, et liste « Changer » ouverte si c'était l'actif et qu'il en reste. */
  const apresSuppression = (texte: string, choisir: boolean) => {
    setAnnonce({ texte, annulable: true });
    if (choisir) setChanger(true);
  };
  const donnees = useLiveQuery(async () => {
    const exercices = await db.exercices.toArray();
    const programmes = await db.programmes.toArray();
    const versions = await db.versionsProgramme.toArray();
    const regles = reglesEnVigueur(await db.reglesCoach.toArray(), new Date());
    return {
      regles, versions,
      nbExercices: exercices.length,
      nbMuscles: new Set(exercices.flatMap((e) => e.muscles.map((m) => m.muscleId))).size,
      programmes: trierProgrammes(programmes),
      routines: CATEGORIES_ROUTINE.map((c) => ({ categorie: c, nombre: exercicesDeRoutine(exercices, c).length })),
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
      onOuvrirProgramme={(id) => ouvrir({ type: 'programme', id })}
      onSupprime={(texte, choisir) => { apresSuppression(texte, choisir); retour(); }} />;
  }
  if (ecran?.type === 'editeur') {
    return <EditeurProgramme programmeId={ecran.id} onFermer={(texte) => { if (texte) setAnnonce({ texte }); retour(); }} />;
  }
  if (ecran?.type === 'coach') return <ReglesCoach onRetour={retour} />;
  if (ecran?.type === 'import') {
    return <ImportProgramme onFermer={(texte, programmeId) => { if (texte) setAnnonce({ texte, programmeId }); retour(); }} />;
  }
  if (ecran?.type === 'importRoutine') {
    return <ImportRoutine onFermer={(texte) => { if (texte) setAnnonce({ texte }); retour(); }} />;
  }
  if (ecran?.type === 'routine') return <GestionRoutine key={ecran.categorie} categorie={ecran.categorie} onRetour={retour} />;

  if (!donnees) return null;
  const actif = donnees.programmes.find((p) => p.actif && !p.archive);
  const versionActive = actif ? derniereVersion(donnees.versions, actif.id) : undefined;
  const nbExos = versionActive ? new Set(versionActive.seances.flatMap((s) => s.exercices.map((e) => e.exerciceId))).size : 0;
  const programmeAnnonce = annonce?.programmeId ? donnees.programmes.find((p) => p.id === annonce.programmeId) : undefined;

  async function rendreActif(p: Programme) {
    await definirActif(p.id);
    setAnnonce({ texte: `« ${p.nom} » est le programme actif.` });
  }

  return (
    <>
      <div className="entete">
        <span />
        <BoutonRond onClick={() => setNouveau('')} libelle="Nouveau programme"><IconePlus /></BoutonRond>
        <h1 className="titre-page">Programmes</h1>
      </div>

      {annonce && (
        <div className="message ok annonce">
          <span>{annonce.texte}</span>
          <span className="actions-annonce">
            {programmeAnnonce && !programmeAnnonce.actif && (
              <button className="lien" onClick={() => rendreActif(programmeAnnonce)}>Rendre actif</button>
            )}
            {annonce.annulable && (
              <button className="lien" onClick={async () => { await revenirAuDernierInstantane(); setAnnonce({ texte: 'Suppression annulée.' }); }}>Annuler</button>
            )}
            <button className="lien" onClick={() => setAnnonce(null)}>OK</button>
          </span>
        </div>
      )}

      {/* 1. Programme du moment */}
      <div className="entete-section">
        <h2 className="titre-section">Programme du moment</h2>
        {donnees.programmes.length > 0 && <button className="lien" onClick={() => setChanger(true)}>Changer</button>}
      </div>
      {actif ? (
        <section className="carte carte-active">
          <button className="ligne-lien" onClick={() => ouvrir({ type: 'programme', id: actif.id })}>
            <span className="corps">
              <span className="badge">Actif</span>
              <p className="titre" style={{ fontSize: 19, fontWeight: 800, marginTop: 8 }}>{actif.nom}</p>
              <p className="sous">{versionActive ? `${SOURCE[versionActive.source]} le ${dateCourte(versionActive.date)} · ${nbExos} exercices` : 'Vide'}</p>
            </span>
            <IconeChevron />
          </button>
          <div style={{ marginTop: 8 }}>
            {versionActive?.seances.map((s) => (
              <div key={s.nom} className="ligne-seance" style={{ cursor: 'default' }}>
                <span className="nom">{s.nom}</span>
                <span className="info">{s.exercices.length} exos · {totalSeries(s)} séries</span>
              </div>
            ))}
          </div>
          <div className="grille-boutons">
            <button className="bouton neutre" onClick={() => exporterProgramme(actif.id).catch(() => {})} disabled={!versionActive}>Exporter Excel</button>
            <button className="bouton neutre" onClick={() => ouvrir({ type: 'editeur', id: actif.id })}>Modifier</button>
          </div>
        </section>
      ) : (
        <section className="carte vide">
          <p className="secondaire">
            {donnees.programmes.length ? 'Aucun programme actif. Touche « Changer » pour en choisir un.' : 'Aucun programme. Importe un fichier Excel ou crée un programme avec le bouton +.'}
          </p>
        </section>
      )}

      {/* 2. Mes programmes */}
      {donnees.programmes.length > 0 && (
        <>
          <h2 className="titre-section">Mes programmes</h2>
          <div className="liste">
            {donnees.programmes.map((p) => {
              const r = resumeProgramme(p, donnees.versions);
              return (
                <Glissable key={p.id} gauche={{ libelle: 'Options', ton: 'orange', action: () => setActionsDe(p) }}>
                  <div className="ligne-programme" style={{ opacity: p.archive ? 0.7 : 1 }}>
                    <button className="ligne-lien" onClick={() => ouvrir({ type: 'programme', id: p.id })}>
                      <span className="corps">
                        <p className="titre">{p.nom}{p.actif && <span className="badge">Actif</span>}{p.archive && <span className="badge gris">Archivé</span>}</p>
                        <p className="sous">{r.seances} séance{r.seances > 1 ? 's' : ''}{r.date ? ` · version du ${dateCourte(r.date)}` : ' · vide'}</p>
                      </span>
                    </button>
                    {!p.actif && <button className="puce-action" onClick={() => rendreActif(p)}>Rendre actif</button>}
                  </div>
                </Glissable>
              );
            })}
          </div>
          <p className="secondaire petit astuce" style={{ margin: '-6px 0 14px' }}>Glisse un programme vers la gauche pour le dupliquer ou le supprimer.</p>
        </>
      )}

      {/* 3. Mes routines */}
      <h2 className="titre-section">Mes routines</h2>
      <div className="grille-routines">
        {donnees.routines.map((r) => (
          <button key={r.categorie} className="carte-routine" onClick={() => ouvrir({ type: 'routine', categorie: r.categorie })}>
            <span className="nom">{NOMS_ROUTINE[r.categorie]}</span>
            <span><span className="nombre">{r.nombre}</span> <span className="unite">exercice{r.nombre > 1 ? 's' : ''}</span></span>
          </button>
        ))}
      </div>

      {/* 4. Coach, catalogue, imports */}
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

      <button className="ajout-pointille grand" onClick={() => ouvrir({ type: 'import' })}>Importer un programme Excel</button>
      <button className="ajout-pointille grand" onClick={() => ouvrir({ type: 'importRoutine' })}>Importer une routine Excel</button>

      {changer && <ChoixProgramme onFermer={() => setChanger(false)}
        onChoisi={(_, nom) => setAnnonce({ texte: `« ${nom} » est le programme actif.` })} />}

      {actionsDe && (
        <Feuille onFermer={() => setActionsDe(null)}>
          <h2>{actionsDe.nom}</h2>
          <div className="boutons" style={{ flexDirection: 'column', marginTop: 10 }}>
            <button className="bouton secondaire" onClick={async () => {
              const p = actionsDe; setActionsDe(null);
              const id = await dupliquer(p.id);
              setAnnonce({ texte: `« ${p.nom} (copie) » ajouté.`, programmeId: id });
            }}>Dupliquer</button>
            <button className="bouton danger" onClick={() => { setASupprimer(actionsDe); setActionsDe(null); }}>Supprimer…</button>
            <button className="bouton neutre" onClick={() => setActionsDe(null)}>Annuler</button>
          </div>
        </Feuille>
      )}

      {aSupprimer && (
        <ConfirmerSuppression programme={aSupprimer} onFermer={() => setASupprimer(null)}
          onSupprime={(texte, choisir) => { setASupprimer(null); apresSuppression(texte, choisir); }} />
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
