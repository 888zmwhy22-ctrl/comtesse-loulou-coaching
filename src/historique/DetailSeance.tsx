import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formaterNombre } from '../domain/catalogue';
import { nomProgrammeDeSeance } from '../domain/programmes';
import {
  decalerSeance, estMuscu, heureSerieAjoutee, modifierSerie, resumeSeance, retirerExercice, titreSeance,
} from '../domain/historique';
import { texteOrdre, texteSerie, ajouterSerie } from '../domain/seance';
import type { Seance, SeanceExercice, Serie } from '../domain/types';
import { seriesDeTravail } from '../domain/volume';
import { ChampGros } from '../seance/ChampGros';
import { ChampPoids } from '../seance/ChampPoids';
import { enregistrerSeance, mettreALaCorbeille } from '../services/historique';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Feuille } from '../ui/Feuille';
import { EnTete, Interrupteur } from '../ui/controles';
import { ZONES_GENE, dateLongue, depuisChampDate, heure, versChampDate } from './format';

type Edition = { iEx: number; iSerie: number | null; serie: Serie };

export function DetailSeance({ id, onRetour, onSupprimee, onModifierActivite, editer }: {
  id: string; onRetour: () => void; onSupprimee: (texte: string) => void; editer?: boolean;
  onModifierActivite: (s: Seance) => void;
}) {
  const seance = useLiveQuery(() => db.seances.get(id), [id]);
  const exercices = useLiveQuery(() => db.exercices.toArray(), []);
  const nomProgramme = useLiveQuery(async () => {
    const s = await db.seances.get(id);
    return s ? nomProgrammeDeSeance(s, await db.versionsProgramme.toArray(), await db.programmes.toArray()) ?? '' : '';
  }, [id]);
  const [brouillon, setBrouillon] = useState<Seance | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [ajout, setAjout] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [editionDemandee, setEditionDemandee] = useState(!!editer);

  if (seance === undefined || !exercices) return null;
  if (!seance) {
    return (
      <>
        <EnTete titre="Séance" onRetour={onRetour} retourLibelle="Historique" />
        <section className="carte vide"><p className="secondaire">Cette séance n'existe plus.</p></section>
      </>
    );
  }
  if (editionDemandee && !brouillon && (estMuscu(seance) || seance.type === 'routine')) {
    setEditionDemandee(false);
    setBrouillon(structuredClone(seance));
    return null;
  }
  const parId = new Map(exercices.map((e) => [e.id, e]));
  const s = brouillon ?? seance;
  const modifiable = estMuscu(seance) || seance.type === 'routine';

  function commencer() {
    if (seance!.type === 'natation' || seance!.type === 'course') onModifierActivite(seance!);
    else setBrouillon(structuredClone(seance!));
  }
  async function enregistrer() {
    if (brouillon) await enregistrerSeance(brouillon);
    setBrouillon(null);
  }
  async function supprimer() {
    await mettreALaCorbeille(seance!.id);
    onSupprimee('Séance supprimée. Elle reste 30 jours dans « Supprimées récemment ».');
  }
  const maj = (patch: Partial<Seance>) => setBrouillon((b) => (b ? { ...b, ...patch } : b));
  const majExo = (i: number, patch: Partial<SeanceExercice>) =>
    setBrouillon((b) => (b ? { ...b, exercices: b.exercices!.map((e, j) => (j === i ? { ...e, ...patch } : e)) } : b));

  function validerEdition() {
    if (!edition || !brouillon) return;
    const { iEx, iSerie, serie } = edition;
    setBrouillon(iSerie === null ? ajouterSerie(brouillon, iEx, serie) : modifierSerie(brouillon, iEx, iSerie, serie));
    setEdition(null);
  }
  function nouvelleSerie(iEx: number) {
    const ex = parId.get(s.exercices![iEx].exerciceId);
    const derniere = s.exercices![iEx].series.at(-1);
    const ts = heureSerieAjoutee(s, iEx).toISOString();
    const serie: Serie = derniere ? { ...derniere, ts, echauffement: false }
      : ex?.unilateral ? { ts, poids: 0, repsG: ex.repsMin, repsD: ex.repsMin, echauffement: false }
        : { ts, poids: 0, reps: ex?.repsMin ?? 10, echauffement: false };
    setEdition({ iEx, iSerie: null, serie });
  }

  const exos = (s.exercices ?? []).map((se, i) => ({ se, i }))
    .filter(({ se }) => brouillon || se.series.length > 0 || s.type === 'routine')
    .sort((a, b) => (a.se.rangReel || 99) - (b.se.rangReel || 99) || a.i - b.i);
  const exEdition = edition ? parId.get(s.exercices![edition.iEx].exerciceId) : undefined;

  return (
    <>
      <EnTete titre={titreSeance(s)} onRetour={brouillon ? () => setBrouillon(null) : onRetour}
        retourLibelle={brouillon ? 'Annuler' : 'Historique'}
        action={brouillon
          ? <button className="bouton principal petit" onClick={enregistrer}>Enregistrer</button>
          : <button className="bouton neutre petit fond-blanc" onClick={commencer}>Modifier</button>} />

      <p className="secondaire majuscule" style={{ margin: '-6px 4px 12px' }}>
        {dateLongue(s.debut)} · {heure(s.debut)}
      </p>

      {brouillon ? (
        <section className="champ-carte">
          <div className="ligne-champ" style={{ borderTop: 'none' }}>
            <span>Date et heure</span>
            <input type="datetime-local" className="champ-texte" value={versChampDate(s.debut)}
              onChange={(e) => { const d = depuisChampDate(e.target.value); if (d) setBrouillon(decalerSeance(s, d)); }} />
          </div>
          {estMuscu(s) && (
            <>
              <div className="ligne-champ"><span>Forme du jour</span>
                <div className="notes-forme" style={{ flex: 1, maxWidth: 230, margin: '6px 0' }}>
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button key={n} className={s.forme === n ? 'actif' : ''} style={{ minHeight: 40 }}
                      onClick={() => maj({ forme: s.forme === n ? undefined : n })}>{n}</button>
                  ))}
                </div>
              </div>
              <Interrupteur libelle="Séance de décharge" actif={s.decharge} onChange={(decharge) => maj({ decharge })} />
            </>
          )}
          <p className="etiquette-champ" style={{ marginTop: 10 }}>Note</p>
          <textarea className="champ-note" value={s.note ?? ''} placeholder="Aucune note"
            onChange={(e) => maj({ note: e.target.value || undefined })} />
        </section>
      ) : (
        <section className="carte">
          {nomProgramme && <p className="secondaire petit" style={{ margin: '0 0 2px' }}>Programme {nomProgramme}</p>}
          <p style={{ margin: 0, fontWeight: 700 }}>{resumeSeance(s)}</p>
          {(s.forme || s.decharge) && (
            <p className="secondaire petit" style={{ margin: '4px 0 0' }}>
              {[s.forme ? `Forme ${s.forme}/5` : '', s.decharge ? 'Séance de décharge' : ''].filter(Boolean).join(' · ')}
            </p>
          )}
          {s.note && <p style={{ margin: '8px 0 0', fontSize: 15 }}>{s.note}</p>}
          {s.type === 'natation' && s.natation && (
            <div style={{ marginTop: 8 }}>
              {s.natation.lignes.map((l, i) => (
                <div key={i} className="ligne-champ">
                  <span>{l.nage}{l.equipement !== 'Aucun' ? ` · ${l.equipement}` : ''}</span>
                  <b>{formaterNombre(l.distanceM)} m{l.dureeSec ? ` · ${Math.round(l.dureeSec / 60)} min` : ''}</b>
                </div>
              ))}
              {s.natation.effort && <p className="secondaire petit">Effort ressenti {s.natation.effort}/10</p>}
            </div>
          )}
        </section>
      )}

      {exos.map(({ se, i }) => {
        const ex = parId.get(se.exerciceId);
        const ordre = texteOrdre(se);
        return (
          <section key={i} className="carte">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <h2 style={{ fontSize: 17, margin: 0 }}>{ex?.nom ?? 'Exercice supprimé'}</h2>
              {brouillon && (
                <button className="lien" style={{ color: 'var(--orange-texte)' }}
                  onClick={() => setBrouillon(retirerExercice(s, i))}>Retirer</button>
              )}
            </div>
            <div className="puces" style={{ marginTop: 4 }}>
              {se.remplaceExerciceId && <span className="etiquette">remplace {parId.get(se.remplaceExerciceId)?.nom ?? '?'}</span>}
              {ordre && <span className="etiquette">{ordre}</span>}
              {se.gene && <span className="etiquette" style={{ background: 'var(--orange-doux)', color: 'var(--orange-texte)' }}>
                Gêne {ZONES_GENE.find((z) => z.valeur === se.gene!.zone)?.libelle.toLowerCase()} {se.gene.intensite}/3</span>}
            </div>
            {se.note && <p className="secondaire petit" style={{ margin: '4px 0' }}>{se.note}</p>}
            {s.type !== 'routine' && se.series.map((serie, j) => (
              <button key={j} className={`ligne-serie ${serie.echauffement ? 'echauff' : ''}`} disabled={!brouillon}
                style={{ cursor: brouillon ? 'pointer' : 'default', color: 'inherit' }}
                onClick={() => setEdition({ iEx: i, iSerie: j, serie })}>
                <span className="num">{serie.echauffement ? 'Échauff.' : `Série ${se.series.slice(0, j + 1).filter((x) => !x.echauffement).length}`}</span>
                <b>{texteSerie(serie).replace('×', ' kg × ')}</b>
              </button>
            ))}
            {brouillon && s.type !== 'routine' && (
              <button className="ajout-pointille" style={{ marginTop: 8 }} onClick={() => nouvelleSerie(i)}>+ Ajouter une série</button>
            )}
            {!brouillon && s.type !== 'routine' && seriesDeTravail(se).length === 0 && <p className="secondaire petit">Échauffement seulement</p>}
          </section>
        );
      })}

      {brouillon && estMuscu(s) && (
        <button className="ajout-pointille grand" onClick={() => setAjout(true)}>+ Ajouter un exercice</button>
      )}

      {!brouillon && (
        <div className="grille-boutons" style={{ marginTop: 14 }}>
          {modifiable || s.type === 'natation' || s.type === 'course'
            ? <button className="bouton neutre fond-blanc" onClick={commencer}>Modifier</button> : <span />}
          <button className="bouton neutre fond-blanc" style={{ color: 'var(--orange-texte)' }} onClick={() => setConfirmer(true)}>Supprimer</button>
        </div>
      )}

      {confirmer && (
        <Feuille onFermer={() => setConfirmer(false)}>
          <h2>Supprimer cette séance ?</h2>
          <p className="secondaire">Elle reste 30 jours dans « Supprimées récemment », d'où tu peux la récupérer.</p>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton neutre" onClick={() => setConfirmer(false)}>Annuler</button>
            <button className="bouton danger" onClick={supprimer}>Supprimer</button>
          </div>
        </Feuille>
      )}

      {ajout && (
        <ChoixExercice titre="Ajouter un exercice" exercices={exercices.filter((e) => e.categorie === 'muscu')}
          exclus={(s.exercices ?? []).map((e) => e.exerciceId)}
          onFermer={() => setAjout(false)}
          onChoisir={(exId) => {
            maj({ exercices: [...(s.exercices ?? []), { exerciceId: exId, rangReel: 0, series: [] }] });
            setAjout(false);
          }} />
      )}

      {edition && exEdition !== undefined && (
        <Feuille onFermer={() => setEdition(null)}>
          <h2>{edition.iSerie === null ? 'Nouvelle série' : 'Modifier la série'}</h2>
          <p className="secondaire petit">{exEdition?.nom}</p>
          <ChampPoids ex={exEdition ?? { typeCharge: 'externe', pasCharge: 1 }} valeur={edition.serie.poids}
            onChange={(poids) => setEdition({ ...edition, serie: { ...edition.serie, poids } })} />
          {edition.serie.repsG !== undefined || edition.serie.repsD !== undefined ? (
            <>
              <ChampGros libelle="Gauche" entier min={0} pas={1} valeur={edition.serie.repsG ?? 0}
                onChange={(repsG) => setEdition({ ...edition, serie: { ...edition.serie, repsG } })} />
              <ChampGros libelle="Droite" entier min={0} pas={1} valeur={edition.serie.repsD ?? 0}
                onChange={(repsD) => setEdition({ ...edition, serie: { ...edition.serie, repsD } })} />
            </>
          ) : (
            <ChampGros libelle="Reps" entier min={0} pas={1} valeur={edition.serie.reps ?? 0}
              onChange={(reps) => setEdition({ ...edition, serie: { ...edition.serie, reps } })} />
          )}
          <Interrupteur libelle="Échauffement" actif={edition.serie.echauffement}
            onChange={(echauffement) => setEdition({ ...edition, serie: { ...edition.serie, echauffement } })} />
          <div className="boutons" style={{ marginTop: 12 }}>
            {edition.iSerie !== null ? (
              <button className="bouton neutre" style={{ color: 'var(--orange-texte)' }} onClick={() => {
                setBrouillon(modifierSerie(s, edition.iEx, edition.iSerie!, null)); setEdition(null);
              }}>Supprimer</button>
            ) : <button className="bouton neutre" onClick={() => setEdition(null)}>Annuler</button>}
            <button className="bouton principal" onClick={validerEdition}>OK</button>
          </div>
          {brouillon && (s.exercices![edition.iEx].gene !== undefined) && (
            <button className="lien" style={{ marginTop: 10 }} onClick={() => { majExo(edition.iEx, { gene: undefined }); setEdition(null); }}>
              Retirer la gêne de cet exercice
            </button>
          )}
        </Feuille>
      )}
    </>
  );
}
