import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FicheExercice } from '../catalogue/FicheExercice';
import { formaterDuree, formaterNombre, musclePrincipal, suggestionsRemplacement } from '../domain/catalogue';
import { historiqueExercice, pretAMonter } from '../domain/progression';
import {
  ajouterSerie, calculerRangs, preRemplir, serieDepuisSaisie, texteDuree, texteOrdre, texteSerie, type Saisie,
} from '../domain/seance';
import { coupler, decoupler, partenaire, remplacerDansSuperset, suiteSuperset, supersetActif } from '../domain/superset';
import type { Exercice, ExerciceProgramme, Seance, SeanceExercice } from '../domain/types';
import { resumeLigne } from '../programmes/format';
import { texteCharge } from '../domain/poids';
import { debloquerSon, garderEcranAllume, sonValidation } from '../services/appareil';
import { lancerRepos } from '../services/chrono';
import { CLE_POSITION } from '../services/seance';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Feuille } from '../ui/Feuille';
import { Glissable } from '../ui/Glissable';
import { useMinutesEcoulees } from '../ui/dureeSeance';
import { Compteur, IconeCroix, Segments } from '../ui/controles';
import { ChampGros } from './ChampGros';
import { ChampPoids } from './ChampPoids';
import { RecapSeance } from './RecapSeance';

type FeuilleOuverte =
  | { type: 'tous' } | { type: 'remplacer' } | { type: 'ajouter' } | { type: 'superset' }
  | { type: 'creer'; pour: 'remplacer' | 'ajouter' | 'superset' }
  | { type: 'modifier' } | { type: 'note' } | { type: 'gene' } | { type: 'rang' } | { type: 'serie'; i: number } | { type: 'recap' };

const ZONES = [
  { valeur: 'epaule' as const, libelle: 'Épaule' }, { valeur: 'coude' as const, libelle: 'Coude' },
  { valeur: 'poignet' as const, libelle: 'Poignet' }, { valeur: 'genou' as const, libelle: 'Genou' },
  { valeur: 'dos' as const, libelle: 'Dos' },
];

/**
 * Écran de séance. Il reste monté (caché) quand on revient aux onglets : la séance reste en cours,
 * avec l'exercice affiché et la saisie en cours. Seuls « Terminer » et « Abandonner » la finissent.
 */
