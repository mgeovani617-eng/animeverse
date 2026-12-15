import test from 'node:test';
import assert from 'node:assert/strict';
import { unpack, findPlaylist } from '../src/resolvers/packer.js';

test('desempaqueta y extrae el m3u8', () => {
  const packed =
    "eval(function(p,a,c,k,e,d){e=function(c){return c.toString(36)};if(!''.replace(/^/,String)){while(c--){d[c.toString(a)]=k[c]||c.toString(a)}k=[function(e){return d[e]}];e=function(){return'\\\\w+'};c=1};while(c--){if(k[c]){p=p.replace(new RegExp('\\\\b'+e(c)+'\\\\b','g'),k[c])}}return p}('0 1={\"2\":[{\"3\":\"4://5.6/7/8.9\"}]}',10,10,'var|sources|file|https|cdn|host|com|hls|master|m3u8'.split('|'),0,{}))";
  const code = unpack(packed);
  assert.ok(code.includes('m3u8'));
  assert.equal(findPlaylist(code), 'https://cdn.host.com/hls/master.m3u8');
});

test('null sin bloque empaquetado', () => {
  assert.equal(unpack('<html></html>'), null);
});
