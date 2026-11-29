// Copies the three.js files the site imports from node_modules/three into vendor/three (three.js is MIT-licensed).
// The vendored copy is git-ignored: it is large and reproducible.
//   npm install        (installs three@0.187.0, see package.json)
//   node tools/vendor-three.mjs
import { copyFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(site, 'node_modules', 'three');
const to = join(site, 'vendor', 'three');
const FILES = [
  'LICENSE', 'build/three.module.js', 'build/three.core.js',
  'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js', 'examples/jsm/utils/SkeletonUtils.js',
];

if (!existsSync(join(from, 'package.json'))) {
  console.error('three is not installed here. Run `npm install` in the site folder first (it installs three@0.187.0).');
  process.exit(1);
}
const version = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')).version;
if (version !== '0.187.0') console.warn(`warning: the site was built and tested with three 0.187.0, you have ${version}`);
for (const f of FILES) {
  const dest = join(to, f);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(from, f), dest);
}
console.log(`copied ${FILES.length} files from three ${version} into vendor/three`);
