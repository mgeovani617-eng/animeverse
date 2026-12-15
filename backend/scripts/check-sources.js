import { getEpisodes, getServers, matchTitle, ensureIndex } from '../src/connectors/animeflv.js';
import { resolve } from '../src/resolvers/index.js';

const probes = process.argv.slice(2).length ? process.argv.slice(2) : ['Shingeki no Kyojin', 'One Piece'];
await ensureIndex();

for (const title of probes) {
  const hit = await matchTitle([title]);
  if (!hit) {
    console.log(`x ${title}: sin coincidencia`);
    continue;
  }
  const episodes = await getEpisodes(hit.slug);
  if (!episodes.length) {
    console.log(`x ${title}: sin episodios`);
    continue;
  }
  const { servers, languages } = await getServers(hit.slug, episodes[0].number);
  let ok = 0;
  for (const server of servers.slice(0, 4)) {
    const res = await resolve(server.url);
    if (res.kind !== 'embed') ok++;
    console.log(`  ${res.kind === 'embed' ? '~' : 'v'} ${server.label} -> ${res.kind} ${res.url || ''}`);
  }
  console.log(`${ok ? 'v' : 'x'} ${title}: ${ok}/${servers.length} directas, idiomas=${languages.join(',')}`);
}
