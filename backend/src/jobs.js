import cron from 'node-cron';
import { refreshIndex } from './connectors/animeflv.js';
import { listMedia } from './metadata.js';
import { resolveCache, sourceCache, metaCache } from './cache.js';

export function startJobs(log = console) {
  cron.schedule('*/30 * * * *', async () => {
    try {
      const r = await refreshIndex();
      log.info?.(`[jobs] índice: ${r.indexed}`);
    } catch (e) {
      log.warn?.(`[jobs] ${e.message}`);
    }
  });
  cron.schedule('0 * * * *', async () => {
    for (const sort of ['TRENDING_DESC', 'POPULARITY_DESC']) {
      try {
        await listMedia({ sort: [sort], perPage: 30 });
      } catch {}
    }
  });
  cron.schedule('*/5 * * * *', () => {
    resolveCache.flushAll();
    sourceCache.flushAll();
  });
  cron.schedule('0 */6 * * *', () => metaCache.flushAll());
}
