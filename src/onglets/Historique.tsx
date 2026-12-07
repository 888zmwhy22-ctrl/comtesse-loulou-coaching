import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
  enCorbeille, evolutionMesure, grouperParMois, listeHistorique, resumeSeance, titreSeance, type FiltreHistorique,
} from '../domain/historique';
import { formaterNombre } from '../domain/catalogue';
import { nomProgrammeDeSeance } from '../domain/programmes';
import { Corbeille } from '../historique/Corbeille';
import { DetailSeance } from '../historique/DetailSeance';
import { FormActivite } from '../historique/FormActivite';
import { Mesures } from '../historique/Mesures';
import { dateListe } from '../historique/format';
import { Feuille } from '../ui/Feuille';
import { Glissable } from '../ui/Glissable';
import { mettreALaCorbeille, sortirDeLaCorbeille } from '../services/historique';
import { BoutonRond, IconeChevron, IconePlus, Segments } from '../ui/controles';
import { usePile } from '../ui/pile';

type EcranHistorique =
  | { type: 'seance'; id: string; editer?: boolean } | { type: 'activite'; activite: 'natation' | 'course'; id?: string }
  | { type: 'mesures' } | { type: 'corbeille' };

const FILTRES: { valeur: FiltreHistorique; libelle: string }[] = [
  { valeur: 'tout', libelle: 'Tout' }, { valeur: 'muscu', libelle: 'Muscu' },
  { valeur: 'natation', libelle: 'Nage' }, { valeur: 'course', libelle: 'Course' },
];

