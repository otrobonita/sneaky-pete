// Runs the example in README.md, section "Try it", and checks what the README and
// VERIFICATION.md say about it: the exit codes, the first finding, and the JSON report
// byte for byte. Run it after the build: npm run example:check
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EXPECTED_BYTES = 21576;
const EXPECTED_SHA256 = 'c09dcc04688f12403a3bdb06180a298e1d34ea67a03e93e596eb5fded418c9d9';
const NOW = '2026-12-19T10:00:00Z';
const bin = join('dist', 'src', 'surfaces', 'bin.js');

function run(...args) {
  const result = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

const problems = [];
const demo = mkdtempSync(join(tmpdir(), 'sneaky-pete-demo-'));
try {
  const generated = run('bench', 'generate', '--entry', 'SP-41', '--seed', '3', '--out', demo);
  if (generated.status !== 0) problems.push(`bench generate exited with ${generated.status}: ${generated.stderr}`);

  const vulnerable = run('scan', join(demo, 'vulnerable'), '--now', NOW);
  if (vulnerable.status !== 1) problems.push(`the scan of the vulnerable twin exited with ${vulnerable.status}, not 1`);
  if (!vulnerable.stdout.includes('Fix first: SP-41 at bin/deploy.sh:6.')) {
    problems.push('the report of the vulnerable twin does not name SP-41 at bin/deploy.sh:6');
  }

  const fixed = run('scan', join(demo, 'fixed'), '--now', NOW);
  if (fixed.status !== 0) problems.push(`the scan of the fixed twin exited with ${fixed.status}, not 0`);

  const json = run('scan', join(demo, 'vulnerable'), '--json', '--now', NOW);
  const bytes = Buffer.byteLength(json.stdout, 'utf8');
  const sha256 = createHash('sha256').update(json.stdout, 'utf8').digest('hex');
  if (bytes !== EXPECTED_BYTES || sha256 !== EXPECTED_SHA256) {
    problems.push(`the JSON report has ${bytes} bytes and SHA-256 ${sha256}, not ${EXPECTED_BYTES} bytes and ${EXPECTED_SHA256}`);
  }
} finally {
  rmSync(demo, { recursive: true, force: true });
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`README example: ${problem}`);
  process.exit(1);
}
console.log(`README example: as documented, and the JSON report is the same ${EXPECTED_BYTES} bytes.`);
