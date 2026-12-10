import type { DataKind, ExportInput, FromWorker, Stats } from './types';

export interface LoadResult {
  years: number[];
  defaultYear: number;
  found: DataKind[];
}

/** Talks to the parsing worker. A fresh worker per export, so "start over" drops everything. */
export class Recap {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  }

  private request<T>(send: () => void, accept: (m: FromWorker) => T | undefined, onProgress?: (m: FromWorker & { type: 'progress' }) => void) {
    return new Promise<T>((resolve, reject) => {
      const handler = (e: MessageEvent<FromWorker>) => {
        const m = e.data;
        if (m.type === 'progress') return onProgress?.(m);
        if (m.type === 'error') {
          this.worker.removeEventListener('message', handler);
          return reject(new Error(m.message));
        }
        const result = accept(m);
        if (result !== undefined) {
          this.worker.removeEventListener('message', handler);
          resolve(result);
        }
      };
      this.worker.addEventListener('message', handler);
      send();
    });
  }

  load(input: ExportInput, onProgress?: (done: number, total: number, label: string) => void): Promise<LoadResult> {
    return this.request(
      () => this.worker.postMessage({ type: 'load', input }),
      (m) => (m.type === 'loaded' ? { years: m.years, defaultYear: m.defaultYear, found: m.found } : undefined),
      (p) => onProgress?.(p.done, p.total, p.label),
    );
  }

  stats(year: number): Promise<Stats> {
    return this.request(
      () => this.worker.postMessage({ type: 'stats', year }),
      (m) => (m.type === 'stats' ? m.stats : undefined),
    );
  }

  dispose() {
    this.worker.terminate();
  }
}
