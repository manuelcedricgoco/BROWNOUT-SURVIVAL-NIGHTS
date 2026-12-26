/** The date at the top of both pages. A new one asks every player again. */
export const TERMS_VERSION = '2026-12-26';

const KEY = 'brownout.terms';

/** For browsers that store nothing, which would otherwise ask over and over again. */
let accepted: string | null = null;

/** Whether somebody on this device has accepted the terms and the privacy policy as they are now. */
export function hasAcceptedTerms(): boolean {
  try {
    return (localStorage.getItem(KEY) ?? accepted) === TERMS_VERSION;
  } catch {
    return accepted === TERMS_VERSION;
  }
}

export function acceptTerms(): void {
  accepted = TERMS_VERSION;
  try {
    localStorage.setItem(KEY, TERMS_VERSION);
  } catch {
    // Private browsing can refuse storage. It holds until the page closes.
  }
}
