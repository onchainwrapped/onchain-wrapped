import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'public', 'assets', '3d');
const OUT = join(ROOT, 'onchain-art', '3d');

const MODELS = [
  { index: 0, id: 'base', file: 'yapper_base.glb' },
  { index: 1, id: 'crown', file: 'prop_crown.glb' },
  { index: 2, id: 'sailcrown', file: 'prop_sailcrown.glb' },
  { index: 3, id: 'dragon', file: 'prop_dragon.glb' },
  { index: 4, id: 'mechwings', file: 'prop_mechwings.glb' },
  { index: 5, id: 'trident', file: 'prop_trident.glb' },
  { index: 6, id: 'phoenix', file: 'prop_phoenix.glb' },
  { index: 7, id: 'sword', file: 'prop_sword.glb' }
];

mkdirSync(OUT, { recursive: true });

const models = [];
for (const model of MODELS) {
  const from = join(SRC, model.file);
  const to = join(OUT, model.file);
  copyFileSync(from, to);
  const bytes = readFileSync(from);
  const copied = readFileSync(to);
  if (!bytes.equals(copied)) throw new Error(`copy mismatch ${model.file}`);
  models.push({
    layerId: 8,
    index: model.index,
    colorwayIndex: 0,
    id: model.id,
    file: `3d/${model.file}`,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex')
  });
}

await esbuild.build({
  entryPoints: [join(ROOT, 'public', 'onchain-viewer3d.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: join(OUT, 'viewer.js'),
  minify: true,
  legalComments: 'none'
});

const viewer = readFileSync(join(OUT, 'viewer.js'));
if (viewer.includes(Buffer.from('</script>'))) throw new Error('viewer bundle contains </script>');
if (viewer.includes(Buffer.from('src="http')) || viewer.includes(Buffer.from("src='http"))) {
  throw new Error('viewer bundle loads a remote script');
}

const manifest = {
  viewer: {
    layerId: 9,
    index: 0,
    colorwayIndex: 0,
    file: '3d/viewer.js',
    bytes: viewer.length,
    sha256: createHash('sha256').update(viewer).digest('hex')
  },
  models
};
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`models=${models.length} modelBytes=${models.reduce((n, m) => n + m.bytes, 0)} viewerBytes=${viewer.length}`);
