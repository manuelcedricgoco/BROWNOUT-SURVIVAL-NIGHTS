export interface Person {
  readonly id: string;
  readonly name: string;
  /** Leaving must not protect anybody from being reported. */
  readonly left: boolean;
}

/** Everybody else who is or was in the room. `seen` remembers them between calls. */
export function listPeople(
  seen: Map<string, Person>,
  players: Iterable<[string, { readonly displayName: string }]>,
  me: string,
): Person[] {
  const here = new Map([...players].filter(([id]) => id !== me));
  for (const [id, { displayName }] of here) seen.set(id, { id, name: displayName, left: false });
  const present = [...seen.values()].filter(({ id }) => here.has(id));
  const names = new Set(present.map(({ name }) => name));
  // Whoever comes back does so with a new session, and is not a second person.
  const gone = [...seen.values()].filter(({ id, name }) => !here.has(id) && !names.has(name));
  return [...present, ...gone.map((person) => ({ ...person, left: true }))];
}
