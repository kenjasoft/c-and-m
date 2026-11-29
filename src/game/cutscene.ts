// cutscene.py
import { KEYDOWN, K_ESCAPE, K_RETURN, K_SPACE, QUIT } from '../engine/events.ts';
import { pyDiv } from '../engine/pymath.ts';
import type { Surface } from '../engine/surface.ts';
import type { Blocking } from '../engine/time.ts';
import { sys } from './py.ts';
import type { Runtime } from './runtime.ts';

export function cutscene_module(rt: Runtime) {
  const pygame = rt.pg;
  const { filepath, load_image, load_sound } = rt.content;

  // cutscene.py:6
  function* cutscene(screen: Surface, text: readonly string[], img: string | null): Blocking {
    const pausesound = load_sound('pause.wav');
    const font = pygame.font.Font(filepath('font.ttf'), 16);
    const titleFont = pygame.font.Font(filepath('font.ttf'), 20);
    const height = text.length * (font.get_height() + 3);
    let image: Surface;
    if (img === null) {
      image = pygame.Surface([640, height]);
    } else {
      image = load_image(img);
    }
    let y = 0;
    for (const line of text) {
      if (line === 'credits') {
        const ren = titleFont.render(line, 0, [25, 25, 128]); // antialias 0 in the exe (FINDINGS "Exe vs src")
        image.blit(ren, [65, y * (font.get_height() + 3)]);
      } else if (line === 'help') {
        const ren = titleFont.render(line, 0, [25, 25, 128]); // antialias 0 in the exe
        image.blit(ren, [475, y * (font.get_height() + 3)]);
      } else if (!line.includes('<3') && !line.includes('esc') && !line.includes('by') && !line.includes('for m') &&
        !line.includes('pause') && !line.includes('arrow') && !line.includes('jump') && !line.includes('keys')) {
        const ren = font.render(line, 1, [255, 255, 255]);
        image.blit(ren, [320 - pyDiv(ren.get_width(), 2), y * (font.get_height() + 3)]);
      } else {
        const ren = font.render(line, 1, [128, 128, 128]);
        image.blit(ren, [320 - pyDiv(ren.get_width(), 2), y * (font.get_height() + 3)]);
      }
      y += 1;
    }
    for (;;) {
      yield* pygame.time.wait(10);
      for (const e of pygame.event.get()) {
        if (e.type === QUIT) {
          sys.exit();
        }
        if (e.type === KEYDOWN) {
          if ([K_ESCAPE, K_RETURN, K_SPACE].includes(e.key)) {
            pausesound.play();
            return;
          }
        }
      }

      screen.fill([0, 0, 0]);
      screen.blit(image, [0, 240 - pyDiv(image.get_height(), 2)]);
      pygame.display.flip();
    }
  }

  return { filepath, cutscene };
}
