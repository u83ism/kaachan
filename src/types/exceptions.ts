/** A folder allowed to stay over the domain axis limits. It allows nothing with an empty reason or without `maxFiles` */
export interface FolderException {
  /** Human-approved reason */
  readonly reason: string
  /** The number of source files the human allowed; undefined when it is not recorded (the 0.1.0 format) */
  readonly maxFiles?: number
}

/** The exceptions of kaachan-exceptions.json */
export interface StructureExceptions {
  /** Folder path relative to the project root, `/`-separated (e.g. `src/game`) → exception */
  readonly folders: Readonly<Record<string, FolderException>>
}

/** An exception that allows a file or folder over its limit right now */
export interface ExceptionInEffect {
  readonly kind: "file" | "folder"
  /** Relative to the project root, `/`-separated */
  readonly path: string
  /** Lines of the file, or source files in the folder */
  readonly size: number
  /** The size the human allowed */
  readonly max: number
  readonly reason: string
}
