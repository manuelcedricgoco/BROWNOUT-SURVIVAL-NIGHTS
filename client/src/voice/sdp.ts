import { MAX_SDP_LENGTH } from '@brownout/shared';

/** Bits a second for each listener. Plenty for speech. */
const BITRATE = 24_000;

/**
 * Makes a description small enough to send: without TCP addresses, which games cannot use, and with as many
 * others as fit. It also asks for little data, and for none while nobody speaks.
 */
export function compactSdp(sdp: string, limit = MAX_SDP_LENGTH): string {
  const lines = sdp.split('\r\n');
  const opus = lines.flatMap((line) => /^a=rtpmap:(\d+) opus\//i.exec(line)?.[1] ?? [])[0];
  let kept = lines
    .filter((line) => !/^a=candidate:\S+ \d+ tcp /i.test(line))
    .map((line) =>
      opus !== undefined && line.startsWith(`a=fmtp:${opus} `)
        ? `${line};usedtx=1;maxaveragebitrate=${BITRATE}`
        : line,
    );
  const length = (): number => kept.join('\r\n').length;
  // Addresses in the local network come first and are often many. One that works from outside is worth more.
  for (const kind of ['host', 'srflx']) {
    while (length() > limit) {
      const index = kept.findLastIndex(
        (line) => line.startsWith('a=candidate:') && line.includes(` typ ${kind}`),
      );
      if (index < 0) break;
      kept = kept.toSpliced(index, 1);
    }
  }
  return kept.join('\r\n');
}
