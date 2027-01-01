import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);

test('오프라인 저장 목록에 모든 앱 파일이 있다', () => {
  const source = readFileSync(new URL('sw.js', root), 'utf8');
  const assets = [...source.match(/ASSETS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const path of assets) assert.ok(existsSync(new URL(path, root)), `${path} 없음`);

  const appFiles = [
    ...readdirSync(root).filter((f) => /\.(html|css|js|webmanifest)$/.test(f) && f !== 'sw.js'),
    ...readdirSync(new URL('icons/', root)).map((f) => `icons/${f}`),
  ];
  for (const path of appFiles) assert.ok(assets.includes(path), `${path} 누락`);
});
