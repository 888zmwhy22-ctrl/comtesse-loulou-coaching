// Génère les icônes PNG de l'app (haltère blanc sur fond bleu) sans dépendance externe.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BLEU = [0x1f, 0x4b, 0xff];
const BLANC = [255, 255, 255];

// Rectangles arrondis en coordonnées 0..1 : [x, y, largeur, hauteur, rayon]
const FORMES = [
  [0.24, 0.475, 0.52, 0.05, 0.02],   // barre
  [0.17, 0.33, 0.085, 0.34, 0.035],  // disque gauche
  [0.745, 0.33, 0.085, 0.34, 0.035], // disque droit
  [0.11, 0.39, 0.06, 0.22, 0.025],   // petit disque gauche
  [0.83, 0.39, 0.06, 0.22, 0.025],   // petit disque droit
];

function dansRectArrondi(px, py, [x, y, w, h, r]) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

const tableCrc = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = tableCrc[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloc(type, donnees) {
  const longueur = Buffer.alloc(4);
  longueur.writeUInt32BE(donnees.length);
  const corps = Buffer.concat([Buffer.from(type), donnees]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corps));
  return Buffer.concat([longueur, corps, crc]);
}

function png(taille) {
  const SS = 4; // suréchantillonnage pour lisser les bords
  const brut = Buffer.alloc(taille * (taille * 3 + 1));
  for (let y = 0; y < taille; y++) {
    brut[y * (taille * 3 + 1)] = 0;
    for (let x = 0; x < taille; x++) {
      let couvert = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const px = (x + (sx + 0.5) / SS) / taille;
          const py = (y + (sy + 0.5) / SS) / taille;
          if (FORMES.some((f) => dansRectArrondi(px, py, f))) couvert++;
        }
      const a = couvert / (SS * SS);
      const o = y * (taille * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) brut[o + i] = Math.round(BLEU[i] * (1 - a) + BLANC[i] * a);
    }
  }
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(taille, 0);
  entete.writeUInt32BE(taille, 4);
  entete[8] = 8; entete[9] = 2; entete[10] = 0; entete[11] = 0; entete[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', entete),
    bloc('IDAT', deflateSync(brut)),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync('public/icone-192.png', png(192));
writeFileSync('public/icone-512.png', png(512));
writeFileSync('public/apple-touch-icon.png', png(180));

const rects = FORMES.map(([x, y, w, h, r]) =>
  `<rect x="${x * 100}" y="${y * 100}" width="${w * 100}" height="${h * 100}" rx="${r * 100}"/>`).join('');
writeFileSync('public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#1F4BFF"/><g fill="#fff">${rects}</g></svg>\n`);
console.log('Icônes générées dans public/');
