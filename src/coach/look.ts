import type { Candidate, EnginePosition, Search } from '../engine';

/** Asks the engine about a position. */
export type Look = (position: EnginePosition, search: Search) => Promise<Candidate[]>;
