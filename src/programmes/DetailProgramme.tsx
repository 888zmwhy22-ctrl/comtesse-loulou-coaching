import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { derniereVersion } from '../domain/programmes';
import { archiver, definirActif, dupliquer, exporterProgramme, renommer } from '../services/programmes';
import { Feuille } from '../ui/Feuille';
import { ConfirmerSuppression } from './ConfirmerSuppression';
import { EnTete } from '../ui/controles';
import { SOURCE, dateCourte, resumeLigne, totalSeries } from './format';

export function DetailProgramme({ programmeId, onRetour, onModifier, onOuvrirProgramme, onSupprime }: {
  programmeId: string; onRetour: () => void; onModifier: () => void; onOuvrirProgramme: (id: string) => void;
  onSupprime: (texte: string, choisirAutre: boolean) => void;
}) {
  const donnees = useLiveQuery(async () => {
    const programme = await db.programmes.get(programmeId);
    const versions = (await db.versionsProgramme.where('programmeId').equals(programmeId).toArray())
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const noms = new Map((await db.exercices.toArray()).map((e) => [e.id, e.nom]));
    return { programme, versions, noms };
  }, [programmeId]);
  const [message, setMessage] = useState('');
  const [nouveauNom, setNouveauNom] = useState<string | null>(null);
  const [voirVersions, setVoirVersions] = useState(false);
  const [supprimer, setSupprimer] = useState(false);

  if (!donnees) return null;
  const { programme: p, versions, noms } = donnees;
  if (!p) return <p className="secondaire">Programme introuvable.</p>;
  const v = derniereVersion(versions, p.id);

  async function exporter() {
    try { await exporterProgramme(p!.id); } catch (e) { setMessage(e instanceof Error ? e.message : 'Export impossible.'); }
  }

  return (
    <>
      <EnTete titre={p.nom} onRetour={onRetour} retourLibelle="Programmes" />
      <p style={{ margin: '-6px 4px 12px', display: 'flex', gap: 6, alignItems: 'center' }}>
        {p.actif && <span className="badge">Actif</span>}
        {p.archive && <span className="badge gris">Archivé</span>}
        {v && <span className="secondaire petit">{SOURCE[v.source]} le {dateCourte(v.date)}</span>}
      </p>

      {message && <p className="message ok">{message}</p>}

      <div className="grille-boutons" style={{ marginBottom: 14 }}>
        <button className="bouton principal" onClick={onModifier}>Modifier</button>
        <button className="bouton secondaire" onClick={exporter} disabled={!v}>Exporter Excel</button>
        {!p.actif && <button className="bouton secondaire" onClick={() => definirActif(p.id).then(() => setMessage('Programme actif.'))}>Rendre actif</button>}
        <button className="bouton neutre" onClick={async () => onOuvrirProgramme(await dupliquer(p.id))}>Dupliquer</button>
        <button className="bouton neutre" onClick={() => setNouveauNom(p.nom)}>Renommer</button>
        <button className="bouton neutre" onClick={() => archiver(p.id, !p.archive)}>{p.archive ? 'Désarchiver' : 'Archiver'}</button>
      </div>
      <button className="lien danger" style={{ marginBottom: 14 }} onClick={() => setSupprimer(true)}>Supprimer ce programme</button>
      {supprimer && <ConfirmerSuppression programme={p} onFermer={() => setSupprimer(false)} onSupprime={onSupprime} />}

      {!v && <section className="carte vide"><p className="secondaire">Programme vide. Touche « Modifier » pour ajouter des séances.</p></section>}
      {v?.seances.map((s) => (
        <section key={s.nom} className="carte">
          <h2>{s.nom}</h2>
          <p className="secondaire petit">{s.exercices.length} exos · {totalSeries(s)} séries</p>
          {s.exercices.map((e, i) => (
            <div key={i} className="ligne-exo-prog" style={{ cursor: 'default' }}>
              <span className="rang">{i + 1}</span>
              <span className="corps">
                <span className="nom">{noms.get(e.exerciceId) ?? e.exerciceId}{e.supersetAvecSuivant ? ' ⤵' : ''}</span>
                <span className="info">{resumeLigne(e)}{e.note ? ` · ${e.note}` : ''}</span>
              </span>
            </div>
          ))}
        </section>
      ))}

      {versions.length > 0 && (
        <section className="carte">
          <button className="ligne-lien" onClick={() => setVoirVersions(!voirVersions)}>
            <span className="corps"><p className="titre">Versions ({versions.length})</p></span>
            <span>{voirVersions ? '▴' : '▾'}</span>
          </button>
          {voirVersions && versions.map((x) => (
            <p key={x.id} className="secondaire petit" style={{ padding: '6px 0', borderTop: '1px solid #f0f1f5' }}>
              {dateCourte(x.date)} · {SOURCE[x.source]} · {x.seances.length} séances
            </p>
          ))}
        </section>
      )}

      {nouveauNom !== null && (
        <Feuille onFermer={() => setNouveauNom(null)}>
          <h2>Renommer</h2>
          <input className="champ-ligne" value={nouveauNom} onChange={(e) => setNouveauNom(e.target.value)} autoFocus />
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton neutre" onClick={() => setNouveauNom(null)}>Annuler</button>
            <button className="bouton principal" onClick={async () => { await renommer(p.id, nouveauNom); setNouveauNom(null); }}>OK</button>
          </div>
        </Feuille>
      )}
    </>
  );
}
