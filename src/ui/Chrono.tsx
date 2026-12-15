import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
  CHRONO_ZERO, affichage, basculer, enMarche, prolonger, reinitialiser, relancer, signalADonner, type Chrono,
} from '../domain/chrono';
import { formaterDuree } from '../domain/catalogue';
import { texteDuree } from '../domain/seance';
import type { Seance } from '../domain/types';
import { useMinutesEcoulees } from './dureeSeance';
import { debloquerSon, sonFinRepos } from '../services/appareil';
import { CLE_CHRONO, changerChrono, ecrireChrono } from '../services/chrono';

export type PositionPastille = 'onglets' | 'seance' | 'bas';
const CLASSE_POSITION: Record<PositionPastille, string> = { onglets: 'sur-onglets', seance: 'sur-seance', bas: 'en-bas' };

const IconePause = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></svg>
);
const IconeLecture = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
);

/** Heure courante, rafraîchie 4 fois par seconde tant que `actif`. */
function useMaintenant(actif: boolean) {
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => {
    setMaintenant(Date.now());
    if (!actif) return;
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    const reveil = () => setMaintenant(Date.now());
    document.addEventListener('visibilitychange', reveil);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', reveil); };
  }, [actif]);
  return maintenant;
}

/**
 * Pastille du chrono, toujours visible au-dessus de la barre du bas. Pendant une séance, elle
 * rappelle la séance en cours et y ramène. Toucher le temps ouvre le chrono plein écran.
 */
export function PastilleChrono({ position, seance, onOuvrirSeance }: {
  position: PositionPastille;
  /** Séance en cours, à rappeler (nom et durée) quand on n'est pas sur l'écran de séance. */
  seance?: Pick<Seance, 'debut' | 'nomSeance'>;
  onOuvrirSeance?: () => void;
}) {
  // null : aucun chrono enregistré ; undefined : en cours de lecture.
  const enregistre = useLiveQuery(async () => (await db.meta.get(CLE_CHRONO)) ?? null, []);
  const c = (enregistre?.valeur as Chrono | undefined) ?? CHRONO_ZERO;
  const maintenant = useMaintenant(enMarche(c));
  const [ouvert, setOuvert] = useState(false);
  const [flash, setFlash] = useState(0);
  const minutesSeance = useMinutesEcoulees(seance?.debut);

  // Fin du repos conseillé : son et flash, une seule fois ; le chrono continue en dépassement.
  useEffect(() => {
    const signal = signalADonner(c, maintenant);
    if (!signal) return;
    void ecrireChrono({ ...c, signale: true });
    if (signal === 'sonner') { sonFinRepos(); setFlash((f) => f + 1); }
  }, [c, maintenant]);

  if (enregistre === undefined) return null;
  const a = affichage(c, maintenant);
  const marche = enMarche(c);
  const basculerChrono = () => { debloquerSon(); void changerChrono(basculer); };

  return (
    <>
      {flash > 0 && <div key={flash} className="flash" />}
      <div className={`zone-chrono ${CLASSE_POSITION[position]}`}>
        <div className="chrono-pilule">
          {seance && (
            <button className="pastille-seance" onClick={onOuvrirSeance} aria-label={`Séance en cours : ${seance.nomSeance ?? 'Séance'} depuis ${texteDuree(minutesSeance)}, y revenir`}>
              <span className="point" aria-hidden="true" />
              <span className="libelle">En cours · <b>{seance.nomSeance ?? 'Séance'}</b></span>
              <span className="duree">{'\u00a0· '}{texteDuree(minutesSeance)}</span>
            </button>
          )}
          <button className={`pastille-temps ${a.depasse ? 'depasse' : ''} ${c.cibleSec !== undefined && !a.depasse && marche ? 'repos' : ''}`}
            onClick={() => { debloquerSon(); setOuvert(true); }} aria-label={`Chrono ${a.texte}, ouvrir en plein écran`}>
            {a.texte}
          </button>
          <button className="pastille-bouton" onClick={basculerChrono} aria-label={marche ? 'Pause' : 'Lecture'}>
            {marche ? <IconePause /> : <IconeLecture />}
          </button>
        </div>
      </div>
      {ouvert && <ChronoPleinEcran chrono={c} maintenant={maintenant} onFermer={() => setOuvert(false)} />}
    </>
  );
}

/** Chrono plein écran : gros chiffres, Pause/Reprendre, Réinitialiser, Relancer. Glisser vers le bas pour refermer. */
function ChronoPleinEcran({ chrono: c, maintenant, onFermer }: { chrono: Chrono; maintenant: number; onFermer: () => void }) {
  const depart = useRef<number | null>(null);
  const [decalage, setDecalage] = useState(0);
  const a = affichage(c, maintenant);
  const marche = enMarche(c);
  const zero = !marche && c.ecouleAvantMs === 0;

  function finGlisse() {
    if (decalage > 90) onFermer();
    else setDecalage(0);
    depart.current = null;
  }

  return (
    <div className="chrono-plein" role="dialog" aria-modal="true" aria-label="Chrono"
      style={{ transform: decalage ? `translateY(${decalage}px)` : undefined, transition: depart.current === null ? 'transform 0.2s ease' : 'none' }}
      onTouchStart={(e) => { depart.current = e.touches[0].clientY; }}
      onTouchMove={(e) => { if (depart.current !== null) setDecalage(Math.max(0, e.touches[0].clientY - depart.current)); }}
      onTouchEnd={finGlisse} onTouchCancel={finGlisse}>
      <div className="poignee" aria-hidden="true" />
      <button className="fermer-plein" onClick={onFermer} aria-label="Fermer le chrono">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <p className="etat">
        {c.cibleSec !== undefined
          ? a.depasse ? `Repos conseillé ${formaterDuree(c.cibleSec)} dépassé` : `Repos · conseillé ${formaterDuree(c.cibleSec)}`
          : 'Chrono'}
      </p>
      <div className={`chiffres ${a.depasse ? 'depasse' : ''}`} role="timer">{a.texte}</div>
      {a.part !== undefined && (
        <div className="jauge-plein"><div style={{ transform: `scaleX(${a.part})` }} /></div>
      )}
      <div className="commandes-plein">
        <button className="bouton principal" onClick={() => { debloquerSon(); void changerChrono(basculer); }}>
          {marche ? 'Pause' : zero ? 'Démarrer' : 'Reprendre'}
        </button>
        <div className="grille-boutons" style={{ marginTop: 10 }}>
          <button className="bouton neutre" onClick={() => void changerChrono(reinitialiser)}>Réinitialiser</button>
          <button className="bouton neutre" onClick={() => { debloquerSon(); void changerChrono(relancer); }}>Relancer</button>
        </div>
        {c.cibleSec !== undefined && (
          <button className="lien" style={{ marginTop: 6 }} onClick={() => void changerChrono((x) => prolonger(x, 15))}>+15 s de repos</button>
        )}
      </div>
      <p className="secondaire petit astuce">Glisse vers le bas pour refermer</p>
    </div>
  );
}
