const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
let errors = 0;
function check(file) {
  try {
    esbuild.transformSync(fs.readFileSync(file, 'utf8'), {
      loader: file.endsWith('.tsx') ? 'tsx' : 'ts',
      sourcefile: file,
      jsx: 'automatic',
      target: 'es2022',
      format: 'esm',
      logLevel: 'silent'
    });
  } catch (error) {
    errors++;
    console.error(file, error.message);
  }
}
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (/\.tsx?$/.test(file) && !file.endsWith('.d.ts')) check(file);
  }
}
scan('src');
check('vite.config.ts');
console.log('File con errori sintattici:', errors);
process.exitCode = errors ? 1 : 0;
