import type { Note } from './scores';

/** Every sound is made here, so there are no recordings to download or to license. */
export function perform(context: BaseAudioContext, notes: readonly Note[], start: number) {
  for (const { at, length, volume, pitch, slide, kind } of notes) {
    const from = start + at;
    const gain = context.createGain();
    // Starting or stopping at full volume would click.
    gain.gain.setValueAtTime(0.0001, from);
    gain.gain.exponentialRampToValueAtTime(volume, from + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
    gain.connect(context.destination);

    let source: AudioScheduledSourceNode;
    if (kind === 'knock') {
      const samples = Math.ceil(context.sampleRate * length);
      const noise = new AudioBuffer({ length: samples, sampleRate: context.sampleRate });
      const channel = noise.getChannelData(0);
      for (let i = 0; i < samples; i++) channel[i] = Math.random() * 2 - 1;
      const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: pitch, Q: 1.2 });
      source = new AudioBufferSourceNode(context, { buffer: noise });
      source.connect(filter).connect(gain);
    } else {
      const tone = new OscillatorNode(context, {
        type: kind === 'soft' ? 'sine' : 'triangle',
        frequency: pitch,
      });
      if (slide) tone.frequency.exponentialRampToValueAtTime(slide, from + length);
      tone.connect(gain);
      source = tone;
    }
    source.start(from);
    source.stop(from + length);
  }
}
