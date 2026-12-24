/** The parts of the room state about what players built, felled and took apart, while they have done nothing. */
export const untouched = () => ({
  built: new Map<string, string>(),
  builtVersion: 0,
  felled: new Map<string, number>(),
  stripped: new Map<string, boolean>(),
});
