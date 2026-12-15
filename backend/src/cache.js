import NodeCache from 'node-cache';

export const metaCache = new NodeCache({ stdTTL: 1800, checkperiod: 120, useClones: false });
export const sourceCache = new NodeCache({ stdTTL: 600, checkperiod: 120, useClones: false });
export const resolveCache = new NodeCache({ stdTTL: 2400, checkperiod: 300, useClones: false });
export const catalogIndex = new NodeCache({ stdTTL: 21600, checkperiod: 600, useClones: false });

export function memo(cache, key, producer) {
  const hit = cache.get(key);
  if (hit !== undefined) return Promise.resolve(hit);
  return producer().then((value) => {
    if (value !== undefined && value !== null) cache.set(key, value);
    return value;
  });
}
