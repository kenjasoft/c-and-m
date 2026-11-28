// pygame.mixer.Sound. Every play() call is logged (vtime, name) like the oracle
// harness; the backend decides what is audible (SDL_mixer: 8 channels, a play
// with no free channel is dropped — FINDINGS.md "Audio").
import type { VirtualClock } from './time.ts';

export interface MixerBackend {
  /** Start a sound at virtual time `vtime` (ms). */
  play(name: string, volume: number, vtime: number): void;
  stopAll(): void;
}

export class NullMixer implements MixerBackend {
  play(): void {}
  stopAll(): void {}
}

export interface SoundLogEntry {
  vtime: number;
  name: string;
}

export class Mixer {
  readonly log: SoundLogEntry[] = [];

  constructor(private readonly vc: VirtualClock, readonly backend: MixerBackend) {}

  Sound(filename: string): Sound {
    return new Sound(this, filename);
  }

  /** Called by Sound.play(). */
  _play(name: string, volume: number): void {
    this.log.push({ vtime: this.vc.now, name });
    this.backend.play(name, volume, this.vc.now);
  }
}

export class Sound {
  /** Mix_VolumeChunk volume 0..128 (pygame mixer.c:416: (int)(volume*128)). */
  private chunkVolume = 128;
  readonly name: string;

  constructor(private readonly mixer: Mixer, filename: string) {
    this.name = filename.replace(/^.*[\\/]/, '');
  }

  set_volume(v: number): void {
    this.chunkVolume = Math.trunc(v * 128);
  }

  get_volume(): number {
    return this.chunkVolume / 128;
  }

  play(): void {
    this.mixer._play(this.name, this.chunkVolume / 128);
  }
}
