import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { derniereVersion } from '../domain/programmes';
import { dureeMinutes, texteDuree } from '../domain/seance';
import { derniereFois, faitesCetteSemaine, seanceSuggeree } from '../domain/seance';
import type { Seance } from '../domain/types';
import { totalSeries } from '../programmes/format';
import { cleDecharge, demarrerSeance, marquerSemaineDecharge } from '../services/seance';
import { Feuille } from '../ui/Feuille';
import { EnTete, Interrupteur } from '../ui/controles';

export type AutreActivite = 'natation' | 'course' | 'echauffement' | 'mobilite' | 'etirement';

const texteJours = (j: number | undefined) =>
  j === undefined ? 'jamais faite' : j === 0 ? "faite aujourd'hui" : j === 1 ? 'faite hier' : `pas faite depuis ${j} jours`;

export function Demarrer({ enCours, onRetour, onSeance, onReprendre, onAutre }: {
  /** Séance de muscu en cours : on propose de la reprendre au lieu d'en ouvrir une nouvelle. */
  enCours?: Seance;
  onRetour: () => void; onSeance: () => void; onReprendre: (id: string) => void; onAutre: (a: AutreActivite) => void;
}) {
  const donnees = useLiveQuery(async () => ({
    programmes: (await db.programmes.toArray()).filter((p) => !p.archive),
    versions: await db.versionsProgramme.toArray(),
    seances: await db.seances.toArray(),
    decharge: !!(await db.meta.get(cleDecharge(new Date())))?.valeur,
  }), []);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [changer, setChanger] = useState(false);

  if (!donnees) return null;
  const maintenant = new Date();
  const programme = donnees.programmes.find((p) => p.id === choisi) ?? donnees.programmes.find((p) => p.actif) ?? donnees.programmes[0];
  const version = programme ? derniereVersion(donnees.versions, programme.id) : undefined;
  const jours = version ? derniereFois(version, donnees.seances, maintenant) : {};
  const suggeree = version ? seanceSuggeree(version, donnees.seances, maintenant) : undefined;

  async function lancer(nom?: string) {
    await demarrerSeance(nom ? 'programme' : 'libre', version, nom);
    onSeance();
  }

  return (
    <>
      <EnTete titre="On fait quoi ?" onRetour={onRetour} retourLibelle="Retour" />

      {enCours && (
        <section className="carte carte-en-cours">
          <p className="secondaire petit">Séance en cours · commencée il y a {texteDuree(dureeMinutes(enCours))}</p>
          <h2 style={{ fontSize: 19, margin: '2px 0 12px' }}>{enCours.nomSeance ?? 'Séance'}</h2>
          <button className="bouton principal" style={{ width: '100%' }} onClick={() => onReprendre(enCours.id)}>Reprendre la séance en cours</button>
          <p className="secondaire petit" style={{ marginTop: 8 }}>Pour en commencer une autre, termine ou abandonne d'abord celle-ci.</p>
        </section>
      )}

      {enCours ? null : programme && version ? (
        <section className="carte">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p className="secondaire petit">{programme.actif ? 'Programme actif' : 'Programme'} · {version.seances.length} séances</p>
              <h2 style={{ fontSize: 19, margin: '2px 0 6px' }}>{programme.nom}</h2>
            </div>
            {donnees.programmes.length > 1 && <button className="lien" onClick={() => setChanger(true)}>Changer</button>}
          </div>
          {[...version.seances].sort((a, b) => a.ordre - b.ordre).map((s, i) => (
            <button key={s.nom} className={`choix-seance ${s.nom === suggeree ? 'suggeree' : ''}`} onClick={() => lancer(s.nom)}>
              <span className="numero">{i + 1}</span>
              <span className="corps">
                <span className="nom">{s.nom} {s.nom === suggeree && <span className="badge">À faire</span>}</span>
                <span className="info">{s.exercices.length} exos · {totalSeries(s)} séries · {texteJours(jours[s.nom])}</span>
              </span>
            </button>
          ))}
          <p className="secondaire petit" style={{ marginTop: 8 }}>
            {faitesCetteSemaine(version, donnees.seances, maintenant)} sur {version.seances.length} cette semaine
          </p>
        </section>
      ) : (
        <section className="carte vide">
          <p className="secondaire">Aucun programme. Importe-en un dans l'onglet Programmes, ou lance une séance libre.</p>
        </section>
      )}

      <h2 className="titre-section">Autre séance</h2>
      <div className="grille-boutons" style={{ marginTop: 0 }}>
        {!enCours && <button className="bouton secondaire" onClick={() => lancer()}>Séance libre</button>}
        <button className="bouton neutre fond-blanc" onClick={() => onAutre('natation')}>Natation</button>
        <button className="bouton neutre fond-blanc" onClick={() => onAutre('course')}>Course</button>
        <button className="bouton neutre fond-blanc" onClick={() => onAutre('echauffement')}>Échauffement</button>
        <button className="bouton neutre fond-blanc" onClick={() => onAutre('mobilite')}>Mobilité</button>
        <button className="bouton neutre fond-blanc" onClick={() => onAutre('etirement')}>Étirements</button>
      </div>

      <section className="carte" style={{ marginTop: 14 }}>
        <Interrupteur libelle="Semaine de décharge" detail="Les séances de cette semaine ne comptent ni comme régression ni comme stagnation"
          actif={donnees.decharge} onChange={(v) => marquerSemaineDecharge(v)} />
      </section>

      {changer && (
        <Feuille onFermer={() => setChanger(false)}>
          <h2>Programme</h2>
          {donnees.programmes.map((p) => (
            <button key={p.id} className="choix" onClick={() => { setChoisi(p.id); setChanger(false); }}>
              {p.nom} {p.actif && <span className="detail">· actif</span>}
            </button>
          ))}
        </Feuille>
      )}
    </>
  );
}
