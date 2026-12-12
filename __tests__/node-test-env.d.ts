declare const __dirname: string;

declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  const fsModule: { readFileSync: typeof readFileSync };
  export default fsModule;
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  const pathModule: { resolve: typeof resolve };
  export default pathModule;
}

declare module 'node:sqlite' {
  export interface StatementSync {
    setReturnArrays(enabled: boolean): void;
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }
  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