export function Historique() {
  const { ecran, ouvrir, retour } = usePile<EcranHistorique>();
  const [filtre, setFiltre] = useState<FiltreHistorique>('tout');
  const [ajout, setAjout] = useState(false);
  const [annonce, setAnnonce] = useState<string | null>(null);
  const [supprimee, setSupprimee] = useState<string | null>(null);
  const donnees = useLiveQuery(async () => ({
    seances: await db.seances.toArray(),
    mesures: await db.mesures.toArray(),
    versions: await db.versionsProgramme.toArray(),
    programmes: await db.programmes.toArray(),
  }), []);
  const activiteModifiee = useLiveQuery(
    async () => (ecran?.type === 'activite' && ecran.id ? (await db.seances.get(ecran.id)) ?? null : null),
    [ecran],
  );

  const fermer = (texte?: string) => { if (texte) setAnnonce(texte); retour(); };

  if (ecran?.type === 'seance') {
    return <DetailSeance key={ecran.id} id={ecran.id} editer={ecran.editer} onRetour={retour} onSupprimee={fermer}
      onModifierActivite={(s) => ouvrir({ type: 'activite', activite: s.type as 'natation' | 'course', id: s.id })} />;
  }
  if (ecran?.type === 'activite') {
    if (ecran.id && activiteModifiee === undefined) return null;
    return <FormActivite key={ecran.id ?? 'nouvelle'} type={ecran.activite} seance={activiteModifiee ?? undefined} onFermer={fermer} />;
  }
  if (ecran?.type === 'mesures') return <Mesures onRetour={retour} />;
  if (ecran?.type === 'corbeille') return <Corbeille onRetour={retour} />;
  if (!donnees) return null;

  const liste = listeHistorique(donnees.seances, filtre);
  const corbeille = enCorbeille(donnees.seances, new Date()).length;
  const poids = evolutionMesure(donnees.mesures, 'poidsKg');
  const taille = evolutionMesure(donnees.mesures, 'tourTailleCm');

  return (
    <>
      <div className="entete">
        <span />
        <BoutonRond onClick={() => setAjout(true)} libelle="Ajouter"><IconePlus /></BoutonRond>
        <h1 className="titre-page">Historique</h1>
      </div>

      {supprimee && (
        <div className="message ok annonce"><span>Séance supprimée.</span>
          <button className="lien" onClick={async () => { await sortirDeLaCorbeille(supprimee); setSupprimee(null); }}>Annuler</button></div>
      )}
      {annonce && <div className="message ok annonce"><span>{annonce}</span><button className="lien" onClick={() => setAnnonce(null)}>OK</button></div>}

      <section className="carte">
        <button className="ligne-lien" onClick={() => ouvrir({ type: 'mesures' })}>
          <span className="corps">
            <p className="titre">Mesures</p>
            <p className="sous">
              {poids || taille
                ? [poids ? `${formaterNombre(poids.valeur)} kg` : '', taille ? `${formaterNombre(taille.valeur)} cm de tour de taille` : ''].filter(Boolean).join(' · ')
                : 'Poids et tour de taille'}
            </p>
          </span>
          <IconeChevron />
        </button>
      </section>

      <Segments options={FILTRES} valeur={filtre} onChange={setFiltre} />

      {liste.length === 0 ? (
        <section className="carte vide" style={{ marginTop: 12 }}>
          <p className="secondaire">
            {filtre === 'tout' ? 'Tes séances, nages et courses apparaîtront ici.' : 'Rien pour ce filtre.'}
          </p>
        </section>
      ) : grouperParMois(liste).map((g) => (
        <div key={g.mois}>
          <h2 className="titre-section">{g.mois}</h2>
          <div className="liste">
            {g.seances.map((s) => {
              const [jourSemaine, jour] = dateListe(s.debut).split(' ');
              return (
                <Glissable key={s.id}
                  droite={{ libelle: 'Modifier', ton: 'bleu', action: () => (s.type === 'natation' || s.type === 'course'
                    ? ouvrir({ type: 'activite', activite: s.type, id: s.id }) : ouvrir({ type: 'seance', id: s.id, editer: true })) }}
                  gauche={{ libelle: 'Supprimer', ton: 'orange', action: async () => { await mettreALaCorbeille(s.id); setAnnonce(null); setSupprimee(s.id); } }}>
                <button className="ligne-lien ligne-histo" onClick={() => ouvrir({ type: 'seance', id: s.id })}>
                  <span className="date">{jourSemaine}<b>{jour}</b></span>
                  <span className="corps">
                    <p className="titre"><span className={`pastille-type ${s.type}`} />{titreSeance(s)}
                      {s.decharge && <span className="etiquettes"><span className="etiquette">décharge</span></span>}
                      {s.exercices?.some((e) => e.gene) && <span className="etiquettes"><span className="etiquette" style={{ background: 'var(--orange-doux)', color: 'var(--orange-texte)' }}>gêne</span></span>}
                    </p>
                    <p className="sous">{[nomProgrammeDeSeance(s, donnees.versions, donnees.programmes), resumeSeance(s)].filter(Boolean).join(' · ')}</p>
                  </span>
                  <IconeChevron />
                </button>
                </Glissable>
              );
            })}
          </div>
        </div>
      ))}

      {corbeille > 0 && (
        <button className="lien" style={{ display: 'block', margin: '8px auto 0', minHeight: 44 }} onClick={() => ouvrir({ type: 'corbeille' })}>
          Supprimées récemment ({corbeille})
        </button>
      )}

      {ajout && (
        <Feuille onFermer={() => setAjout(false)}>
          <h2>Ajouter</h2>
          <button className="choix" onClick={() => { setAjout(false); ouvrir({ type: 'activite', activite: 'natation' }); }}>Natation</button>
          <button className="choix" onClick={() => { setAjout(false); ouvrir({ type: 'activite', activite: 'course' }); }}>Course</button>
          <button className="choix" style={{ borderBottom: 'none' }} onClick={() => { setAjout(false); ouvrir({ type: 'mesures' }); }}>Mesure (poids, tour de taille)</button>
          <p className="secondaire petit">Une séance de muscu se lance depuis le tableau de bord.</p>
        </Feuille>
      )}
    </>
  );
}
