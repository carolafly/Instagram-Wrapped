/// <reference lib="webworker" />
import { openExport } from './parse/source';
import { extract } from './parse/extract';
import { availableYears, computeStats, defaultYear } from './stats';
import type { FromWorker, RawData, ToWorker } from './types';

/*
 * All reading and counting happens here, off the main thread, in this browser
 * tab. The worker never makes a network request (and the site's
 * Content-Security-Policy would block one if it tried). The data lives only in
 * this worker's memory and is gone when the tab closes or the user starts over.
 */

let data: RawData | null = null;

const post = (msg: FromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      data = null;
      const opened = await openExport(msg.input);
      try {
        data = await extract(opened.files, (done, total, label) => post({ type: 'progress', done, total, label }));
      } finally {
        await opened.close();
      }
      const years = availableYears(data);
      if (!data.found.length || !years.length) {
        data = null;
        post({
          type: 'error',
          message:
            "We couldn't find any Instagram activity in that. Make sure it's the export from Meta's Accounts Center, downloaded in JSON format (not HTML).",
        });
        return;
      }
      post({ type: 'loaded', years, defaultYear: defaultYear(years), found: data.found });
    } else if (msg.type === 'stats') {
      if (!data) throw new Error('No export loaded.');
      post({ type: 'stats', stats: computeStats(data, msg.year) });
    }
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
