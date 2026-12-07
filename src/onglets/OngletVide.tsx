import type { ReactNode } from 'react';

export function OngletVide({ titre, icone, texte }: { titre: string; icone: ReactNode; texte: string }) {
  return (
    <>
      <h1 className="titre-page">{titre}</h1>
      <section className="carte vide">
        <div className="icone-vide">{icone}</div>
        <p className="secondaire">{texte}</p>
      </section>
    </>
  );
}
