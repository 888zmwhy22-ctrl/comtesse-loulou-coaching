import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formaterNombre, lireNombre } from '../domain/catalogue';
import { cleJour, evolutionMesure } from '../domain/historique';
import { enregistrerMesure, supprimerMesure } from '../services/historique';
import { revenirAuDernierInstantane } from '../services/sauvegarde';
import { Feuille } from '../ui/Feuille';
import { EnTete } from '../ui/controles';

const dateMesure = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formaterNombre(Math.abs(n))}`;

/** Poids et tour de taille : une mesure par jour. */
export function Mesures({ onRetour }: { onRetour: () => void }) {
  const mesures = useLiveQuery(() => db.mesures.orderBy('date').reverse().toArray(), []);
  const [date, setDate] = useState(cleJour(new Date()));
  const [poids, setPoids] = useState('');
  const [taille, setTaille] = useState('');
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState<{ texte: string; annulable?: boolean } | null>(null);

  if (!mesures) return null;
  const p = lireNombre(poids), t = lireNombre(taille);
  const valide = (!Number.isNaN(p) && p > 0) || (!Number.isNaN(t) && t > 0);
  const evoPoids = evolutionMesure(mesures, 'poidsKg');
  const evoTaille = evolutionMesure(mesures, 'tourTailleCm');

  async function ajouter() {
    await enregistrerMesure({
      date, poidsKg: !Number.isNaN(p) && p > 0 ? p : undefined, tourTailleCm: !Number.isNaN(t) && t > 0 ? t : undefined,
    });
    setPoids(''); setTaille('');
    setAnnonce({ texte: 'Mesure enregistrée.' });
  }

  return (
    <>
      <EnTete titre="Mesures" onRetour={onRetour} retourLibelle="Historique" />

      {annonce && (
        <div className="message ok annonce"><span>{annonce.texte}</span>
          {annonce.annulable
            ? <button className="lien" onClick={async () => { await revenirAuDernierInstantane(); setAnnonce({ texte: 'Suppression annulée.' }); }}>Annuler</button>
            : <button className="lien" onClick={() => setAnnonce(null)}>OK</button>}
        </div>
      )}

      {(evoPoids || evoTaille) && (
        <section className="carte chiffres-mesure">
          <div>
            <p className="secondaire petit" style={{ margin: 0 }}>Poids</p>
            <div className="valeur">{evoPoids ? formaterNombre(evoPoids.valeur) : '—'}<small>kg</small></div>
            {evoPoids?.ecart !== undefined && <span className="ecart">{signe(evoPoids.ecart)} kg</span>}
          </div>
          <div>
            <p className="secondaire petit" style={{ margin: 0 }}>Tour de taille</p>
            <div className="valeur">{evoTaille ? formaterNombre(evoTaille.valeur) : '—'}<small>cm</small></div>
            {evoTaille?.ecart !== undefined && <span className="ecart">{signe(evoTaille.ecart)} cm</span>}
          </div>
        </section>
      )}

      <section className="champ-carte">
        <span className="etiquette-champ">Nouvelle mesure</span>
        <div className="ligne-champ" style={{ borderTop: 'none' }}>
          <span>Date</span>
          <input type="date" className="champ-texte" value={date} max={cleJour(new Date())} onChange={(e) => setDate(e.target.value || cleJour(new Date()))} />
        </div>
        <div className="ligne-champ">
          <span>Poids (kg)</span>
          <input className="champ-texte" inputMode="decimal" placeholder={evoPoids ? formaterNombre(evoPoids.valeur) : '78,5'}
            value={poids} aria-label="Poids en kg" onChange={(e) => setPoids(e.target.value)} />
        </div>
        <div className="ligne-champ">
          <span>Tour de taille (cm)</span>
          <input className="champ-texte" inputMode="decimal" placeholder={evoTaille ? formaterNombre(evoTaille.valeur) : '84'}
            value={taille} aria-label="Tour de taille en cm" onChange={(e) => setTaille(e.target.value)} />
        </div>
        <button className="bouton principal" style={{ width: '100%', marginTop: 10 }} disabled={!valide} onClick={ajouter}>Enregistrer</button>
      </section>

      {mesures.length > 0 && (
        <>
          <h2 className="titre-section">Toutes les mesures</h2>
          <div className="liste">
            {mesures.map((m) => (
              <button key={m.date} className="ligne-lien" onClick={() => setASupprimer(m.date)}>
                <span className="corps">
                  <p className="titre" style={{ fontSize: 15 }}>
                    {[m.poidsKg !== undefined ? `${formaterNombre(m.poidsKg)} kg` : '', m.tourTailleCm !== undefined ? `${formaterNombre(m.tourTailleCm)} cm` : '']
                      .filter(Boolean).join(' · ')}
                  </p>
                  <p className="sous">{dateMesure(m.date)}</p>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {aSupprimer && (
        <Feuille onFermer={() => setASupprimer(null)}>
          <h2>Mesure du {dateMesure(aSupprimer)}</h2>
          <p className="secondaire">Pour la corriger, saisis à nouveau cette date : les nouvelles valeurs remplacent les anciennes.</p>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton neutre" onClick={() => { setDate(aSupprimer); setASupprimer(null); }}>Corriger</button>
            <button className="bouton danger" onClick={async () => {
              await supprimerMesure(aSupprimer); setASupprimer(null); setAnnonce({ texte: 'Mesure supprimée.', annulable: true });
            }}>Supprimer</button>
          </div>
        </Feuille>
      )}
    </>
  );
}
