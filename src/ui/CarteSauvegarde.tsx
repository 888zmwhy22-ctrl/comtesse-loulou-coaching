import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CLE_DERNIERE_SAUVEGARDE, db } from '../db/db';
import {
  NOMS_TABLES, TABLES, compterDonnees, etatSauvegarde, lireSauvegarde, texteAnciennete,
  type Sauvegarde,
} from '../domain/sauvegarde';
import {
  annulerDerniereRestauration, exporterSauvegarde, restaurer,
} from '../services/sauvegarde';
import { Feuille } from './Feuille';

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
      await annulerDerniereRestauration();
      setMessage({ type: 'ok', texte: 'Données remises comme avant la restauration.' });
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
      {message && <p className={`message ${message.type}`}>{message.texte}</p>}
      {instantane?.raison === 'Avant restauration' && (
        <button className="lien" onClick={() => setConfirmerAnnulation(true)} disabled={enCours}>
          Annuler la dernière restauration
        </button>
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
            juste avant la restauration.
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
