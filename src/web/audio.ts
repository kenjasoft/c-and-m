// Web Audio backend for the engine mixer. SDL_mixer 1.2.8 rules: 8 channels; a
// play takes the first free channel, and is dropped when all 8 are busy.
// A sound starts at once (the frame that triggers it is on screen within one
// display frame). Volume 0.5 = Mix_VolumeChunk 64/128.
import type { MixerBackend } from '../engine/mixer.ts';

const CHANNELS = 8;

export class WebAudioMixer implements MixerBackend {
  private readonly busyUntil = new Float64Array(CHANNELS);
  private readonly sources = new Set<AudioBufferSourceNode>();

  constructor(private readonly ctx: AudioContext, private readonly buffers: Map<string, AudioBuffer>) {}

  static async create(ctx: AudioContext, wavs: Map<string, Uint8Array>): Promise<WebAudioMixer> {
    const buffers = new Map<string, AudioBuffer>();
    await Promise.all([...wavs].map(async ([name, bytes]) => {
      buffers.set(name, await ctx.decodeAudioData(bytes.slice().buffer));
    }));
    return new WebAudioMixer(ctx, buffers);
  }

  play(name: string, volume: number): void {
    // A suspended context (no user gesture yet) would play the sound late, so drop it.
    if (this.ctx.state !== 'running') return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const now = this.ctx.currentTime;
    let ch = -1;
    for (let i = 0; i < CHANNELS; i++) {
      if (this.busyUntil[i] <= now) { ch = i; break; }
    }
    if (ch < 0) return; // no free channel → dropped
    this.busyUntil[ch] = now + buf.duration;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.ctx.destination);
    src.onended = () => this.sources.delete(src);
    this.sources.add(src);
    src.start();
  }

  stopAll(): void {
    for (const s of this.sources) {
      try { s.stop(); } catch { /* already stopped */ }
    }
    this.sources.clear();
    this.busyUntil.fill(0);
  }
}
