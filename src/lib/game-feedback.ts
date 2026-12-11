let moveAudioContext: AudioContext | null = null;

export function playPieceMoveSound(): void {
  if (typeof window === "undefined") return;
  const AudioContextConstructor =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextConstructor) return;

  try {
    const context =
      moveAudioContext ?? (moveAudioContext = new AudioContextConstructor());
    if (context.state === "suspended") {
      void context.resume().catch((error: unknown) => {
        console.error("Impossible d’activer le son du jeu :", error);
      });
    }

    // Bruit de glissement : sweep rapide vers le bas + micro-bruit de frottement
    const now = context.currentTime;

    // Oscillateur principal : sweep descendant pour l'effet "glissé"
    const osc = context.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);

    const oscGain = context.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    // Bruit de frottement : bruit blanc court filtré, décroissance rapide
    const noiseBuffer = context.createBuffer(
      1,
      Math.ceil(context.sampleRate * 0.08),
      context.sampleRate,
    );
    const noiseSamples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < noiseSamples.length; index += 1) {
      noiseSamples[index] = Math.random() * 2 - 1;
    }
    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseFilter = context.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 1800;
    noiseFilter.Q.value = 2;
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.04, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    osc.connect(oscGain);
    oscGain.connect(context.destination);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(context.destination);

    osc.start(now);
    osc.stop(now + 0.15);
    noise.start(now);
    noise.stop(now + 0.1);
  } catch (error) {
    console.error("Impossible de jouer le son du coup :", error);
  }
}

export function waitForOpponent(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }

    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve(true);
    }, ms);
    const cancel = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    signal.addEventListener("abort", cancel, { once: true });
  });
}
