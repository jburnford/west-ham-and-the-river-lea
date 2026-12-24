// Run every scripts/check_*.mjs and summarise. Exit non-zero if any fail.
// `npm test` runs this. Pass --quiet to hide passing checks' output.
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const quiet = process.argv.includes('--quiet');
const checks = readdirSync(here)
  .filter((f) => /^check_.*\.mjs$/.test(f))
  .sort();
// The checks only read, so a few run side by side; the report keeps their order.
const AT_ONCE = 4;
function run(file) {
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(here, file)], { timeout: 300000 });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('error', (e) => (output += String(e)));
    child.on('close', (code) =>
      done({ file, ok: code === 0, output, seconds: ((Date.now() - started) / 1000).toFixed(1) })
    );
  });
}
const results = new Array(checks.length);
let next = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (next < checks.length) {
      const i = next++;
      results[i] = await run(checks[i]);
    }
  })
);
for (const { file, ok, output: text } of results)
  if (!ok || !quiet) {
    const output = text.trim().split('\n');
    // On failure show the assertion message and the first stack frame, not the JSON dumps or Node banner.
    const shown = ok
      ? output.slice(-1)
      : output
          .filter((l) => /Error|assert|Stale|expected|actual|at file:/.test(l) && !/node:internal/.test(l))
          .slice(0, 6);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${file}\n  ${shown.join('\n  ')}`);
  }
const failed = results.filter((r) => !r.ok);
console.log(
  `\n${results.length - failed.length}/${results.length} checks passed` +
    (failed.length ? `; failing: ${failed.map((r) => r.file).join(', ')}` : '')
);
process.exit(failed.length ? 1 : 0);
