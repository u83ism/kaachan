/** Folders allowed to stay over the domain axis limits, with the human-approved reason (from kaachan-exceptions.json) */
export interface StructureExceptions {
  /** Folder path relative to the project root, `/`-separated (e.g. `src/game`) → reason */
  readonly folders: Readonly<Record<string, string>>
}
