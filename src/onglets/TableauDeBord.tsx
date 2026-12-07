import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formaterNombre } from '../domain/catalogue';
import { derniereVersion, seancesDuProgramme } from '../domain/programmes';
import { reglesEnVigueur } from '../domain/regles';
import { bilanPret } from '../domain/coach';
import { EnvoyerCoach } from '../coach/EnvoyerCoach';
import { CLE_DERNIER_ENVOI } from '../services/coach';
import {
  aSurveiller, calculerCycles, cyclesTousProgrammes, etatCible, nomsSeancesProgramme, pretsAMonter, resumeSemaine, type Alerte,
} from '../domain/tableau';
import type { Exercice, Seance } from '../domain/types';
import { calculerVolume, dimancheSoirDe, lundiDe, seancesDeLaSemaine } from '../domain/volume';
import { ORDRE_CIBLES } from '../programmes/VolumeCibles';
import { CarteSauvegarde } from '../ui/CarteSauvegarde';
import { IconeChevron } from '../ui/controles';

const JOUR = 86_400_000;
const PECS = ['pecs-haut', 'pecs-milieu', 'pecs-bas'];
const court = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '');

export function TableauDeBord({ onDemarrer, enCours, annonce, onFermerAnnonce, onOuvrirExercice, extra }: {
  onDemarrer: () => void; enCours?: Seance; annonce?: string; onFermerAnnonce: () => void;
  onOuvrirExercice: (id: string) => void; extra?: React.ReactNode;
}) {
  const [protege, setProtege] = useState<boolean | null>(null);
  const [decalage, setDecalage] = useState(0);
  const [pecsOuverts, setPecsOuverts] = useState(false);
  const [suivisOuverts, setSuivisOuverts] = useState(false);
  const [envoyer, setEnvoyer] = useState(false);
  const [annonceLocale, setAnnonceLocale] = useState<string | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtege).catch(() => setProtege(null));
  }, []);

  const d = useLiveQuery(async () => {
    const programmes = await db.programmes.toArray();
    const actif = programmes.find((p) => p.actif && !p.archive);
    const versions = await db.versionsProgramme.toArray();
    return {
      seances: await db.seances.toArray(),
      exercices: await db.exercices.toArray(),
      muscles: await db.muscles.toArray(),
      regles: await db.reglesCoach.toArray(),
      actif, versions, programmes,
      dernierEnvoi: (await db.meta.get(CLE_DERNIER_ENVOI))?.valeur as string | undefined,
      version: actif ? derniereVersion(versions, actif.id) : undefined,
    };
  }, []);

  const entete = (
    <>
      <h1 className="titre-page">Tableau de bord</h1>
      {annonce && (
        <div className="message ok annonce"><span>{annonce}</span><button className="lien" onClick={onFermerAnnonce}>OK</button></div>
      )}
      <button className="bouton-valider" style={{ margin: '0 0 14px' }} onClick={onDemarrer}>
        {enCours ? 'Reprendre la séance en cours' : 'Démarrer une séance'}
      </button>
    </>
  );
  const pied = (
    <p className="pied">
      Données stockées sur cet appareil uniquement
      {protege !== null && <> · stockage {protege ? 'protégé' : 'non protégé'}</>}
      <br />
      Version du {__DATE_VERSION__}
    </p>
  );
  if (!d) return entete;

  const maintenant = new Date();
  const jourSemaine = new Date(maintenant.getTime() + decalage * 7 * JOUR);
  const regles = reglesEnVigueur(d.regles, dimancheSoirDe(jourSemaine));
  const parId = new Map(d.exercices.map((e) => [e.id, e]));
  const semaine = seancesDeLaSemaine(d.seances.filter((s) => s.fin), jourSemaine);
  const volume = calculerVolume(semaine, parId, d.muscles, regles.coefficients);
  const resume = resumeSemaine(d.seances, jourSemaine);

  // Cycle en cours : séances faites pendant que le programme actif l'était.
  const nomsSeances = d.actif ? nomsSeancesProgramme(d.versions, d.actif.id) : [];
  const cycles = calculerCycles(nomsSeances, d.actif ? seancesDuProgramme(d.seances, d.versions, d.actif.id) : []);
  // Bilan et alertes : chaque séance compte pour le programme actif au moment où elle a été faite.
  const tousCycles = cyclesTousProgrammes(d.seances, d.versions, d.programmes);

  // Prêts à monter : exercices du programme actif (fourchette du programme) et ceux faits ces 30 derniers jours.
  const candidats = new Map<string, { exercice: Exercice; repsMax: number }>();
  for (const s of d.version?.seances ?? []) for (const l of s.exercices) {
    const ex = parId.get(l.exerciceId);
    if (ex && !candidats.has(ex.id)) candidats.set(ex.id, { exercice: ex, repsMax: l.repsMax });
  }
  for (const s of d.seances) {
    if (!s.fin || s.supprimeeLe || maintenant.getTime() - Date.parse(s.debut) > 30 * JOUR) continue;
    for (const se of s.exercices ?? []) {
      const ex = parId.get(se.exerciceId);
      if (ex && !candidats.has(ex.id)) candidats.set(ex.id, { exercice: ex, repsMax: ex.repsMax });
    }
  }
  const prets = pretsAMonter([...candidats.values()], d.seances);
  const alertes = aSurveiller({
    seances: d.seances, exercices: d.exercices, muscles: d.muscles, regles: reglesEnVigueur(d.regles, maintenant),
    cycles: tousCycles, maintenant,
  });

  const nomCible = (c: string) => (c === 'pecs' ? 'Pecs' : d.muscles.find((m) => m.id === c)?.nom ?? c);
  const suivis = d.muscles.filter((m) => m.suiviSansCible);
  const lundi = lundiDe(jourSemaine);
  const dimanche = new Date(lundi.getTime() + 6 * JOUR);
  const aucuneSeance = !d.seances.some((s) => s.fin && !s.supprimeeLe);

  return (
    <>
      {entete}
      {annonceLocale && <div className="message ok annonce"><span>{annonceLocale}</span><button className="lien" onClick={() => setAnnonceLocale(null)}>OK</button></div>}
      {bilanPret(tousCycles, d.dernierEnvoi) && (
        <section className="carte carte-bilan">
          <div>
            <h2>Bilan prêt</h2>
            <p className="secondaire petit" style={{ margin: '2px 0 0' }}>2 cycles terminés depuis le dernier envoi.</p>
          </div>
          <button className="bouton principal petit" onClick={() => setEnvoyer(true)}>Envoyer au coach</button>
        </section>
      )}
      {envoyer && <EnvoyerCoach onFermer={(t) => { setEnvoyer(false); if (t) setAnnonceLocale(t); }} />}
      {extra}

      {aucuneSeance ? (
        <section className="carte vide">
          <p className="secondaire">Les séries par muscle, les exercices prêts à monter et les points à surveiller apparaîtront ici après ta première séance.</p>
        </section>
      ) : (
        <>
          {/* Semaine */}
          <section className="carte">
            <div className="nav-semaine">
              <button aria-label="Semaine précédente" onClick={() => setDecalage(decalage - 1)}>‹</button>
              <div>
                <h2>{decalage === 0 ? 'Cette semaine' : decalage === -1 ? 'Semaine dernière' : `Semaine du ${court(lundi)}`}</h2>
                <p className="secondaire petit">{court(lundi)} → {court(dimanche)}{resume.decharge ? ' · décharge' : ''}</p>
              </div>
              <button aria-label="Semaine suivante" disabled={decalage >= 0} onClick={() => setDecalage(decalage + 1)}>›</button>
            </div>
            <div className="chiffres-semaine">
              <div><b>{resume.muscu}</b><span>muscu</span></div>
              <div><b>{resume.natationM ? `${formaterNombre(resume.natationM)} m` : resume.natation}</b><span>natation</span></div>
              <div><b>{resume.courseKm ? `${formaterNombre(resume.courseKm)} km` : resume.course}</b><span>course</span></div>
            </div>
            {decalage === 0 && d.version && nomsSeances.length > 0 && (
              <p className="secondaire petit" style={{ margin: '10px 0 0' }}>
                Cycle {cycles.termines.length + 1} de {d.actif!.nom} : {cycles.enCours.faites.length} sur {nomsSeances.length}
                {cycles.enCours.restantes.length > 0 && ` · reste ${cycles.enCours.restantes.join(', ')}`}
              </p>
            )}
          </section>

          {/* Séries par muscle */}
          <section className="carte">
            <h2>Séries par muscle</h2>
            <p className="secondaire petit" style={{ margin: '2px 0 10px' }}>Séries de travail, cible du coach · fréquence (min. {regles.frequenceMin}×)</p>
            {ORDRE_CIBLES.map((c) => {
              const v = volume.parCible[c] ?? 0;
              const cible = regles.cibles[c] ?? [0, 0];
              const etat = etatCible(v, cible);
              const echelle = Math.max(cible[1] * 1.25, v, 1);
              const freq = volume.frequenceCible[c] ?? 0;
              const ligne = (
                <>
                  <div className="barre-libelle">
                    <span>{nomCible(c)}{c === 'pecs' && <span className="chevron-mini">{pecsOuverts ? '▾' : '▸'}</span>}</span>
                    <span><b className={etat}>{formaterNombre(v)}</b> / {cible[0]}–{cible[1]}
                      <span className={`freq ${freq < regles.frequenceMin && decalage < 0 ? 'faible' : ''}`}> · {freq}×</span></span>
                  </div>
                  <div className="barre">
                    <div className="zone" style={{ left: `${(cible[0] / echelle) * 100}%`, width: `${((cible[1] - cible[0]) / echelle) * 100}%` }} />
                    <div className={`rempli ${etat}`} style={{ width: `${(v / echelle) * 100}%` }} />
                  </div>
                </>
              );
              return c === 'pecs' ? (
                <div key={c}>
                  <button className="ligne-barre cliquable" aria-expanded={pecsOuverts} onClick={() => setPecsOuverts(!pecsOuverts)}>{ligne}</button>
                  {pecsOuverts && (
                    <div className="detail-pecs">
                      {PECS.map((m) => (
                        <span key={m}>{d.muscles.find((x) => x.id === m)?.nom} <b>{formaterNombre(volume.parMuscle[m] ?? 0)}</b></span>
                      ))}
                      <p className="secondaire petit" style={{ margin: '4px 0 0' }}>Une série compte au plus 1 dans la cible Pecs.</p>
                    </div>
                  )}
                </div>
              ) : <div key={c} className="ligne-barre">{ligne}</div>;
            })}

            <button className="ligne-lien" style={{ marginTop: 8, borderTop: '1px solid #f0f1f5' }} aria-expanded={suivisOuverts}
              onClick={() => setSuivisOuverts(!suivisOuverts)}>
              <span className="corps"><p className="titre" style={{ fontSize: 15 }}>Muscles suivis</p>
                <p className="sous">Sans cible · {suivis.filter((m) => volume.parMuscle[m.id]).length} sur {suivis.length} travaillés</p></span>
              <span style={{ transform: suivisOuverts ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }}><IconeChevron /></span>
            </button>
            {suivisOuverts && (
              <div className="volume-cibles">
                {suivis.map((m) => (
                  <div key={m.id} className="ligne-volume"><span>{m.nom}</span><b style={{ color: 'var(--texte)' }}>{formaterNombre(volume.parMuscle[m.id] ?? 0)}</b></div>
                ))}
              </div>
            )}
          </section>

          {/* Prêt à monter */}
          <section className="carte">
            <h2>Prêt à monter</h2>
            {prets.length === 0 ? (
              <p className="secondaire petit" style={{ margin: '4px 0 0' }}>Aucun exercice pour l'instant : il faut toutes les séries de travail au maximum de la fourchette.</p>
            ) : prets.map((p) => (
              <button key={p.exercice.id} className="ligne-lien ligne-pret" onClick={() => onOuvrirExercice(p.exercice.id)}>
                <span className="corps"><p className="titre" style={{ fontSize: 15 }}>{p.exercice.nom}</p></span>
                <span className="charge">{formaterNombre(p.charge)} → <b>{formaterNombre(p.nouvelleCharge)} kg</b></span>
              </button>
            ))}
          </section>

          {/* À surveiller */}
          <section className="carte">
            <h2>À surveiller</h2>
            {alertes.length === 0 ? (
              <p className="message ok" style={{ margin: '8px 0 0' }}>Rien à signaler.</p>
            ) : alertes.map((a, i) => <LigneAlerte key={i} alerte={a} onOuvrir={onOuvrirExercice} />)}
          </section>
        </>
      )}

      <CarteSauvegarde />
      {pied}
    </>
  );
}

function LigneAlerte({ alerte, onOuvrir }: { alerte: Alerte; onOuvrir: (id: string) => void }) {
  const contenu = (
    <span className="corps">
      <p className="titre" style={{ fontSize: 15 }}>{alerte.texte}</p>
      {alerte.detail && <p className="sous">{alerte.detail}</p>}
    </span>
  );
  return alerte.exerciceId ? (
    <button className="ligne-lien ligne-alerte" onClick={() => onOuvrir(alerte.exerciceId!)}>
      <span className="point" />{contenu}<IconeChevron />
    </button>
  ) : <div className="ligne-lien ligne-alerte"><span className="point" />{contenu}</div>;
}
