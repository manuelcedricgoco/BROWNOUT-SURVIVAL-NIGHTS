import { defineConfig } from 'vitest/config';

/** Needs the Firebase emulators. Run it through `npm run test:emulator`. */
export default defineConfig({
  test: {
    include: ['firebase/test/**/*.test.ts', 'server/test/emulator/**/*.test.ts'],
    // Files share one emulator, and the rules tests clear its data.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
