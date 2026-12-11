// pygame.mixer.Sound. The backend decides what is audible (SDL_mixer: 8
// channels, a play with no free channel is dropped).

export interface MixerBackend {
  play(name: string, volume: number): void;
  stopAll(): void;
}

export class NullMixer implements MixerBackend {
  play(): void {}
  stopAll(): void {}
}

export class Mixer {
  constructor(readonly backend: MixerBackend) {}

  Sound(filename: string): Sound {
    return new Sound(this, filename);
  }
}

export class Sound {
  /** Mix_VolumeChunk volume 0..128 (pygame: (int)(volume*128)). */
  private chunkVolume = 128;
  readonly name: string;

  constructor(private readonly mixer: Mixer, filename: string) {
    this.name = filename.replace(/^.*[\\/]/, '');
  }

  set_volume(v: number): void {
    this.chunkVolume = Math.trunc(v * 128);
  }

  play(): void {
    this.mixer.backend.play(this.name, this.chunkVolume / 128);
  }
}
