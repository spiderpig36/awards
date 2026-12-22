export type Drumroll = {
  setPlaying: (playing: boolean) => void;
  close: () => void;
};

/** Prepares a looping snare roll during a user gesture, with its volume initially off.
 * @returns Audio controls, or null when Web Audio is unavailable.
 */
export function createDrumroll(): Drumroll | null {
  if (!window.AudioContext) return null;
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return null;
  }
  const { sampleRate } = context;
  const buffer = context.createBuffer(1, sampleRate * 2, sampleRate);
  const samples = buffer.getChannelData(0);
  const strokeCount = 24;
  for (let stroke = 0; stroke < strokeCount; stroke++) {
    const start = Math.floor((stroke * samples.length) / strokeCount);
    const strength = stroke % 6 === 0 ? 1 : stroke % 2 === 0 ? 0.72 : 0.5;
    let smoothed = 0;
    for (let i = 0; i < sampleRate * 0.15; i++) {
      const time = i / sampleRate;
      const noise = Math.random() * 2 - 1;
      smoothed += (noise - smoothed) * 0.16;
      const snares = (smoothed * 0.65 + noise * 0.35) * Math.exp(-40 * time);
      const drum = Math.sin(2 * Math.PI * 185 * time) * Math.exp(-68 * time);
      samples[(start + i) % samples.length] += strength * (snares + drum * 0.4);
    }
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const volume = context.createGain();
  volume.gain.value = 0;
  source.connect(volume).connect(context.destination);
  source.start();
  void context.resume().catch(() => {});
  return {
    /** Fades the roll in or out without a click.
     * @param playing Whether the audience should hear the roll.
     */
    setPlaying(playing) {
      if (context.state !== "closed")
        volume.gain.setTargetAtTime(
          playing ? 0.36 : 0,
          context.currentTime,
          0.035,
        );
    },
    /** Releases the audio graph when the host leaves the presentation. */
    close() {
      void context.close().catch(() => {});
    },
  };
}
