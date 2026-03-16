const esbuild = require('esbuild');

const shared = {
  entryPoints: ['src/index.js'],
  bundle: true,
  target: ['es2020'],
};

async function build() {
  // IIFE bundle (global AlkePulse)
  await esbuild.build({
    ...shared,
    outfile: 'dist/alke-pulse.js',
    format: 'iife',
    globalName: 'AlkePulse',
  });

  // Minified IIFE
  await esbuild.build({
    ...shared,
    outfile: 'dist/alke-pulse.min.js',
    format: 'iife',
    globalName: 'AlkePulse',
    minify: true,
    legalComments: 'none',
  });

  // ESM bundle
  await esbuild.build({
    ...shared,
    outfile: 'dist/alke-pulse.esm.js',
    format: 'esm',
  });

  const fs = require('fs');
  const stats = fs.statSync('dist/alke-pulse.min.js');
  console.log(`Build complete. Minified size: ${(stats.size / 1024).toFixed(1)}kb`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
