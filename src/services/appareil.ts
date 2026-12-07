// Écran allumé (Screen Wake Lock) et sons (Web Audio). Pas de vibration sur iOS web.
let verrou: WakeLockSentinel | null = null;
let voulu = false;

async function demander() {
  try {
    if (voulu && !verrou && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      verrou = await navigator.wakeLock.request('screen');
      verrou.addEventListener('release', () => { verrou = null; });
    }
  } catch { /* refusé : on n'insiste pas */ }
}

document.addEventListener('visibilitychange', () => { void demander(); });

export function garderEcranAllume(actif: boolean) {
  voulu = actif;
  if (actif) void demander();
  else { void verrou?.release(); verrou = null; }
}

let audio: AudioContext | null = null;

/** À appeler dans un geste de l'utilisateur : iOS n'autorise le son qu'après une touche. */
export function debloquerSon() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch { /* pas de son */ }
}

function bip(debut: number, frequence: number, duree: number) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = frequence;
  osc.type = 'sine';
  gain.gain.setValueAtTime(0.0001, debut);
  gain.gain.exponentialRampToValueAtTime(0.4, debut + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
  osc.connect(gain).connect(audio.destination);
  osc.start(debut);
  osc.stop(debut + duree + 0.05);
}

/** Trois bips : fin du repos. */
export function sonFinRepos() {
  if (!audio) return;
  const t = audio.currentTime;
  bip(t, 880, 0.18); bip(t + 0.25, 880, 0.18); bip(t + 0.5, 1320, 0.35);
}

/** Petit son de validation. */
export function sonValidation() {
  if (!audio) return;
  bip(audio.currentTime, 660, 0.12);
}
