import type { AuditEntry, Store, Table } from "./ports.ts";

class MemoryTable<T> implements Table<T> {
  private rows = new Map<string, T>();
  get(key: string) {
    const row = this.rows.get(key);
    return row === undefined ? undefined : structuredClone(row);
  }
  put(key: string, row: T) {
    this.rows.set(key, structuredClone(row));
  }
  delete(key: string) {
    this.rows.delete(key);
  }
  entries() {
    return [...this.rows].map(([k, v]) => [k, structuredClone(v)] as [string, T]);
  }
}

/** The store for development and tests: plain maps, copied in and out like rows in a sheet. */
export function memoryStore(): Store {
  const audit: AuditEntry[] = [];
  return {
    invitations: new MemoryTable(),
    responses: new MemoryTable(),
    otps: new MemoryTable(),
    sessions: new MemoryTable(),
    hosts: new MemoryTable(),
    counters: new MemoryTable(),
    audit: { append: (e) => void audit.push({ ...e }), all: () => audit.map((e) => ({ ...e })) },
  };
}