export function EcranSeance({ seanceId, onQuitter, onRetour }: {
  seanceId: string; onQuitter: (annonce?: string) => void; onRetour: () => void;
}) {
  const seance = useLiveQuery(() => db.seances.get(seanceId), [seanceId]);
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const toutes = useLiveQuery(() => db.seances.toArray(), []);
  const version = useLiveQuery(
    async () => (seance?.versionProgrammeId ? (await db.versionsProgramme.get(seance.versionProgrammeId)) ?? null : null),
    [seance?.versionProgrammeId],
  );
  const [index, setIndexBrut] = useState<number | null>(null);
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [feuille, setFeuille] = useState<FeuilleOuverte | null>(null);
  const defilement = useRef(0);
  const toucher = useRef<{ x: number; y: number } | null>(null);
  const appui = useRef<{ timer: number; long: boolean } | null>(null);

  useEffect(() => {
    garderEcranAllume(true);
    return () => garderEcranAllume(false);
  }, []);

  useEffect(() => {
    if (index !== null) return;
    db.meta.get(CLE_POSITION).then((m) => {
      const p = m?.valeur as { id: string; index: number } | undefined;
      setIndexBrut(p?.id === seanceId ? p.index : 0);
    });
  }, [index, seanceId]);

  const setIndex = useCallback((i: number) => {
    setIndexBrut(i);
    setSaisie(null);
    void db.meta.put({ cle: CLE_POSITION, valeur: { id: seanceId, index: i } });
    scrollTo(0, 0);
  }, [seanceId]);

  const parId = useMemo(() => new Map((exercices ?? []).map((e): [string, Exercice] => [e.id, e])), [exercices]);

  useEffect(() => {
    if (seance?.fin) onQuitter();
  }, [seance?.fin, onQuitter]);

  const minutesSeance = useMinutesEcoulees(seance?.debut);

  if (!seance || !exercices || !muscles || !toutes || version === undefined || index === null) return null;

  const liste = seance.exercices ?? [];
  const i = Math.min(index, Math.max(0, liste.length - 1));
  const se: SeanceExercice | undefined = liste[i];
  const ex = se ? parId.get(se.exerciceId) : undefined;
  const lignesSeance = version?.seances.find((s) => s.nom === seance.nomSeance)?.exercices ?? [];
  const ligneDe = (x: SeanceExercice): ExerciceProgramme | undefined =>
    lignesSeance.find((l) => l.exerciceId === (x.remplaceExerciceId ?? x.exerciceId)) ??
    lignesSeance.find((l) => l.ordre === x.rangPrevu);
  const ligneBrute = se ? ligneDe(se) : undefined;
  // Pour un exercice de remplacement, le poids cible du programme ne s'applique pas.
  const ligne = ligneBrute && se?.remplaceExerciceId ? { ...ligneBrute, poidsCible: undefined } : ligneBrute;
  const passages = ex ? historiqueExercice(toutes, ex, seance.id) : [];
  const repsMax = ligne?.repsMax ?? ex?.repsMax ?? 12;
  const pret = ex ? pretAMonter(passages, ex, repsMax) : undefined;
  const valeurs = saisie ?? (ex ? preRemplir(ex, se, passages, ligne) : null);
  const prevues = ligne?.series;
  const nbTravail = se ? se.series.filter((s) => !s.echauffement).length : 0;
  const faites = (x: SeanceExercice) => x.series.filter((s) => !s.echauffement).length;
  /** Toutes les séries prévues sont faites ; jamais vrai pour un exercice hors programme (pas de nombre prévu). */
  const estFini = (x: SeanceExercice) => faites(x) >= (ligneDe(x)?.series ?? Infinity);
  const couplage = se ? supersetActif(seance, se.exerciceId) : undefined;
  const nomExercice = (id: string) => parId.get(id)?.nom ?? id;
  const nomMuscle = (id: string) => muscles.find((m) => m.id === id)?.nom ?? id;

  async function enregistrer(s: Seance) { await db.seances.put(s); }
  const majExercice = (partiel: Partial<SeanceExercice>) =>
    enregistrer({ ...seance!, exercices: liste.map((e, j) => (j === i ? { ...e, ...partiel } : e)) });

  async function valider() {
    if (!ex || !se || !valeurs) return;
    debloquerSon();
    sonValidation();
    const maintenant = new Date();
    const apres = ajouterSerie(seance!, i, serieDepuisSaisie(valeurs, ex, maintenant));
    const repos = ligne?.reposSec ?? ex.reposSec;
    // Superset improvisé : il passe avant ceux du programme.
    const exs = apres.exercices ?? [];
    const suite = suiteSuperset(apres, ex.id, (id) => exs.filter((x) => x.exerciceId === id).every(estFini));
    await enregistrer(suite?.seance ?? apres);
    setSaisie(null);
    if (suite) {
      if (suite.repos && repos > 0) await lancerRepos(repos, maintenant.getTime());
      if (suite.versId !== ex.id) {
        const aFaire = exs.findIndex((x) => x.exerciceId === suite.versId && !estFini(x));
        setIndex(aFaire >= 0 ? aFaire : exs.findIndex((x) => x.exerciceId === suite.versId));
      }
      return;
    }
    const suivant = liste[i + 1];
    if (ligne?.supersetAvecSuivant && suivant && !supersetActif(seance!, suivant.exerciceId)) { setIndex(i + 1); return; }
    if (repos > 0) await lancerRepos(repos, maintenant.getTime());
    const precedent = liste[i - 1];
    const lignePrec = precedent ? ligneDe(precedent) : undefined;
    if (lignePrec?.supersetAvecSuivant && !supersetActif(seance!, precedent.exerciceId) && precedent.series.filter((s) => !s.echauffement).length < lignePrec.series) setIndex(i - 1);
  }

  async function modifierSerie(n: number, action: 'dupliquer' | 'echauffement' | 'supprimer') {
    if (!se) return;
    let series = [...se.series];
    if (action === 'dupliquer') series.splice(n + 1, 0, { ...series[n], ts: new Date().toISOString() });
    if (action === 'echauffement') series[n] = { ...series[n], echauffement: !series[n].echauffement };
    if (action === 'supprimer') series = series.filter((_, j) => j !== n);
    const exs = liste.map((e, j) => (j === i ? { ...e, series } : e));
    await enregistrer({ ...seance!, exercices: calculerRangs(exs) });
    setFeuille(null);
  }

  async function remplacerPar(id: string) {
    if (!se) return;
    const nouveau: SeanceExercice = { exerciceId: id, rangPrevu: se.rangPrevu, rangReel: 0, series: [], remplaceExerciceId: se.remplaceExerciceId ?? se.exerciceId };
    const exs = se.series.length ? [...liste.slice(0, i + 1), nouveau, ...liste.slice(i + 1)] : liste.map((e, j) => (j === i ? nouveau : e));
    await enregistrer(remplacerDansSuperset({ ...seance!, exercices: exs }, se.exerciceId, id));
    setFeuille(null);
    setIndex(se.series.length ? i + 1 : i);
  }

  async function mettreEnSuperset(id: string) {
    if (!se) return;
    await enregistrer(coupler(seance!, se.exerciceId, id));
    setFeuille(null);
  }

  async function ajouter(id: string) {
    await enregistrer({ ...seance!, exercices: [...liste, { exerciceId: id, rangReel: 0, series: [] }] });
    setFeuille(null);
    setIndex(liste.length);
  }

  function debutGlisse(e: React.TouchEvent) { toucher.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }
  function finGlisse(e: React.TouchEvent) {
    const d = toucher.current; toucher.current = null;
    if (!d) return;
    const dx = e.changedTouches[0].clientX - d.x;
    const dy = e.changedTouches[0].clientY - d.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    if (dx < 0 && i < liste.length - 1) setIndex(i + 1);
    if (dx > 0 && i > 0) setIndex(i - 1);
  }

  function appuiDebut(n: number) {
    const etat = { timer: 0, long: false };
    etat.timer = window.setTimeout(() => { etat.long = true; void modifierSerie(n, 'echauffement'); }, 550);
    appui.current = etat;
  }
  function appuiFin(n: number) {
    const etat = appui.current; appui.current = null;
    if (!etat) return;
    clearTimeout(etat.timer);
    if (!etat.long) setFeuille({ type: 'serie', i: n });
  }

  // Fiche de l'exercice par-dessus la séance : au retour, on revient exactement où on était.
  function ouvrirFiche() { defilement.current = scrollY; setFeuille({ type: 'modifier' }); scrollTo(0, 0); }
  function fermerFiche() { setFeuille(null); requestAnimationFrame(() => scrollTo(0, defilement.current)); }

  if (feuille?.type === 'modifier' && ex) {
    return (
      <main className="app">
        <FicheExercice id={ex.id} onFermer={fermerFiche} onSupprime={fermerFiche} />
      </main>
    );
  }

  if (feuille?.type === 'creer') {
    return (
      <main className="app">
        <FicheExercice onFermer={() => setFeuille(null)} onSupprime={() => setFeuille(null)}
          onCree={(id) => ({ remplacer: remplacerPar, ajouter, superset: mettreEnSuperset })[feuille.pour](id)} />
      </main>
    );
  }

  const muscuSeulement = exercices.filter((e) => e.categorie === 'muscu');
  const principal = ex ? musclePrincipal(ex) : undefined;
  const cibleDe = (id?: string) => muscles.find((m) => m.id === id)?.groupeCible ?? id;
  const suggestions = ex ? suggestionsRemplacement(ex, muscuSeulement, cibleDe) : [];
  // Superset : ni l'exercice affiché, ni un exercice déjà couplé ou terminé.
  const exclusSuperset = liste.filter((x) => x === se || estFini(x) || supersetActif(seance, x.exerciceId)).map((x) => x.exerciceId);
  const ordre = se ? texteOrdre(se) : undefined;
  const derniere = passages.at(-1);

  return (
    <main className="app seance">
      <button className="retour retour-seance" onClick={onRetour} aria-label="Retour aux onglets, la séance reste en cours">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        Onglets
      </button>
      <div className="seance-entete">
        <div>
          <h1>{seance.nomSeance ?? 'Séance'}{seance.decharge && <span className="badge gris" style={{ marginLeft: 8, verticalAlign: 4 }}>Décharge</span>}</h1>
          <div className="sous-titre-seance">
            <span className="duree-seance">{texteDuree(minutesSeance)}</span>
            {liste.length > 0 && <>{' · '}<button className="voir" onClick={() => setFeuille({ type: 'tous' })}>Exo {i + 1} sur {liste.length} · voir tout</button></>}
          </div>
        </div>
        <button className="bouton neutre petit fond-blanc" onClick={() => setFeuille({ type: 'recap' })}>Terminer</button>
      </div>

      {!se || !ex ? (
        <section className="carte vide">
          <p className="secondaire">{se ? 'Cet exercice n’existe plus dans le catalogue.' : 'Ajoute un premier exercice.'}</p>
          <div className="boutons" style={{ marginTop: 12 }}>
            <button className="bouton principal" onClick={() => setFeuille({ type: 'ajouter' })}>Ajouter un exercice</button>
          </div>
        </section>
      ) : (
        <section className="carte carte-exo" onTouchStart={debutGlisse} onTouchEnd={finGlisse}>
          <h2>{ex.nom}</h2>
          <p className="muscles">{ex.muscles.filter((m) => m.niveau === 'principal' || m.niveau === 'secondaire').map((m) => nomMuscle(m.muscleId)).join(' · ')}
            {se.remplaceExerciceId && ` · remplace ${parId.get(se.remplaceExerciceId)?.nom ?? ''}`}</p>
          {couplage && <p className="superset-seance">En superset avec {nomExercice(partenaire(couplage, ex.id))}</p>}
          <div className="actions-exo">
            <button className="puce-action" onClick={() => setFeuille({ type: 'remplacer' })}>Remplacer</button>
            {couplage
              ? <button className="puce-action" onClick={() => enregistrer(decoupler(seance, ex.id))}>Découpler</button>
              : !estFini(se) && <button className="puce-action" onClick={() => setFeuille({ type: 'superset' })}>Superset avec…</button>}
            <button className="puce-action" onClick={ouvrirFiche}>Modifier l'exercice</button>
            <button className="puce-action" onClick={() => setFeuille({ type: 'note' })}>{se.note ? 'Note ✓' : 'Note'}</button>
            <button className={`puce-action ${se.gene ? 'orange' : ''}`} onClick={() => setFeuille({ type: 'gene' })}>
              {se.gene ? `Gêne ${ZONES.find((z) => z.valeur === se.gene!.zone)?.libelle.toLowerCase()} ${se.gene.intensite}/3` : 'Gêne'}
            </button>
            {ordre && <button className="puce-action orange" onClick={() => setFeuille({ type: 'rang' })}>{ordre}</button>}
            {pret && <span className="puce-action vert" style={{ display: 'inline-flex', alignItems: 'center' }}>Prêt à monter → {formaterNombre(pret.nouvelleCharge)} kg</span>}
          </div>
          <p className="info-exo">
            <span>Cible </span>
            <b>{ligne ? resumeLigne(ligne) : `${ex.repsMin}–${ex.repsMax} reps · ${formaterDuree(ex.reposSec)}`}</b>
            {ex.note && <><br /><span>Réglage </span>{ex.note}</>}
            {ligne?.note && <><br /><span>Coach </span>{ligne.note}</>}
            {se.note && <><br /><span>Note </span>{se.note}</>}
            <br /><span>La dernière fois </span>
            {derniere ? derniere.se.series.filter((s) => !s.echauffement).map(texteSerie).join(' · ') : '—'}
          </p>

          <div style={{ marginTop: 10 }}>
            {se.series.map((s, n) => (
              <Glissable key={`${n}-${s.ts}`}
                onDebut={() => { if (appui.current) { clearTimeout(appui.current.timer); appui.current = null; } }}
                droite={{ libelle: 'Dupliquer', ton: 'vert', action: () => void modifierSerie(n, 'dupliquer') }}
                gauche={{ libelle: 'Supprimer', ton: 'orange', action: () => void modifierSerie(n, 'supprimer') }}>
                <button className={`ligne-serie ${s.echauffement ? 'echauff' : ''}`}
                  onPointerDown={() => appuiDebut(n)} onPointerUp={() => appuiFin(n)}
                  onPointerLeave={() => { if (appui.current) { clearTimeout(appui.current.timer); appui.current = null; } }}
                  onPointerCancel={() => { if (appui.current) { clearTimeout(appui.current.timer); appui.current = null; } }}
                  onContextMenu={(e) => e.preventDefault()}>
                  <span className="num">{s.echauffement ? 'Échauff.' : `Série ${se.series.slice(0, n + 1).filter((x) => !x.echauffement).length}`}</span>
                  <b>{ex.typeCharge === 'assiste' ? `${texteCharge(s.poids, 'assiste')} × ${texteSerie(s).split('×')[1]}` : texteSerie(s).replace('×', ' kg × ')}</b>
                </button>
              </Glissable>
            ))}
            {se.series.length > 0 && se.series.length < 3 && (
              <p className="secondaire petit astuce">Glisse une série à droite pour la dupliquer, à gauche pour la supprimer · appui long : échauffement</p>
            )}
          </div>

          {valeurs && (
            <>
              <p className="prochaine">Série {nbTravail + 1}{prevues && nbTravail >= prevues ? ' · en plus' : prevues ? ` sur ${prevues}` : ''}</p>
              <ChampPoids ex={ex} valeur={valeurs.poids} onChange={(poids) => setSaisie({ ...valeurs, poids })} />
              {ex.unilateral ? (
                <>
                  <ChampGros libelle="Gauche" entier valeur={valeurs.repsG} pas={1} min={0} onChange={(repsG) => setSaisie({ ...valeurs, repsG })} />
                  <ChampGros libelle="Droite" entier valeur={valeurs.repsD} pas={1} min={0} onChange={(repsD) => setSaisie({ ...valeurs, repsD })} />
                </>
              ) : (
                <ChampGros libelle="Reps" entier valeur={valeurs.reps} pas={1} min={0} onChange={(reps) => setSaisie({ ...valeurs, reps })} />
              )}
              <button className="bouton-valider" onClick={valider}>Valider la série</button>
            </>
          )}
        </section>
      )}

      <nav className="nav-seance">
        <div className="nav-seance-inner">
          <button onClick={() => i > 0 && setIndex(i - 1)} disabled={i === 0} style={{ textAlign: 'left' }}>
            {i > 0 ? `‹ ${parId.get(liste[i - 1].exerciceId)?.nom ?? ''}` : ''}
          </button>
          {/* La pastille du chrono se place ici, au centre de la barre. */}
          <span className="place-chrono" aria-hidden="true" />
          <button onClick={() => i < liste.length - 1 && setIndex(i + 1)} disabled={i >= liste.length - 1} style={{ textAlign: 'right' }}>
            {i < liste.length - 1 ? `${parId.get(liste[i + 1].exerciceId)?.nom ?? ''} ›` : ''}
          </button>
        </div>
      </nav>

      {feuille?.type === 'tous' && (
        <Feuille onFermer={() => setFeuille(null)}>
          <div className="entete-feuille">
            <h2>Tous les exos</h2>
            <button className="fermer" onClick={() => setFeuille(null)} aria-label="Fermer"><IconeCroix /></button>
          </div>
          <p className="secondaire petit">Touche un exo pour y aller, même plus loin dans la liste.</p>
          <div className="defile" style={{ marginTop: 8 }}>
            {liste.map((x, j) => {
              const l = ligneDe(x);
              const nb = faites(x);
              const etat = estFini(x) ? 'fait' : nb > 0 ? 'encours' : '';
              const paire = supersetActif(seance, x.exerciceId);
              return (
                <button key={j} className={`ligne-tous ${j === i ? 'actuel' : ''}`} onClick={() => { setIndex(j); setFeuille(null); }}>
                  <span className={`marque ${etat}`}>{etat === 'fait' ? '✓' : j + 1}</span>
                  <span>
                    <span className="nom">{parId.get(x.exerciceId)?.nom ?? x.exerciceId}</span>
                    <span className="info">{nb}{l ? ` / ${l.series}` : ''} série{nb > 1 ? 's' : ''}{paire ? ` · superset avec ${nomExercice(partenaire(paire, x.exerciceId))}` : l?.supersetAvecSuivant ? ' · superset avec le suivant' : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <button className="ajout-pointille" onClick={() => setFeuille({ type: 'ajouter' })}>+ Ajouter un exercice</button>
        </Feuille>
      )}

      {feuille?.type === 'remplacer' && ex && (
        <ChoixExercice titre={`Remplacer ${ex.nom}`} exercices={muscuSeulement} exclus={[ex.id]}
          suggestions={suggestions} texteSuggestions={`Même zone (${principal ? nomMuscle(principal) : ''}) d'abord`}
          onChoisir={remplacerPar} onFermer={() => setFeuille(null)} onCreer={() => setFeuille({ type: 'creer', pour: 'remplacer' })} />
      )}
      {feuille?.type === 'superset' && ex && (
        <ChoixExercice titre="Superset avec…" exercices={muscuSeulement} exclus={exclusSuperset}
          suggestions={[...new Set(liste.map((x) => x.exerciceId))]} texteSuggestions="Dans la séance"
          onChoisir={mettreEnSuperset} onFermer={() => setFeuille(null)} onCreer={() => setFeuille({ type: 'creer', pour: 'superset' })} />
      )}
      {feuille?.type === 'ajouter' && (
        <ChoixExercice titre="Ajouter un exercice" exercices={muscuSeulement}
          onChoisir={ajouter} onFermer={() => setFeuille(null)} onCreer={() => setFeuille({ type: 'creer', pour: 'ajouter' })} />
      )}

      {feuille?.type === 'serie' && se?.series[feuille.i] && (
        <Feuille onFermer={() => setFeuille(null)}>
          <h2>{texteSerie(se.series[feuille.i]).replace('×', ' kg × ')}</h2>
          <p className="secondaire petit">Astuce : un appui long sur une série la marque comme échauffement.</p>
          <div className="grille-boutons">
            <button className="bouton neutre" onClick={() => modifierSerie(feuille.i, 'dupliquer')}>Dupliquer</button>
            <button className="bouton neutre" onClick={() => modifierSerie(feuille.i, 'echauffement')}>
              {se.series[feuille.i].echauffement ? 'Série de travail' : 'Échauffement'}
            </button>
            <button className="bouton neutre" style={{ color: 'var(--orange-texte)' }} onClick={() => modifierSerie(feuille.i, 'supprimer')}>Supprimer</button>
            <button className="bouton principal" onClick={() => setFeuille(null)}>OK</button>
          </div>
        </Feuille>
      )}

      {feuille?.type === 'note' && se && (
        <Feuille onFermer={() => setFeuille(null)}>
          <h2>Note</h2>
          <textarea className="champ-ligne" style={{ height: 96, paddingTop: 10 }} defaultValue={se.note ?? ''} autoFocus
            placeholder="Ex. réglage siège 4" id="note-exo" />
          <div className="boutons" style={{ marginTop: 12 }}>
            <button className="bouton neutre" onClick={() => setFeuille(null)}>Annuler</button>
            <button className="bouton principal" onClick={async () => {
              const v = (document.getElementById('note-exo') as HTMLTextAreaElement).value.trim();
              await majExercice({ note: v || undefined }); setFeuille(null);
            }}>OK</button>
          </div>
        </Feuille>
      )}

      {feuille?.type === 'gene' && se && (
        <Feuille onFermer={() => setFeuille(null)}>
          <h2>Gêne</h2>
          <p className="etiquette-champ" style={{ marginTop: 12 }}>Zone</p>
          <Segments colonnes={5} valeur={se.gene?.zone ?? ('' as never)} options={ZONES}
            onChange={(zone) => majExercice({ gene: { zone, intensite: se.gene?.intensite ?? 1 } })} />
          <p className="etiquette-champ" style={{ marginTop: 12 }}>Intensité</p>
          <Segments valeur={String(se.gene?.intensite ?? '') as '1' | '2' | '3'}
            options={[{ valeur: '1', libelle: '1 · légère' }, { valeur: '2', libelle: '2' }, { valeur: '3', libelle: '3 · forte' }]}
            onChange={(n) => majExercice({ gene: { zone: se.gene?.zone ?? 'epaule', intensite: Number(n) as 1 | 2 | 3 } })} />
          <div className="boutons" style={{ marginTop: 16 }}>
            {se.gene && <button className="bouton neutre" onClick={async () => { await majExercice({ gene: undefined }); setFeuille(null); }}>Retirer</button>}
            <button className="bouton principal" onClick={() => setFeuille(null)}>OK</button>
          </div>
        </Feuille>
      )}

      {feuille?.type === 'rang' && se && (
        <Feuille onFermer={() => setFeuille(null)}>
          <h2>Rang réel</h2>
          <p className="secondaire">Déduit de l'heure de la première série. Corrige-le si besoin.</p>
          <div className="ligne-champ" style={{ borderTop: 'none' }}>
            <span>Fait en</span>
            <Compteur libelle="Rang" valeur={se.rangReel || 1} pas={1} min={1} max={liste.length}
              onChange={(n) => majExercice({ rangReel: n })} />
          </div>
          <div className="boutons" style={{ marginTop: 10 }}><button className="bouton principal" onClick={() => setFeuille(null)}>OK</button></div>
        </Feuille>
      )}

      {feuille?.type === 'recap' && (
        <RecapSeance seance={seance} exercices={parId} muscles={muscles} toutes={toutes}
          onFermer={() => setFeuille(null)} onTermine={onQuitter} />
      )}
    </main>
  );
}
