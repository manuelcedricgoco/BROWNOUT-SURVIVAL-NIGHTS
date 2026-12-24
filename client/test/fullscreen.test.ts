import { afterEach, describe, expect, it, vi } from 'vitest';
import { enterFullscreen } from '../src/ui/fullscreen';

/** A browser that writes down what it was asked for. */
function browser({
  offers = true,
  refuses = false,
  lock = true,
}: { offers?: boolean; refuses?: boolean; lock?: boolean } = {}) {
  const asked: string[] = [];
  const page = {
    fullscreenEnabled: offers,
    fullscreenElement: null as object | null,
    documentElement: {
      requestFullscreen: (): Promise<void> => {
        asked.push('full screen');
        if (refuses) return Promise.reject(new Error('refused'));
        page.fullscreenElement = {};
        return Promise.resolve();
      },
    },
  };
  const orientation = lock ? { lock: (to: string) => Promise.resolve(void asked.push(to)) } : {};
  vi.stubGlobal('document', page);
  vi.stubGlobal('screen', { orientation });
  return asked;
}

describe('turning a phone sideways', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('comes after full screen, without which browsers refuse it', async () => {
    const asked = browser();
    await enterFullscreen(true);
    expect(asked).toEqual(['full screen', 'landscape']);
    // Already there after the first tap.
    await enterFullscreen(true);
    expect(asked).toEqual(['full screen', 'landscape', 'landscape']);
  });

  it('is also tried where pages cannot go full screen, like a game on the home screen', async () => {
    const asked = browser({ offers: false });
    await enterFullscreen(true);
    expect(asked).toEqual(['landscape']);
  });

  it('is left out on a computer', async () => {
    const asked = browser();
    await enterFullscreen(false);
    expect(asked).toEqual(['full screen']);
  });

  it('fails quietly on an iPhone and when it is refused', async () => {
    browser({ offers: false, lock: false });
    await expect(enterFullscreen(true)).resolves.toBeUndefined();
    vi.stubGlobal('screen', {});
    await expect(enterFullscreen(true)).resolves.toBeUndefined();
    const asked = browser({ refuses: true });
    await expect(enterFullscreen(true)).resolves.toBeUndefined();
    expect(asked).toEqual(['full screen']);
  });
});
