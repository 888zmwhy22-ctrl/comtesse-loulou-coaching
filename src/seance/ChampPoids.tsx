import { useCallback, useEffect, useState } from 'react';
import { poidsSigne, sensDe, texteCharge, type SensCharge } from '../domain/poids';
import type { Exercice } from '../domain/types';
import { Segments } from '../ui/controles';
import { ChampGros } from './ChampGros';

const SENS = [{ valeur: 'assistance' as const, libelle: 'Assistance' }, { valeur: 'lest' as const, libelle: 'Lest' }];

/**
 * Champ poids d'une série. Pour un exercice assisté (tractions, dips), un sélecteur
 * Assistance / Lest : on tape un nombre positif, l'assistance est enregistrée en négatif.
 */
export function ChampPoids({ ex, valeur, onChange }: {
  ex: Pick<Exercice, 'typeCharge' | 'pasCharge'>; valeur: number; onChange: (n: number) => void;
}) {
  const [choisi, setChoisi] = useState<SensCharge>(sensDe(valeur));
  useEffect(() => { if (valeur !== 0) setChoisi(sensDe(valeur)); }, [valeur]);
  const sens = sensDe(valeur, choisi);
  const affiche = useCallback((n: number) => Math.abs(n), []);
  const depuisSaisie = useCallback((n: number) => poidsSigne(n, sens), [sens]);

  if (ex.typeCharge !== 'assiste') {
    return (
      <ChampGros libelle={ex.typeCharge === 'corps' ? 'Lest' : 'Poids'} unite="kg" valeur={valeur} pas={ex.pasCharge}
        min={ex.typeCharge === 'externe' ? 0 : undefined} onChange={onChange} />
    );
  }
  return (
    <div className="champ-poids-assiste">
      <Segments valeur={sens} options={SENS} onChange={(s) => { setChoisi(s); onChange(poidsSigne(valeur, s)); }} />
      <ChampGros libelle="Poids" unite="kg" valeur={valeur} pas={ex.pasCharge}
        affiche={affiche} depuisSaisie={depuisSaisie} onChange={onChange} />
      {valeur !== 0 && <p className="charge-signee">{texteCharge(valeur, 'assiste')}</p>}
    </div>
  );
}
