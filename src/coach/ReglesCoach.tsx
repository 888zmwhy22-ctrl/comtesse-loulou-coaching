import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { differencesRegles, type LectureRegles } from '../domain/coach';
import { LIBELLES_NIVEAU, NIVEAUX } from '../domain/catalogue';
import { REGLES_DEFAUT, reglesEnVigueur } from '../domain/regles';
import { ORDRE_CIBLES } from '../programmes/VolumeCibles';
import { importerRegles, lireFichierRegles } from '../services/coach';
import { EnTete } from '../ui/controles';
import { EnvoyerCoach } from './EnvoyerCoach';

const dateLongue = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Règles du coach : cibles avec « Pourquoi cette cible ? », import d'un nouveau fichier, envoi du bilan. */
export function ReglesCoach({ onRetour }: { onRetour: () => void }) {
  const d = useLiveQuery(async () => ({ toutes: await db.reglesCoach.toArray(), muscles: await db.muscles.toArray() }), []);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [lecture, setLecture] = useState<LectureRegles | null>(null);
  const [annonce, setAnnonce] = useState<string | null>(null);
  const [envoyer, setEnvoyer] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  if (!d) return null;

  const actuelles = reglesEnVigueur(d.toutes, new Date());
  const nomCible = (c: string) => (c === 'pecs' ? 'Pecs (haut, milieu, bas)' : d.muscles.find((m) => m.id === c)?.nom ?? c);
  const historique = [...d.toutes].sort((a, b) => b.date.localeCompare(a.date));

  async function fichierChoisi(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setAnnonce(null);
    setLecture(await lireFichierRegles(f));
  }

  if (lecture?.ok) {
    const diff = differencesRegles(actuelles, lecture.regles, nomCible);
    return (
      <>
        <EnTete titre="Nouvelles règles" onRetour={() => setLecture(null)} retourLibelle="Annuler" />
        <section className="carte">
          <h2>Ce qui change</h2>
          {diff.length === 0
            ? <p className="secondaire">Aucun chiffre ne change{Object.keys(lecture.regles.justifications).length ? ' ; les explications sont mises à jour.' : '.'}</p>
            : <ul className="liste-diff">{diff.map((x) => <li key={x}>{x}</li>)}</ul>}
          {lecture.avertissements.map((a) => <p key={a} className="secondaire petit">{a}</p>)}
          <p className="secondaire petit">Elles s'appliquent à partir de cette semaine. Les semaines passées restent jugées avec les règles de l'époque.</p>
        </section>
        <button className="bouton principal" style={{ width: '100%' }} onClick={async () => {
          await importerRegles(lecture.regles); setLecture(null); setAnnonce('Nouvelles règles enregistrées.');
        }}>Valider les nouvelles règles</button>
      </>
    );
  }

  return (
    <>
      <EnTete titre="Règles du coach" onRetour={onRetour} retourLibelle="Programmes" />
      {annonce && <div className="message ok annonce"><span>{annonce}</span><button className="lien" onClick={() => setAnnonce(null)}>OK</button></div>}
      {lecture && !lecture.ok && <p className="message erreur">{lecture.erreur}</p>}

      <p className="secondaire petit" style={{ margin: '-4px 4px 12px' }}>
        {actuelles.id === REGLES_DEFAUT.id ? 'Valeurs de départ : aucun fichier du coach importé.' : `Importées le ${dateLongue(actuelles.date)}.`}
      </p>

      <div className="grille-boutons" style={{ marginTop: 0, marginBottom: 14 }}>
        <button className="bouton secondaire" onClick={() => champ.current?.click()}>Importer</button>
        <button className="bouton principal" onClick={() => setEnvoyer(true)}>Envoyer au coach</button>
      </div>
      <input ref={champ} className="cache" type="file" onChange={fichierChoisi}
        accept=".xlsx,.xls,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />

      <h2 className="titre-section">Séries par semaine</h2>
      <div className="liste">
        {ORDRE_CIBLES.map((c) => {
          const [min, max] = actuelles.cibles[c] ?? [0, 0];
          const pourquoi = actuelles.justifications[c];
          return (
            <div key={c}>
              <button className="ligne-lien" onClick={() => setOuverte(ouverte === c ? null : c)} aria-expanded={ouverte === c}>
                <span className="corps"><p className="titre" style={{ fontSize: 15 }}>{nomCible(c)}</p></span>
                <b style={{ fontVariantNumeric: 'tabular-nums' }}>{min}–{max}</b>
              </button>
              {ouverte === c && (
                <div className="pourquoi">
                  <p className="etiquette-champ">Pourquoi cette cible ?</p>
                  <p>{pourquoi ?? 'Le coach n\'a pas encore donné d\'explication pour ce muscle.'}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="titre-section">Réglages</h2>
      <section className="carte">
        <div className="ligne-champ" style={{ borderTop: 'none' }}><span>Fréquence minimale</span><b>{actuelles.frequenceMin} séances / muscle / semaine</b></div>
        <div className="ligne-champ"><span>Stagnation</span><b>après {actuelles.seuilStagnation} séances</b></div>
        {NIVEAUX.map((n) => (
          <div key={n} className="ligne-champ"><span>Série en {LIBELLES_NIVEAU[n].toLowerCase()}</span><b>compte {String(actuelles.coefficients[n]).replace('.', ',')}</b></div>
        ))}
      </section>

      {historique.length > 0 && (
        <>
          <h2 className="titre-section">Versions</h2>
          <div className="liste">
            {historique.map((r) => (
              <div key={r.id} className="ligne-lien" style={{ cursor: 'default' }}>
                <span className="corps"><p className="titre" style={{ fontSize: 15 }}>{dateLongue(r.date)}</p>
                  <p className="sous">{r.id === actuelles.id ? 'En vigueur' : 'Ancienne version'}</p></span>
              </div>
            ))}
          </div>
        </>
      )}

      <details className="carte format-coach">
        <summary>Format du fichier attendu</summary>
        <p>Excel : feuille <b>Cibles</b> avec les colonnes Muscle, Min, Max, Pourquoi ; feuille <b>Réglages</b> (facultative) avec Paramètre et Valeur : Fréquence min, Seuil stagnation, Coefficient principal, secondaire, tertiaire, stabilisateur.</p>
        <p>JSON : {'{ "cibles": { "pecs": [12, 15] }, "frequenceMin": 2, "seuilStagnation": 3, "coefficients": { "principal": 1 }, "justifications": { "pecs": "…" } }'}</p>
      </details>

      {envoyer && <EnvoyerCoach onFermer={(t) => { setEnvoyer(false); if (t) setAnnonce(t); }} />}
    </>
  );
}
