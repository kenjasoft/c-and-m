// content.py
import { PygameError } from '../engine/pg.ts';
import type { Sound } from '../engine/mixer.ts';
import { SystemExit } from '../engine/scheduler.ts';
import { Surface } from '../engine/surface.ts';
import type { Runtime } from './runtime.ts';

export function content_module(rt: Runtime) {
  const pygame = rt.pg;

  // content.py:3-4. The original joins an absolute path; only the base name is used by the port.
  const data_dir = 'content';

  // content.py:6
  function filepath(filename: string): string {
    return data_dir + '/' + filename;
  }

  // content.py:9 load() — never called by the game; not ported.

  // content.py:12
  function load_image(filename: string): Surface {
    filename = filepath(filename);
    // Allowed performance cache: the scaled result is computed once per launch and
    // every call gets its own copy, exactly like a fresh load (cutscene() draws onto it).
    const cached = rt.imageCache.get(filename);
    if (cached) return new Surface(cached.w, cached.h, cached.kind, cached.px.slice());
    let image: Surface;
    try {
      image = pygame.image.load(filename).convert_alpha(); // content.py:15
      image = pygame.transform.scale(image, [image.get_width() * 2, image.get_height() * 2]); // content.py:16
    } catch (e) {
      if (e instanceof PygameError) throw new SystemExit('load for ' + filename + ' has failed'); // content.py:17-18
      throw e;
    }
    rt.imageCache.set(filename, new Surface(image.w, image.h, image.kind, image.px.slice()));
    return image;
  }

  // content.py:21
  function load_sound(filename: string, volume = 0.5): Sound {
    filename = filepath(filename);
    let sound: Sound;
    try {
      sound = pygame.mixer.Sound(filename);
      sound.set_volume(volume);
    } catch {
      throw new SystemExit('load for ' + filename + ' has failed'); // content.py:26-27 (bare except)
    }
    return sound;
  }

  // content.py:30 play_music(), content.py:39 stop_music() — never called by the game; not ported.

  return { data_dir, filepath, load_image, load_sound };
}
