import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CLE_DERNIERE_SAUVEGARDE, db } from '../db/db';
import {
  NOMS_TABLES, TABLES, compterDonnees, etatSauvegarde, lireSauvegarde, texteAnciennete,
  type Sauvegarde,
} from '../domain/sauvegarde';
import {
  revenirAuDernierInstantane, exporterSauvegarde, restaurer,
} from '../services/sauvegarde';
import { Feuille } from './Feuille';
import type { ApercuFusion } from '../domain/fusion';
import { importerHistorique, lireFichierHistorique } from '../services/fusion';

const RAISON_IMPORT = 'Avant import d\'un historique';
const TYPES_SEANCE: Record<string, string> = { programme: 'muscu', libre: 'muscu', natation: 'natation', course: 'course', routine: 'routine' };
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

const formatDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const formatDateHeure = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

type Message = { type: 'ok' | 'erreur'; texte: string } | null;

export function CarteSauvegarde() {
  const derniere = useLiveQuery(() => db.meta.get(CLE_DERNIERE_SAUVEGARDE), []);
  const instantane = useLiveQuery(() => db.instantanes.orderBy('id').last(), []);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [aRestaurer, setARestaurer] = useState<Sauvegarde | null>(null);
  const [confirmerAnnulation, setConfirmerAnnulation] = useState(false);
  const champFichier = useRef<HTMLInputElement>(null);
  const champHistorique = useRef<HTMLInputElement>(null);
  const [apercu, setApercu] = useState<ApercuFusion | null>(null);

  const etat = etatSauvegarde(derniere?.valeur as string | undefined, new Date());
  const alerte = etat.niveau !== 'ok';

  async function sauvegarder() {
    setEnCours(true);
    setMessage(null);
    try {
      const issue = await exporterSauvegarde();
      if (issue === 'partage') setMessage({ type: 'ok', texte: 'Sauvegarde envoyée.' });
      if (issue === 'telechargement') setMessage({ type: 'ok', texte: 'Fichier de sauvegarde téléchargé.' });
    } catch {
      setMessage({ type: 'erreur', texte: "La sauvegarde n'a pas pu être créée. Réessaie." });
    } finally {
      setEnCours(false);
    }
  }

  async function fichierChoisi(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = ''; // permet de rechoisir le même fichier
    if (!fichier) return;
    setMessage(null);
    const resultat = lireSauvegarde(await fichier.text());
    if (!resultat.ok) {
      setMessage({ type: 'erreur', texte: resultat.erreur });
      return;
    }
    setARestaurer(resultat.sauvegarde);
  }

  async function historiqueChoisi(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    setMessage(null);
    const lu = await lireFichierHistorique(fichier);
    if (!lu.ok) setMessage({ type: 'erreur', texte: lu.erreur });
    else setApercu(lu.apercu);
  }

  async function confirmerImport() {
    if (!apercu) return;
    setEnCours(true);
    try {
      const r = await importerHistorique(apercu);
      setMessage({ type: 'ok', texte: `Historique importé : ${pluriel(r.seances, 'séance')}, ${pluriel(r.mesures, 'mesure')}.` });
    } catch {
      setMessage({ type: 'erreur', texte: "L'import a échoué. Les données n'ont pas été modifiées." });
    } finally {
      setApercu(null);
      setEnCours(false);
    }
  }

  async function confirmerRestauration() {
    if (!aRestaurer) return;
    setEnCours(true);
    try {
      await restaurer(aRestaurer);
      setMessage({ type: 'ok', texte: 'Données restaurées.' });
    } catch {
      setMessage({ type: 'erreur', texte: "La restauration a échoué. Les données n'ont pas été modifiées." });
    } finally {
      setARestaurer(null);
      setEnCours(false);
    }
  }

  async function annulerRestauration() {
    setEnCours(true);
    try {
      await revenirAuDernierInstantane();
      setMessage({ type: 'ok', texte: instantane?.raison === RAISON_IMPORT ? 'Import annulé.' : 'Données remises comme avant la restauration.' });
    } catch {
      setMessage({ type: 'erreur', texte: "Impossible de revenir en arrière." });
    } finally {
      setConfirmerAnnulation(false);
      setEnCours(false);
    }
  }

  const comptes = aRestaurer ? compterDonnees(aRestaurer.donnees) : null;

  return (
    <section className="carte">
      <h2>Sauvegarde</h2>
      <p className={`etat ${alerte ? 'alerte' : 'ok'}`}>
        <span className="pastille" />
        {etat.niveau === 'jamais'
          ? 'Jamais sauvegardé'
          : `Dernière sauvegarde ${texteAnciennete(etat.jours)} · ${formatDate.format(etat.date)}`}
      </p>
      <div className="boutons">
        <button className="bouton principal" onClick={sauvegarder} disabled={enCours}>
          Sauvegarder
        </button>
        <button className="bouton secondaire" onClick={() => champFichier.current?.click()} disabled={enCours}>
          Restaurer
        </button>
      </div>
      <input
        ref={champFichier}
        className="cache"
        type="file"
        accept="application/json,.json"
        onChange={fichierChoisi}
      />
      <button className="lien" style={{ display: 'block', minHeight: 44, marginTop: 6 }}
        onClick={() => champHistorique.current?.click()} disabled={enCours}>
        Importer un historique
      </button>
      <input ref={champHistorique} className="cache" type="file" accept="application/json,.json" onChange={historiqueChoisi} />
      {message && <p className={`message ${message.type}`}>{message.texte}</p>}
      {(instantane?.raison === 'Avant restauration' || instantane?.raison === RAISON_IMPORT) && (
        <button className="lien" onClick={() => setConfirmerAnnulation(true)} disabled={enCours}>
          {instantane.raison === RAISON_IMPORT ? 'Annuler le dernier import' : 'Annuler la dernière restauration'}
        </button>
      )}

      {apercu && (
        <Feuille onFermer={() => !enCours && setApercu(null)}>
          <h2>Importer cet historique ?</h2>
          {apercu.seances.length + apercu.mesures.length === 0 ? (
            <p className="secondaire">Rien de nouveau : tout ce que contient ce fichier est déjà sur l'iPhone.</p>
          ) : (
            <p className="secondaire">
              Ajout seulement : rien n'est remplacé ni supprimé. Une copie automatique est prise avant, pour pouvoir annuler.
              {apercu.premiere && <> Séances du {formatDate.format(new Date(apercu.premiere))} au {formatDate.format(new Date(apercu.derniere!))}.</>}
            </p>
          )}
          {apercu.seances.length + apercu.mesures.length > 0 && <ul>
            {Object.entries(apercu.seances.reduce<Record<string, number>>((t, x) => {
              const k = TYPES_SEANCE[x.type]; t[k] = (t[k] ?? 0) + 1; return t;
            }, {})).map(([type, nb]) => (
              <li key={type}><span>Séances de {type}</span><span>{nb}</span></li>
            ))}
            <li><span>Séries de travail</span><span>{apercu.seances.reduce((t, x) => t + (x.exercices ?? []).reduce((u, e) => u + e.series.filter((y) => !y.echauffement).length, 0), 0)}</span></li>
            <li><span>Mesures</span><span>{apercu.mesures.length}</span></li>
          </ul>}
          {(apercu.seancesDejaPresentes > 0 || apercu.mesuresDejaPresentes > 0) && (
            <p className="secondaire petit">Déjà sur l'iPhone, ignorées : {pluriel(apercu.seancesDejaPresentes, 'séance')}, {pluriel(apercu.mesuresDejaPresentes, 'mesure')}.</p>
          )}
          {apercu.finsCompletees > 0 && (
            <p className="secondaire petit">{pluriel(apercu.finsCompletees, 'séance')} sans heure de fin : fin fixée à la dernière série (ou à la durée de la nage ou de la course).</p>
          )}
          {apercu.exercicesInconnus.length > 0 && (
            <p className="message erreur">Exercices absents du catalogue, non importés : {apercu.exercicesInconnus.join(', ')}.</p>
          )}
          {apercu.tablesIgnorees.length > 0 && (
            <p className="secondaire petit">Non importés : {apercu.tablesIgnorees.map((t) => TABLES[t].libelle).join(', ')}.</p>
          )}
          <div className="boutons">
            <button className="bouton neutre" onClick={() => setApercu(null)} disabled={enCours}>Annuler</button>
            <button className="bouton principal" onClick={confirmerImport} disabled={enCours || apercu.seances.length + apercu.mesures.length === 0}>
              Importer
            </button>
          </div>
        </Feuille>
      )}

      {aRestaurer && comptes && (
        <Feuille onFermer={() => !enCours && setARestaurer(null)}>
          <h2>Restaurer cette sauvegarde ?</h2>
          <p className="secondaire">
            Sauvegarde du {formatDateHeure.format(new Date(aRestaurer.exporteLe))}. Les données
            actuelles de l'iPhone seront remplacées. Une copie automatique est gardée pour
            pouvoir revenir en arrière.
          </p>
          <ul>
            {NOMS_TABLES.map((nom) => (
              <li key={nom}>
                <span>{TABLES[nom].libelle[0].toUpperCase() + TABLES[nom].libelle.slice(1)}</span>
                <span>{comptes[nom]}</span>
              </li>
            ))}
          </ul>
          <div className="boutons">
            <button className="bouton neutre" onClick={() => setARestaurer(null)} disabled={enCours}>
              Annuler
            </button>
            <button className="bouton principal" onClick={confirmerRestauration} disabled={enCours}>
              Restaurer
            </button>
          </div>
        </Feuille>
      )}

      {confirmerAnnulation && instantane && (
        <Feuille onFermer={() => !enCours && setConfirmerAnnulation(false)}>
          <h2>Revenir en arrière ?</h2>
          <p className="secondaire">
            Les données redeviennent celles du {formatDateHeure.format(new Date(instantane.date))},
            juste avant {instantane.raison === RAISON_IMPORT ? "l'import" : 'la restauration'}.
          </p>
          <div className="boutons">
            <button className="bouton neutre" onClick={() => setConfirmerAnnulation(false)} disabled={enCours}>
              Annuler
            </button>
            <button className="bouton principal" onClick={annulerRestauration} disabled={enCours}>
              Revenir en arrière
            </button>
          </div>
        </Feuille>
      )}
    </section>
  );
}
