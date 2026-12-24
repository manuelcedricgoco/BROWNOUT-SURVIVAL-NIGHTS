/** Safari on iPhone has no full screen for pages; the game works there without it. */
export function canUseFullscreen(): boolean {
  return document.fullscreenEnabled;
}

export function isFullscreen(): boolean {
  return document.fullscreenElement !== null;
}

/** Has to be called from a tap or click. On phones it also turns the screen sideways. */
export async function enterFullscreen(landscape: boolean): Promise<void> {
  try {
    if (canUseFullscreen() && !isFullscreen()) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    // Not in every browser, and TypeScript leaves it out for that reason.
    const orientation = screen.orientation as
      (ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> }) | undefined;
    if (landscape) await orientation?.lock?.('landscape');
  } catch {
    // Refused by the browser or the player. The normal page still works.
  }
}

export async function leaveFullscreen(): Promise<void> {
  if (!isFullscreen()) return;
  try {
    await document.exitFullscreen();
  } catch {
    // Already left.
  }
}
