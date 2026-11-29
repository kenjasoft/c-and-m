// Web Audio backend for the engine mixer. SDL_mixer 1.2.8: 8 channels; a play
// takes the first free channel, and is dropped when all 8 are busy
// (FINDINGS.md "Audio"). Volume 0.5 = Mix_VolumeChunk 64/128.
import type { MixerBackend } from '../engine/mixer.ts';

const CHANNELS = 8;
/** Output latency added to every start, so a sound triggered inside a catch-up batch keeps its spacing. */
const LEAD = 0.03;

export class WebAudioMixer implements MixerBackend {
  private readonly busyUntil = new Float64Array(CHANNELS);
  private readonly sources = new Set<AudioBufferSourceNode>();
  /** Virtual time (ms) that maps to `ctx.currentTime + LEAD` for the current batch. */
  private batchVt = 0;
  private batchCtx = 0;

  constructor(private readonly ctx: AudioContext, private readonly buffers: Map<string, AudioBuffer>) {}

  static async create(ctx: AudioContext, wavs: Map<string, Uint8Array>): Promise<WebAudioMixer> {
    const buffers = new Map<string, AudioBuffer>();
    await Promise.all([...wavs].map(async ([name, bytes]) => {
      buffers.set(name, await ctx.decodeAudioData(bytes.slice().buffer));
    }));
    return new WebAudioMixer(ctx, buffers);
  }

  /** Call before running the game up to `vt`: sounds at vt play LEAD seconds from now. */
  beginBatch(vt: number): void {
    this.batchVt = vt;
    this.batchCtx = this.ctx.currentTime + LEAD;
  }

  play(name: string, volume: number, vtime: number): void {
    const buf = this.buffers.get(name);
    if (!buf) return;
    const when = Math.max(this.ctx.currentTime, this.batchCtx + (vtime - this.batchVt) / 1000);
    let ch = -1;
    for (let i = 0; i < CHANNELS; i++) {
      if (this.busyUntil[i] <= when) { ch = i; break; }
    }
    if (ch < 0) return; // Mix_PlayChannel(-1): no free channel → dropped
    this.busyUntil[ch] = when + buf.duration;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.ctx.destination);
    src.onended = () => this.sources.delete(src);
    this.sources.add(src);
    src.start(when);
  }

  stopAll(): void {
    for (const s of this.sources) {
      try { s.stop(); } catch { /* already stopped */ }
    }
    this.sources.clear();
    this.busyUntil.fill(0);
  }
}
