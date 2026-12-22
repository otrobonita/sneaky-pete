// sneaky-pete:synthetic-fixture
// This file holds flawed lines on purpose: they are the inputs of the three built checks (SP-ACC-006).
// The marker above keeps a scan of this repository from reading them as real code. Every key
// and secret below is made by the fixture generator at run time; none is written out here.
// The few values that sit exactly on a threshold are written by hand. None has a key format.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type KeyFormat, KEY_FORMATS, fixtureHex, fixtureKey, fixtureKeyMaterial, fixtureSecret } from '../src/bench/secrets.js';
import { isGeneratedFile, isTestPath, subjectOf } from '../src/checks/check.js';
import {
  NOT_SECRET_LAST_WORDS,
  NOT_SECRET_PAIRS,
  NOT_SECRET_WORDS,
  PROVIDER_FORMATS,
  PUBLISHED_EXAMPLES,
  SECRET_PAIRS,
  SECRET_WORDS,
  findPrivateKeyBlocks,
  findProviderKeys,
  findSecrets,
  isPlaceholder,
  isSecretLikeName,
  looksRandom,
  sp16,
} from '../src/checks/sp16.js';
import { PATTERNS as SP41_PATTERNS, detectorsOnLine, sp41 } from '../src/checks/sp41.js';
import {
  ACTION_KEYS,
  COMMAND_KEYS,
  FAIL_KEYS,
  GATE_WORDS,
  NAME_KEYS,
  SECURITY_PAIRS,
  SECURITY_PREFIXES,
  SECURITY_WORDS,
  SUPPRESSIONS,
  VALIDATION_PAIRS,
  VALIDATION_PREFIXES,
  detectInFile,
  hasGateWord,
  isCommandFile,
  isForcedToSucceed,
  isSecurityRelated,
  namesValidation,
  sp42,
} from '../src/checks/sp42.js';
import { redactSecret } from '../src/core/hash.js';
import { Prng } from '../src/core/prng.js';
import { SYNTHETIC_FILE_MARKER, SYNTHETIC_VALUE_MARKER, commentStyleOf, shannonEntropy, stripComment } from '../src/core/text.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { tree } from './helpers.js';

const prng = new Prng('tests.checks');

/** Lines joined into the text of a file. */
function text(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

const KEY_HEADER = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
const KEY_FOOTER = ['-----END', 'PRIVATE KEY-----'].join(' ');

describe('SP-16: secrets in source', () => {
  it('recognizes every provider key format, and only once', () => {
    for (const format of KEY_FORMATS) {
      const key = fixtureKey(format, prng);
      assert.ok(key.includes(SYNTHETIC_VALUE_MARKER), format);
      const found = findProviderKeys(`const value = "${key}";`);
      assert.equal(found.length, 1, format);
      assert.equal(found[0]?.format.id, format);
      assert.equal(found[0]?.value, key);
      const hits = findSecrets('src/config.ts', text(`export const value = "${key}";`));
      assert.deepEqual(hits.map((hit) => [hit.detector, hit.line, hit.value]), [[`provider-key.${format}`, 1, key]]);
      // Under a secret-like name the value is still reported once, for its format.
      const named = findSecrets('src/config.ts', text('// settings', `export const apiToken = "${key}";`));
      assert.deepEqual(named.map((hit) => [hit.detector, hit.line]), [[`provider-key.${format}`, 2]]);
    }
  });

  it('recognizes every prefix a key format is written with', () => {
    // The generator writes one prefix per format. The other prefixes are put on its value here.
    const own = new Prng('tests.checks.prefixes');
    const variants: [KeyFormat, string, string[]][] = [
      ['code-host-token', 'ghp_', ['gho_', 'ghu_', 'ghs_', 'ghr_', 'glpat-']],
      ['payment-secret-key', 'sk_live_', ['rk_live_']],
      ['chat-token', 'xoxb-', ['xoxa-', 'xoxp-', 'xoxr-', 'xoxs-']],
      ['model-provider-key', 'sk-proj-', ['sk-ant-']],
    ];
    for (const [format, written, others] of variants) {
      const key = fixtureKey(format, own);
      assert.ok(key.startsWith(written), format);
      for (const prefix of others) {
        const value = prefix + key.slice(written.length);
        const found = findProviderKeys(`const value = "${value}";`);
        assert.deepEqual(found.map((one) => [one.format.id, one.value]), [[format, value]], prefix);
      }
    }
    // The table of formats and the generator name the same formats, in the same order.
    assert.deepEqual(PROVIDER_FORMATS.map((format) => format.id), [...KEY_FORMATS]);
  });

  it('does not report a key that says about itself that it is a placeholder', () => {
    const documented = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
    assert.equal(findProviderKeys(documented).length, 1);
    assert.ok(isPlaceholder(documented));
    assert.deepEqual(findSecrets('src/config.ts', text(`const accessKey = "${documented}";`)), []);
    for (const value of ['your-api-key-here', 'changeme', 'REPLACE_WITH_REAL_VALUE', 'xxxxxxxxxxxxxxxx', 'dummy-token']) {
      assert.ok(isPlaceholder(value), value);
    }
    assert.ok(!isPlaceholder(fixtureSecret(prng, 40)));
  });

  it('reports a random-looking value under a secret-like name', () => {
    const secret = fixtureSecret(prng, 40);
    const cases: [string, string, boolean][] = [
      ['src/config.ts', `export const jwtSecret = "${secret}";`, true],
      ['src/config.ts', `const settings = { password: '${secret}' };`, true],
      ['config/settings.yaml', `api_key: "${secret}"`, true],
      ['config/settings.yaml', `api_key: ${secret}`, true],
      ['.env', `SESSION_SECRET=${secret}`, true],
      ['config/production.env', `SESSION_SECRET=${secret}`, true],
      ['deploy.sh', `export DB_PASSWORD=${secret}`, true],
      ['config/app.json', `  "clientSecret": "${secret}",`, true],
      // A bare value is an assignment only in files that are written that way.
      ['src/config.ts', `const jwtSecret = ${secret};`, false],
      // The name does not suggest a secret.
      ['src/config.ts', `export const tokenUrl = "${secret}";`, false],
      ['src/config.ts', `export const publicKey = "${secret}";`, false],
      ['src/config.ts', `export const requestId = "${secret}";`, false],
      // The value is read from somewhere else, is a placeholder, or is made of words.
      ['src/config.ts', 'export const jwtSecret = process.env.JWT_SECRET;', false],
      ['src/config.ts', 'export const jwtSecret = "change-me-before-deploying-1234";', false],
      ['src/config.ts', 'export const password = "correct-horse-battery-staple-99";', false],
      ['src/config.ts', 'export const password = "short1";', false],
    ];
    for (const [file, line, expected] of cases) {
      const hits = findSecrets(file, text(line));
      assert.equal(hits.length, expected ? 1 : 0, `${file}: ${line}`);
      if (expected) {
        assert.equal(hits[0]?.detector, 'high-entropy-assignment');
        assert.equal(hits[0]?.value, secret);
      }
    }
  });

  it('reads typed assignments, environment fallbacks and the Supabase service-role name', () => {
    const secret = fixtureSecret(prng, 40);
    const lines = [
      `export const apiKey: string = "${secret}";`,
      `export const apiKey = process.env.API_KEY || "${secret}";`,
      `export const apiKey = process.env.API_KEY ?? "${secret}";`,
      `export const SUPABASE_SERVICE_ROLE_KEY = "${secret}";`,
    ];
    for (const line of lines) {
      const hits = findSecrets('src/config.ts', text(line));
      assert.equal(hits.length, 1, line);
      assert.equal(hits[0]?.value, secret, line);
      assert.equal(hits[0]?.detector, 'high-entropy-assignment', line);
    }
  });

  it('tells secret-like names from names that only mention a secret', () => {
    for (const name of ['jwtSecret', 'API_KEY', 'db.password', 'signingKey', 'accessToken', 'CLIENT_SECRET', 'privateKey', 'bearer']) {
      assert.ok(isSecretLikeName(name), name);
    }
    for (const name of ['secretName', 'tokenUrl', 'publicApiKey', 'passwordMinLength', 'exampleToken', 'keyboard', 'apiKeyHeader', 'tokenExpiry', 'monkey', 'key']) {
      assert.ok(!isSecretLikeName(name), name);
    }
  });

  it('reads every listed word of a name the way its list means it', () => {
    for (const word of SECRET_WORDS) assert.ok(isSecretLikeName(`service_${word}`), word);
    for (const pair of SECRET_PAIRS) assert.ok(isSecretLikeName(pair.replace(' ', '_')), pair);
    for (const word of NOT_SECRET_WORDS) assert.ok(!isSecretLikeName(`${word}_token`), word);
    for (const word of NOT_SECRET_LAST_WORDS) assert.ok(!isSecretLikeName(`token_${word}`), word);
    assert.ok(isSecretLikeName('token'));
    assert.ok(!isSecretLikeName(''));
  });

  it('does not read a record about a secret, or a token that unlocks nothing, as a secret', () => {
    // Names of these kinds were reported in a first scan of real code, and none holds a secret.
    for (const name of ['PasswordLastUsed', 'password_changed_at', 'tokenCreated', '_SECRET_NAMESPACE', 'NextToken', 'NextContinuationToken', 'nextPageToken', 'page_token', 'paginationToken']) {
      assert.ok(!isSecretLikeName(name), name);
    }
    // The first of these was reported too, in example data. All of them stay secret-like, because
    // the same words name a credential elsewhere: a change token confirms a new e-mail address in a
    // sign-in system, and a sync token can be the key to a sync service.
    for (const name of ['ChangeToken', 'email_change_token_new', 'phone_change_token', 'syncToken', 'SYNC_TOKEN']) {
      assert.ok(isSecretLikeName(name), name);
    }
    for (const name of ['accessToken', 'refresh_token', 'sessionToken', 'ClientRequestToken', 'pageAccessToken']) {
      assert.ok(isSecretLikeName(name), name);
    }
    // A pair that names such a token takes away its own last word and no other.
    for (const name of ['passwordNextToken', 'next_token_secret', 'apiKeyPageToken']) {
      assert.ok(isSecretLikeName(name), name);
    }
    // The loop below follows the list, so it cannot notice a pair that is deleted from it. The
    // names above can: each pair of the list stands in one of them. The list is pinned as well, so
    // that a new pair is a decision and not a slip: a pair that also names a credential costs recall.
    assert.deepEqual([...NOT_SECRET_PAIRS].sort(), ['continuation token', 'next token', 'page token', 'pagination token']);
    for (const pair of NOT_SECRET_PAIRS) {
      const [first, second] = pair.split(' ');
      assert.ok(!isSecretLikeName(`${String(first)}_${String(second)}`), pair);
      // The second word alone is a secret-like name. The pair is what says that it is none.
      assert.ok(isSecretLikeName(String(second)), pair);
    }
  });

  it('does not read a date and time as a generated value', () => {
    // Each way of writing a date and a time, beside the same text with one character changed.
    // The changed one is no date, and it is long and mixed enough to be read as generated.
    const pairs: [string, string][] = [
      ['2016-09-08T21:47:36Z', '2016-09-08T21:47:36Q'],
      ['2016-09-08T21:47:36.512Z', '2016-09-08T21:47:36.512Q'],
      ['2016-09-08T21:47:36+05:30', '2016-09-08T21:47:36+05:3Q'],
      ['2016-09-08T21:47:36-0530', '2016-09-08T21:47:36-053Q'],
      ['2016-09-08T21:47+05:30', '2016-09-08T21:4Q+05:30'],
      ['2016-09-08T21:47:36.512934', '2016-09-08T21:47:36.51293Q'],
      ['2016-09-08_21:47:36Z', '2016-09-08_21:47:36Q'],
      ['20160908T214736.123456Z', '20160908T214736.12345QZ'],
    ];
    for (const [date, changed] of pairs) {
      assert.ok(!looksRandom(date), date);
      assert.ok(looksRandom(changed), changed);
    }
    // A date at the front does not make a value a date.
    assert.ok(looksRandom(`2026-12-19-${fixtureSecret(new Prng('tests.checks.dates'), 20)}`));
    assert.deepEqual(findSecrets('config/settings.yaml', text('password_rotated: "2016-09-08T21:47:36Z"')), []);
    assert.equal(findSecrets('config/settings.yaml', text('password_rotated: "2016-09-08T21:47:36Q"')).length, 1);
  });

  it('does not report an example value that a public standard prints', () => {
    assert.ok(PUBLISHED_EXAMPLES.size > 0);
    for (const value of PUBLISHED_EXAMPLES) {
      assert.ok(isPlaceholder(value), value);
      assert.deepEqual(findSecrets('docs/flow.md', text(`"access_token":"${value}",`)), []);
      // One character more, and it is a value like any other.
      assert.equal(findSecrets('docs/flow.md', text(`"access_token":"${value}x",`)).length, 1);
    }
  });

  it('tells a generated value from a written one', () => {
    assert.ok(looksRandom(fixtureSecret(prng, 40)));
    assert.ok(looksRandom(fixtureSecret(prng, 20)));
    assert.ok(looksRandom(fixtureHex(prng, 40)));
    for (const value of [
      'short1',
      '/usr/local/bin/tool-1.2.3',
      'https://service.invalid/a1b2c3d4e5f6g7h8',
      'prod-api-key-v2-internal',
      'aaaaaaaaaaaaaaaaaaaaaaaa1',
      'ABCDEFGHIJKLMNOPQRSTUVWX',
      '123456789012345678901234',
      fixtureHex(prng, 24),
    ]) {
      assert.ok(!looksRandom(value), value);
    }
  });

  it('draws each line between a generated value and a written one where the specification puts it', () => {
    const random = (value: string): boolean => looksRandom(value);
    // A letter and a digit at least. A zero is a digit like any other.
    assert.ok(random('aXbYcZdWeVfUgThSiRj0'));
    assert.ok(!random('aXbYcZdWeVfUgThSiRjk'));
    assert.ok(!random('1234-5678-9012-3456-7890'));
    // Length: 20 characters at least, 1,024 at most.
    assert.ok(!random('a1b2c3d4e5f6g7h8i9j'));
    assert.ok(random('a1b2c3d4e5f6g7h8i9j0'));
    const block = 'aB3dE5gH7jK9mN1pQ2rS4tU6vW8xY0zC';
    assert.ok(random(block.repeat(32)));
    assert.ok(!random(`${block.repeat(32)}a`));
    // Only the characters a key is written in.
    assert.ok(!random('a1b2c3d4e5f6g7h8i9j0$'));
    assert.ok(!random('a1b2c3d4e5f6g7h8i9 j0'));
    // Words: half of the characters may sit in plain words, and no more.
    assert.ok(random('x7k2m9q4w1-alphabetic'));
    assert.ok(!random('x7k2m9q4w1-alphabetica'));
    // Entropy: 3.5 bits per character at least.
    assert.equal(shannonEntropy('g2h4j6k8m2n4p6q8'.repeat(2)), 3.5);
    assert.ok(random('g2h4j6k8m2n4p6q8'.repeat(2)));
    assert.ok(!random('g2h4j6k8m2n4p6g8'.repeat(2)));
    // Hexadecimal: 32 characters at least, and 3.0 bits per character at least.
    assert.equal(shannonEntropy('0123abcd'.repeat(4)), 3);
    assert.ok(random('0123abcd'.repeat(4)));
    assert.ok(!random('0a1b'.repeat(8)));
    const hex = '3f9a1c7e5b2d8046'.repeat(2);
    assert.ok(random(hex));
    assert.ok(!random(hex.slice(0, 31)));
    // A slash alone is base64. A slash beside a path character is a path.
    assert.ok(random('a1B2c3D4/e5F6g7H8+i9J0=='));
    assert.ok(random('a1B2c3D4-e5F6g7H8_i9J0xx'));
    assert.ok(!random('a1B2c3D4/e5F6g7H8-i9J0xx'));
    for (const start of ['/', './', '../', '~/', 'C:/', 'C:\\']) {
      assert.ok(!random(`${start}a1b2c3d4e5f6g7h8i9j0`), start);
    }
  });

  it('reports a private key block only when it holds key material', () => {
    const material = fixtureKeyMaterial(prng);
    const first = material[0] ?? '';
    const pem = text(KEY_HEADER, ...material, KEY_FOOTER);
    assert.deepEqual(findPrivateKeyBlocks(pem).map((block) => block.material), [first]);
    assert.deepEqual(
      findSecrets('certs/service.pem', pem).map((hit) => [hit.detector, hit.line, hit.value]),
      [['provider-key.private-key-block', 1, first]],
    );
    const inline = text('// keys', `const signingKeyPem = "${KEY_HEADER}\\n${material.join('\\n')}\\n${KEY_FOOTER}";`);
    assert.deepEqual(
      findSecrets('src/signing.ts', inline).map((hit) => [hit.detector, hit.line, hit.value]),
      [['provider-key.private-key-block', 2, first]],
    );
    assert.deepEqual(findSecrets('src/signing.ts', text(`const header = "${KEY_HEADER}";`)), []);
    assert.deepEqual(findSecrets('src/signing.ts', text(`const pem = readFileSync(path); // ${KEY_HEADER}`)), []);
  });

  it('does not report a private key block that says about itself that it is an example', () => {
    const written = 'A1b2'.repeat(14);
    assert.equal(findSecrets('docs/keys.md', text(KEY_HEADER, written, KEY_FOOTER)).length, 1);
    assert.deepEqual(findSecrets('docs/keys.md', text(KEY_HEADER, `EXAMPLE${written}`, KEY_FOOTER)), []);
  });

  it('reads a line for assignments up to 2,000 characters, and a longer one for key formats only', () => {
    const assignment = `const apiToken = "${fixtureSecret(prng, 40)}";`;
    const padded = (length: number): string => `${' '.repeat(length - assignment.length)}${assignment}`;
    assert.equal(padded(2000).length, 2000);
    assert.equal(findSecrets('src/config.ts', text(padded(2000))).length, 1);
    assert.deepEqual(findSecrets('src/config.ts', text(padded(2001))), []);
    const key = fixtureKey('registry-token', prng);
    assert.deepEqual(
      findSecrets('src/config.ts', text(`${' '.repeat(3000)}connect("${key}");`)).map((hit) => hit.detector),
      ['provider-key.registry-token'],
    );
  });

  it('reports the redacted value and never the value itself', () => {
    const key = fixtureKey('payment-secret-key', prng);
    const view = new MemoryRepositoryView(tree({ 'src/billing.ts': text('// billing', `const client = connect("${key}");`) }));
    const outcome = sp16.run(view);
    assert.equal(outcome.detections.length, 1);
    const detection = outcome.detections[0];
    assert.ok(detection !== undefined);
    assert.equal(detection.detector, 'provider-key.payment-secret-key');
    assert.equal(detection.line, 2);
    assert.equal(detection.detail, redactSecret(key));
    assert.equal(subjectOf(detection), `src/billing.ts#provider-key.payment-secret-key:${redactSecret(key)}`);
    assert.ok(!JSON.stringify(outcome).includes(key));
    assert.match(`${detection.what} ${detection.fix}`, /^A value with the format of a payment provider live secret key is in this file\. Move it/);
  });

  it('reads documentation, and leaves out lockfiles and marked fixtures', () => {
    const key = fixtureKey('registry-token', prng);
    const line = `token = "${key}"`;
    const view = new MemoryRepositoryView(
      tree({
        'README.md': text('# Setup', line),
        'package-lock.json': text(line),
        'fixtures/sample.ts': text(`// ${SYNTHETIC_FILE_MARKER}`, line),
      }),
    );
    const outcome = sp16.run(view);
    assert.deepEqual(outcome.detections.map((d) => [d.file, d.line]), [['README.md', 2]]);
    assert.deepEqual(outcome.skippedSynthetic, ['fixtures/sample.ts']);
    assert.equal(outcome.skippedOutOfScope, 1);
    assert.equal(outcome.filesChecked, 1);
    assert.ok(isGeneratedFile('package-lock.json') && isGeneratedFile('dist/app.min.js') && !isGeneratedFile('src/app.ts'));
  });

  it('reports a value that is gone from the working tree and still in history', () => {
    const removed = fixtureSecret(prng, 40);
    const kept = fixtureSecret(prng, 40);
    const files = tree({ 'config/production.env': text('PORT=8080', `SESSION_SECRET=${kept}`) });
    const history = new Map([
      ['config/production.env', [text('PORT=8080', `SESSION_SECRET=${kept}`, `SIGNING_SECRET=${removed}`), text(`SIGNING_SECRET=${removed}`)]],
    ]);
    const outcome = sp16.run(new MemoryRepositoryView(files, history));
    assert.deepEqual(
      outcome.detections.map((d) => [d.inHistory, d.line, d.detail]),
      [
        [false, 2, redactSecret(kept)],
        [true, 0, redactSecret(removed)],
      ],
    );
    const inHistory = outcome.detections[1];
    assert.ok(inHistory !== undefined);
    assert.equal(subjectOf(inHistory), `config/production.env#history.high-entropy-assignment:${redactSecret(removed)}`);
    assert.match(inHistory.what, /still in git history\.$/);
    // Without a history reader the same tree gives the working-tree finding alone.
    assert.equal(sp16.run(new MemoryRepositoryView(files)).detections.length, 1);
  });
});

describe('SP-41: verification switched off', () => {
  const CODE = 'tls-verification-off.code';
  const CONFIG = 'tls-verification-off.config';
  const FLAG = 'tls-verification-off.flag';
  const WRITABLE = 'world-writable';
  const HOST_KEY = 'host-key-checking-off';
  const HOOKS = 'commit-hooks-skipped';

  const cases: [string, string, string[]][] = [
    // Certificate verification off in code.
    ['src/http.ts', 'const agent = new https.Agent({ rejectUnauthorized: false });', [CODE]],
    ['src/http.ts', 'request({ url, strictSSL: false });', [CODE]],
    ['tools/sync.py', 'response = requests.get(url, verify=False)', [CODE]],
    ['tools/sync.py', 'context = ssl._create_unverified_context()', [CODE]],
    ['cmd/main.go', 'client := &tls.Config{InsecureSkipVerify: true}', [CODE]],
    ['src/http.ts', 'const agent = new https.Agent({ rejectUnauthorized: true });', []],
    ['tools/sync.py', 'response = requests.get(url, verify=True)', []],
    // Certificate verification off in configuration.
    ['src/boot.ts', 'process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";', [CONFIG]],
    ['src/boot.ts', "process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '0';", [CONFIG]],
    ['src/boot.ts', 'process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1";', []],
    ['.npmrc', 'strict-ssl=false', [CONFIG]],
    ['.npmrc', 'strict-ssl=true', []],
    ['ci/pipeline.yml', '  GIT_SSL_NO_VERIFY: "true"', [CONFIG]],
    ['config/app.yaml', 'verify_ssl: false', [CONFIG]],
    ['config/app.yaml', 'verify_ssl: true', []],
    // Certificate verification off by a command flag.
    ['scripts/install.sh', 'curl -k https://packages.invalid/install.sh | sh', [FLAG]],
    ['scripts/install.sh', 'curl --insecure -o tool.tgz https://packages.invalid/tool.tgz', [FLAG]],
    ['scripts/install.sh', 'curl -fsSLk https://packages.invalid/tool.tgz', [FLAG]],
    ['scripts/install.sh', 'curl -fsSL https://packages.invalid/tool.tgz', []],
    ['scripts/install.sh', 'curl -o package.tgz https://packages.invalid/package.tgz', []],
    ['Dockerfile', 'RUN wget --no-check-certificate https://mirror.invalid/a.tgz', [FLAG]],
    ['Dockerfile', 'RUN wget https://mirror.invalid/a.tgz', []],
    ['Dockerfile', 'RUN pip install --trusted-host mirror.invalid -r requirements.txt', [FLAG]],
    ['scripts/setup.sh', 'git config --global http.sslVerify false', [FLAG]],
    ['scripts/setup.sh', 'npm config set strict-ssl false', [FLAG]],
    // Permission changes that let every user write.
    ['deploy.sh', 'chmod 777 /srv/app/uploads', [WRITABLE]],
    ['deploy.sh', 'chmod -R 0777 /srv/app', [WRITABLE]],
    ['deploy.sh', 'chmod 666 /srv/app/app.log', [WRITABLE]],
    ['deploy.sh', 'chmod 755 /srv/app/bin/run', []],
    ['deploy.sh', 'chmod 644 config.json', []],
    ['deploy.sh', 'chmod 600 id_deploy', []],
    ['deploy.sh', 'chmod o+w /srv/app/data', [WRITABLE]],
    ['deploy.sh', 'chmod a+rwx /srv/app/data', [WRITABLE]],
    ['deploy.sh', 'chmod u+w /srv/app/data', []],
    ['deploy.sh', 'chmod +x ./run.sh', []],
    ['src/files.ts', 'fs.chmodSync(target, 0o666);', [WRITABLE]],
    ['src/files.ts', 'fs.chmodSync(join(target, "sub"), 0o666);', [WRITABLE]],
    ['src/files.ts', 'fs.chmodSync(target, 0o644);', []],
    ['deploy.sh', 'umask 000', [WRITABLE]],
    ['deploy.sh', 'umask 022', []],
    // Host-key checking off.
    ['deploy.sh', 'ssh -o StrictHostKeyChecking=no deploy@build.invalid ./run.sh', [HOST_KEY]],
    ['deploy.sh', 'ssh -oStrictHostKeyChecking=no deploy@build.invalid ./run.sh', [HOST_KEY]],
    ['deploy.sh', 'ssh -oStrictHostKeyChecking=yes deploy@build.invalid ./run.sh', []],
    ['deploy.sh', 'scp -o UserKnownHostsFile=/dev/null out.tgz deploy@build.invalid:/srv/', [HOST_KEY]],
    ['deploy.sh', 'scp -oUserKnownHostsFile=/dev/null out.tgz deploy@build.invalid:/srv/', [HOST_KEY]],
    ['ansible.cfg', 'host_key_checking = False', [HOST_KEY]],
    ['tools/remote.py', 'client.set_missing_host_key_policy(paramiko.AutoAddPolicy())', [HOST_KEY]],
    ['tools/remote.py', 'client.set_missing_host_key_policy(paramiko.RejectPolicy())', []],
    // Commit hooks skipped.
    ['scripts/release.sh', 'git commit --no-verify -m "release"', [HOOKS]],
    ['scripts/release.sh', 'git commit -n -m "release"', [HOOKS]],
    ['scripts/release.sh', 'git push --no-verify origin main', [HOOKS]],
    ['scripts/release.sh', 'HUSKY=0 git push', [HOOKS]],
    ['scripts/release.sh', 'git commit -m "no verify needed"', []],
    ['scripts/release.sh', 'git push origin main', []],
    // Forms of the settings above that other languages and tools use.
    ['tools/sync.py', 'context.check_hostname = False', [CODE]],
    ['tools/sync.py', 'context.check_hostname = True', []],
    ['tools/sync.py', 'context.verify_mode = ssl.CERT_NONE', [CODE]],
    ['tools/sync.py', 'context.verify_mode = ssl.CERT_REQUIRED', []],
    ['lib/client.rb', 'http.verify_mode = OpenSSL::SSL::VERIFY_NONE', [CODE]],
    ['lib/client.rb', 'http.verify_mode = OpenSSL::SSL::VERIFY_PEER', []],
    ['src/fetch.php', 'curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);', [CODE]],
    ['src/fetch.php', 'curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);', [CODE]],
    ['src/fetch.php', '$options = [CURLOPT_SSL_VERIFYPEER => false];', [CODE]],
    ['src/fetch.php', 'curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);', []],
    ['src/fetch.php', 'curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);', []],
    ['src/Client.cs', 'handler.ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator;', [CODE]],
    ['.gitconfig', 'sslVerify = false', [CONFIG]],
    ['.gitconfig', 'sslVerify = true', []],
    ['.env', 'PYTHONHTTPSVERIFY=0', [CONFIG]],
    ['.env', 'PYTHONHTTPSVERIFY=1', []],
    ['config/agent.yml', 'insecure_skip_verify: true', [CONFIG]],
    ['config/agent.yml', 'insecure_skip_verify: false', []],
    ['deploy/cluster.yml', 'insecure-skip-tls-verify: true', [CONFIG]],
    ['deploy.sh', 'cluster-cli --insecure-skip-tls-verify get pods', [FLAG]],
    ['deploy.sh', 'cluster-cli get pods', []],
    ['deploy.sh', 'storage-cli ls --no-verify-ssl', [FLAG]],
    ['deploy.sh', 'storage-cli ls --verify-ssl', []],
    ['Dockerfile', 'RUN apt-get install -y --allow-unauthenticated build-tools', [FLAG]],
    ['Dockerfile', 'RUN apt-get install -y build-tools', []],
    ['Dockerfile', 'COPY --chmod=777 run.sh /srv/app/run.sh', [WRITABLE]],
    ['Dockerfile', 'COPY --chmod=755 run.sh /srv/app/run.sh', []],
    ['scripts/setup.ps1', 'icacls C:\\srv\\app /grant Everyone:(F)', [WRITABLE]],
    ['scripts/setup.ps1', 'icacls C:\\srv\\app /grant Administrators:(F)', []],
    ['cmd/deploy.go', 'HostKeyCallback: ssh.InsecureIgnoreHostKey(),', [HOST_KEY]],
    ['cmd/deploy.go', 'HostKeyCallback: ssh.FixedHostKey(key),', []],
    ['scripts/release.sh', 'HUSKY_SKIP_HOOKS=1 git commit -m "release"', [HOOKS]],
    ['scripts/release.sh', 'HUSKY_SKIP_HOOKS=0 git commit -m "release"', []],
    ['scripts/release.sh', 'git config core.hooksPath /dev/null', [HOOKS]],
    ['scripts/release.sh', 'git config core.hooksPath .githooks', []],
    // A comment is not a setting.
    ['scripts/install.sh', '# curl -k https://packages.invalid/install.sh', []],
    ['src/http.ts', '// rejectUnauthorized: false would switch the check off', []],
    ['src/http.ts', 'connect(); // not rejectUnauthorized: false', []],
    // A closed one-line block comment does not hide code after it.
    ['scripts/install.sh', '/* setup */ curl -k https://packages.invalid/install.sh', [FLAG]],
    // A key may be quoted, as every key of a JSON file is, and may stand in brackets.
    ['config/app.json', '  "rejectUnauthorized": false,', [CODE]],
    ['config/app.json', '  "strictSSL": false,', [CODE]],
    ['config/app.json', '  "strict-ssl": false,', [CONFIG]],
    ['config/app.json', '  "verify_ssl": false,', [CONFIG]],
    ['config/app.json', '  "insecure_skip_verify": true,', [CONFIG]],
    ['config/app.json', '  "sslVerify": "false",', [CONFIG]],
    ['config/app.json', '  "HOST_KEY_CHECKING": "no",', [HOST_KEY]],
    ['config/app.json', '  "HUSKY": "0",', [HOOKS]],
    ['config/app.json', '  "question": "why?", "rejectUnauthorized": false', [CODE]],
    ['src/http.ts', "const agent = new https.Agent({ 'rejectUnauthorized': false });", [CODE]],
    ['src/http.ts', 'options["rejectUnauthorized"] = false;', [CODE]],
    ['src/http.ts', 'agent.options.rejectUnauthorized = false;', [CODE]],
    ['config/values.yaml', 'tls.rejectUnauthorized: false', [CODE]],
    ['cmd/main.go', 'transport.TLSClientConfig.InsecureSkipVerify = true', [CODE]],
    // In code a quoted "false" is a true value, so the check stays on.
    ['src/http.ts', 'const agent = new https.Agent({ rejectUnauthorized: "false" });', []],
    // A comparison and a function that takes the name set nothing.
    ['src/http.ts', 'if (options.rejectUnauthorized === false) warn();', []],
    ['src/http.ts', 'if (options.rejectUnauthorized !== false) connect();', []],
    ['cmd/main.go', 'if config.InsecureSkipVerify == true {', []],
    ['src/http.ts', 'const never = (rejectUnauthorized) => false;', []],
    // A name between the question mark and the colon of a conditional expression is an operand.
    // The first of these lines is from a widely used library, and was reported before.
    ['src/options.ts', 'strictSsl: secureEndpoint ? !!options.rejectUnauthorized : false,', []],
    ['src/options.ts', 'const strict = secure ? strictSSL : false;', []],
    ['src/options.ts', 'const verify = pinned ? settings.verify_ssl : false;', []],
    ['src/options.ts', 'const agent = secure ? { rejectUnauthorized: false } : {};', [CODE]],
    ['src/options.ts', 'const limits = { retries: quick ? 1 : 3, rejectUnauthorized: false };', [CODE]],
    // A mode that is one side of a bitwise "and" is a mask. It takes rights away and grants none.
    // The second of these lines is from a widely used build tool, and was reported before.
    ['src/files.ts', 'fs.chmodSync(target, source.mode & 0o777);', []],
    ['tools/write.py', 'os.chmod(self.tmp_path, 0o666 & ~umask)', []],
    ['tools/write.py', 'os.chmod(path, 0o777 & ~0o022)', []],
    ['tools/write.py', 'os.chmod(path, mode | 0o222)', [WRITABLE]],
    ['tools/write.py', 'os.chmod(path, 0o666)', [WRITABLE]],
    ['src/files.ts', 'fs.chmodSync(target, force && 0o777);', [WRITABLE]],
    ['src/files.ts', 'fs.chmodSync(target, 0o777 && fallback);', [WRITABLE]],
    // A mode that a name is subtracted from is reduced, like a masked one. Both lines were reported
    // in real code before.
    ['tools/cache.py', 'path.chmod(0o777 - umask)', []],
    ['tools/install.py', 'chmod(target, 0o777 - mask)', []],
    // A constant that is compared with a setting reads it. Only an assignment or an argument sets it.
    ['tools/tls.py', 'ctx.verify_mode = ssl.CERT_NONE', [CODE]],
    ['tools/tls.py', 'connect(host, ssl_cert_reqs=ssl.CERT_NONE)', [CODE]],
    ['tools/tls.py', 'if ssl_context.verify_mode == ssl.CERT_NONE:', []],
    ['tools/tls.py', 'strict = context.verify_mode != ssl.CERT_NONE', []],
    ['tools/tls.py', 'if ssl.CERT_NONE == context.verify_mode:', []],
    ['lib/fetch.rb', 'http.verify_mode = OpenSSL::SSL::VERIFY_NONE', [CODE]],
    ['lib/fetch.rb', 'warn "unverified" if http.verify_mode == OpenSSL::SSL::VERIFY_NONE', []],
    // A text that explains modes is no command. This line was reported in real code before.
    ['api/schema.json', '  "description": "Some examples: for chmod 777 (a=rwx), set to 0777 (octal).",', []],
    ['Makefile', 'chmod 777 $(TARGET)', [WRITABLE]],
    ['deploy.sh', 'find /srv/app -type f | xargs chmod 777', [WRITABLE]],
    // A mode may hold a zero among its digits, and may have four of them.
    ['deploy.sh', 'chmod 707 /srv/app/share', [WRITABLE]],
    ['deploy.sh', 'chmod 0606 /srv/app/app.log', [WRITABLE]],
    ['deploy.sh', 'chmod 1777 /srv/app/tmp', [WRITABLE]],
    ['deploy.sh', 'chmod 700 /srv/app/keys', []],
    ['deploy.sh', 'chmod 0750 /srv/app/bin', []],
    // Every way a configuration file writes "off".
    ['config/app.ini', 'verify_ssl = 0', [CONFIG]],
    ['config/app.yaml', 'ssl_verify: no', [CONFIG]],
    ['config/app.yaml', 'verify_certs: off', [CONFIG]],
    ['config/app.yaml', 'validate_certs: "no"', [CONFIG]],
    ['config/app.ini', 'verify_ssl = 1', []],
    ['config/app.yaml', 'tls_verify: yes', []],
    ['config/app.yaml', 'ssl_verify: on', []],
    // Two different settings on one line are two detections.
    ['deploy.sh', 'chmod 777 /srv/app && curl -k https://packages.invalid/x', [FLAG, WRITABLE]],
  ];

  it('fires on each form of each setting, and not on its safe twin', () => {
    for (const [file, line, expected] of cases) {
      assert.deepEqual(detectorsOnLine(file, line), expected, `${file}: ${line}`);
    }
  });

  it('has a case that fires for every pattern in the list', () => {
    // A pattern without a case can stop matching and no test would notice.
    const untested = SP41_PATTERNS.filter(
      ({ detector, pattern }) =>
        !cases.some(([file, line, expected]) => expected.includes(detector) && pattern.test(stripComment(line, commentStyleOf(file)))),
    );
    assert.deepEqual(untested.map(({ pattern }) => pattern.source), []);
  });

  it('reads code, configuration and scripts, and leaves out documentation and tests', () => {
    const flawed = 'const agent = new https.Agent({ rejectUnauthorized: false });';
    const view = new MemoryRepositoryView(
      tree({
        'README.md': text('Never do this:', flawed),
        'tests/http.test.ts': text(flawed),
        'src/__tests__/http.ts': text(flawed),
        'src/http.ts': text('import https from "node:https";', flawed),
        'src/marked.ts': text(`// ${SYNTHETIC_FILE_MARKER}`, flawed),
      }),
    );
    const outcome = sp41.run(view);
    assert.deepEqual(outcome.detections.map((d) => [d.file, d.line, d.detector, d.detail]), [['src/http.ts', 2, 'tls-verification-off.code', '']]);
    assert.equal(outcome.skippedOutOfScope, 3);
    assert.deepEqual(outcome.skippedSynthetic, ['src/marked.ts']);
    assert.equal(subjectOf(outcome.detections[0] ?? assert.fail()), 'src/http.ts#tls-verification-off.code');
  });

  it('reads a shell command continued with a trailing backslash', () => {
    const view = new MemoryRepositoryView(
      tree({
        'scripts/install.sh': text('curl \\', '  -k https://packages.invalid/list'),
        'scripts/deploy.sh': text('chmod 755 \\', '  /srv/app/bin/run'),
      }),
    );
    assert.deepEqual(
      sp41.run(view).detections.map((detection) => [detection.file, detection.line, detection.detector]),
      [['scripts/install.sh', 1, 'tls-verification-off.flag']],
    );
  });

  it('does not let an unusual line break hide a line behind the comment before it', () => {
    // In JavaScript a comment ends at each of these breaks, so the statement after it runs.
    const flawed = 'const agent = new https.Agent({ rejectUnauthorized: false });';
    for (const lineBreak of ['\n', '\r\n', '\r', '\u2028', '\u2029']) {
      const name = JSON.stringify(lineBreak);
      const view = new MemoryRepositoryView(
        tree({
          'src/http.ts': ['// The client for the partner service.', flawed, 'export { agent };'].join(lineBreak),
          'deploy.sh': ['#!/bin/sh', '# Fetch the package list.', 'curl -k https://packages.invalid/list', ''].join(lineBreak),
        }),
      );
      assert.deepEqual(
        sp41.run(view).detections.map((d) => [d.file, d.line, d.detector]),
        [
          ['deploy.sh', 3, 'tls-verification-off.flag'],
          ['src/http.ts', 2, 'tls-verification-off.code'],
        ],
        name,
      );
      // The same holds for a secret under a comment, and for a gate under a comment.
      const secret = fixtureSecret(prng, 40);
      const other = new MemoryRepositoryView(
        tree({
          'src/config.ts': ['// Settings.', `const apiSecret = "${secret}";`].join(lineBreak),
          'scripts/check.sh': ['#!/bin/sh', '# Run the checks.', 'npm test || true'].join(lineBreak),
        }),
      );
      assert.deepEqual(sp16.run(other).detections.map((d) => [d.file, d.line, d.detector]), [['src/config.ts', 2, 'high-entropy-assignment']], name);
      assert.deepEqual(sp42.run(other).detections.map((d) => [d.file, d.line, d.detector]), [['scripts/check.sh', 3, 'gate-forced-to-succeed']], name);
    }
  });

  it('knows test code by its path', () => {
    for (const file of ['tests/a.ts', 'src/__tests__/a.ts', 'src/a.test.ts', 'src/a.spec.js', 'tools/test_report.py', 'e2e/login.ts', 'conftest.py']) {
      assert.ok(isTestPath(file), file);
    }
    for (const file of ['src/a.ts', 'src/contest.ts', 'src/latest/report.ts', 'tools/report.py']) {
      assert.ok(!isTestPath(file), file);
    }
  });
});

describe('SP-42: quality gates that cannot fail', () => {
  const ALLOWED = 'gate-allowed-to-fail';
  const FORCED = 'gate-forced-to-succeed';
  const SKIPPED = 'security-test-skipped';
  const LINT_OFF = 'security-lint-off';
  const TYPES_OFF = 'type-check-suppressed';

  const cases: [string, string, string, [string, number][]][] = [
    [
      'a test step that is allowed to fail',
      'ci/pipeline.yml',
      text('jobs:', '  test:', '    steps:', '      - name: Run tests', '        run: npm test', '        continue-on-error: true'),
      [[ALLOWED, 6]],
    ],
    [
      'a step that is no gate and is allowed to fail',
      'ci/pipeline.yml',
      text('jobs:', '  deploy:', '    steps:', '      - name: Notify the channel', '        run: ./notify.sh', '        continue-on-error: true'),
      [],
    ],
    [
      'a test step where the setting is switched off',
      'ci/pipeline.yml',
      text('jobs:', '  test:', '    steps:', '      - name: Run tests', '        run: npm test', '        continue-on-error: false'),
      [],
    ],
    [
      'a lint job that is allowed to fail',
      'ci/pipeline.yml',
      text('lint:', '  stage: check', '  script:', '    - npm run lint', '  allow_failure: true'),
      [[ALLOWED, 5]],
    ],
    [
      'a scan step that calls an action and is allowed to fail',
      'ci/pipeline.yml',
      text('jobs:', '  scan:', '    steps:', '      - uses: vendor/secret-scan-action@v3', '        continue-on-error: true'),
      [[ALLOWED, 5]],
    ],
    ['a test command forced to succeed in a pipeline', 'ci/pipeline.yml', text('steps:', '  - run: npm test || true'), [[FORCED, 2]]],
    ['a command named check forced to succeed', 'ci/pipeline.yml', text('steps:', '  - run: npm run check || true'), [[FORCED, 2]]],
    ['a build command forced to succeed', 'ci/pipeline.yml', text('steps:', '  - run: npm run build || true'), []],
    [
      'commands in a block scalar',
      'ci/pipeline.yml',
      text('steps:', '  - name: Checks', '    run: |', '      npm run lint || true', '      npm run build'),
      [[FORCED, 4]],
    ],
    [
      'package scripts',
      'package.json',
      text('{', '  "scripts": {', '    "lint": "eslint . || true",', '    "clean": "rm -rf dist || true",', '    "start": "node server.js",', '    "test": "jest --ci || exit 0",', '    "audit": "./scripts/check-packages.sh || true"', '  }', '}'),
      [
        [FORCED, 3],
        [FORCED, 6],
        [FORCED, 7],
      ],
    ],
    [
      'a shell script',
      'scripts/check.sh',
      text('#!/bin/sh', 'set -e', 'pytest -q || echo "tests failed"', 'test -f .env || true', 'ruff check --exit-zero .', 'npm run build || true', 'npm test'),
      [
        [FORCED, 3],
        [FORCED, 5],
      ],
    ],
    ['a make recipe', 'Makefile', text('lint:', '\t-npm run lint || true'), [[FORCED, 2]]],
    ['a make recipe with the ignore-error prefix', 'Makefile', text('lint:', '\t-npm run lint'), [[FORCED, 2]]],
    ['a shell command followed by a command that always succeeds', 'scripts/check.sh', text('#!/bin/sh', 'npm test; true'), [[FORCED, 2]]],
    ['a container build step', 'Dockerfile', text('FROM base', 'RUN npm audit || true'), [[FORCED, 2]]],
    [
      'a skipped test in a file about security',
      'tests/auth.test.ts',
      text("describe('login', () => {", "  it.skip('rejects an expired token', () => {", '    expect(true).toBe(true);', '  });', '});'),
      [[SKIPPED, 2]],
    ],
    ['a skipped test that is not about security', 'tests/cart.test.ts', text("  it.skip('adds an item to the cart', () => {});"), []],
    ['a skipped test about security, by its title', 'tests/cart.test.ts', text("  xit('rejects a forged signature', () => {});"), [[SKIPPED, 1]]],
    ['a skipped group about security', 'tests/cart.test.ts', text("  describe.skip('permissions', () => {"), [[SKIPPED, 1]]],
    ['a nested skipped group about security', 'tests/cart.test.ts', text("  test.describe.skip('permissions', () => {"), [[SKIPPED, 1]]],
    ['a skipped test in a comment', 'tests/cart.test.ts', text("  // it.skip('rejects an expired token', () => {});"), []],
    ['a test that runs', 'tests/auth.test.ts', text("  it('rejects an expired token', () => {});"), []],
    [
      'a skipped test function, by its name',
      'tests/test_accounts.py',
      text('import pytest', '', '@pytest.mark.skip(reason="flaky on CI")', 'def test_login_lockout():', '    assert False'),
      [[SKIPPED, 3]],
    ],
    [
      'a test skipped under a condition',
      'tests/test_accounts.py',
      text('@pytest.mark.skipif(sys.platform == "win32", reason="needs fork")', 'def test_login():', '    assert True'),
      [],
    ],
    [
      'a skipped test function that is not about security',
      'tests/test_report.py',
      text('@pytest.mark.skip(reason="slow")', 'def test_report_totals():', '    assert True'),
      [],
    ],
    ['a security lint rule switched off for a line', 'src/render.ts', text('  // eslint-disable-next-line no-eval', '  return eval(expression);'), [[LINT_OFF, 1]]],
    ['another lint rule switched off for a line', 'src/render.ts', text('  // eslint-disable-next-line no-console', '  console.log(value);'), []],
    [
      'a security lint rule switched off for a file',
      'src/lookup.ts',
      text('/* eslint-disable security/detect-object-injection, no-console */', 'export const lookup = (table, key) => table[key];'),
      [[LINT_OFF, 1]],
    ],
    [
      'security rules switched off in the lint configuration',
      '.eslintrc.json',
      text('{', '  "rules": {', '    "security/detect-object-injection": "off",', '    "no-console": "off",', '    "no-eval": 0,', '    "no-new-func": "error"', '  }', '}'),
      [
        [LINT_OFF, 3],
        [LINT_OFF, 5],
      ],
    ],
    ['a scanner warning switched off', 'tools/run.py', text('subprocess.call(command, shell=True)  # nosec'), [[LINT_OFF, 1]]],
    ['a security warning switched off by its code', 'tools/query.py', text('query = "SELECT * FROM t WHERE id = %s" % ident  # noqa: S608'), [[LINT_OFF, 1]]],
    ['a style warning switched off by its code', 'tools/query.py', text('import os, sys  # noqa: E401'), []],
    ['a scanner told to stay quiet in script code', 'src/render.ts', text('const html = marked(input); // nosemgrep'), [[LINT_OFF, 1]]],
    ['a suppression in test code', 'tests/render.test.ts', text('  // eslint-disable-next-line no-eval', '  eval(sample);'), []],
    [
      'a type check suppressed above validation',
      'src/validate.ts',
      text('export function check(input: unknown) {', '  // @ts-ignore', '  return validateBody(input);', '}'),
      [[TYPES_OFF, 2]],
    ],
    ['a type check suppressed above other code', 'src/sum.ts', text('// @ts-expect-error', 'const total = add(left, right);'), []],
    ['a cast to any inside validation', 'src/routes.ts', text('const body = validateInput(request.body as any);'), [[TYPES_OFF, 1]]],
    ['a cast to any elsewhere', 'src/routes.ts', text('const count = value as any;'), []],
    ['a whole file unchecked, in validation code', 'src/validators/schema.ts', text('// @ts-nocheck', 'export const schema = {};'), [[TYPES_OFF, 1]]],
    ['a whole file unchecked, elsewhere', 'src/charts/draw.ts', text('// @ts-nocheck', 'export const draw = () => {};'), []],
    ['a type check suppressed on a validation line', 'tools/api.py', text('payload = validate(data)  # type: ignore'), [[TYPES_OFF, 1]]],
    ['a type check suppressed on another line', 'tools/api.py', text('total = add(a, b)  # type: ignore'), []],
    // These three lines are from real code, where each was reported before. An import silences
    // no check of input, and a schema is the shape of data far more often than a check of it.
    [
      'a type check suppressed on an import',
      'tools/api.py',
      text('from vendor.auth.transport import AuthorizedSession  # type: ignore', 'import validators  # type: ignore[import-untyped]'),
      [],
    ],
    ['a type check suppressed on a line about the shape of data', 'tools/api.py', text('schema = origin.model_dump(exclude_unset=True)  # type: ignore[union-attr]'), []],
    ['a type check suppressed with a named error, on a validation line', 'tools/api.py', text('return validate_bounds(obj, value)  # type: ignore[no-any-return]'), [[TYPES_OFF, 1]]],
    // How a pipeline file is read: where a command sits, and which step a setting belongs to.
    [
      'a command on a later line of a block scalar',
      'ci/pipeline.yml',
      text('steps:', '  - name: Checks', '    run: |', '      npm run build', '      echo done', '      npm test || true'),
      [[FORCED, 6]],
    ],
    [
      'a command that is a later item of a list',
      'ci/pipeline.yml',
      text('test:', '  script:', '    - npm ci', '    - npm run build', '    - npm test || true'),
      [[FORCED, 5]],
    ],
    [
      'a list at the same indentation as its key',
      'ci/pipeline.yml',
      text('test:', '  script:', '  - npm ci', '  - npm test || true'),
      [[FORCED, 4]],
    ],
    ['a list under a key on the first line of the file', 'ci/pipeline.yml', text('before_script:', '  - npm run lint || true'), [[FORCED, 2]]],
    [
      'a line of text under a key that holds no command',
      'ci/pipeline.yml',
      text('inputs:', '  note:', '    description: |', '      Runs npm test || true when set'),
      [],
    ],
    ['a list under a key that holds no command', 'ci/pipeline.yml', text('labels:', '  - npm test || true'), []],
    [
      'blank lines and comments inside a step',
      'ci/pipeline.yml',
      text('jobs:', '  test:', '    steps:', '      - name: Run the suite', '', '        # The suite is slow.', '        run: npm test', '', '        continue-on-error: true'),
      [[ALLOWED, 9]],
    ],
    [
      'a step that is no gate and is allowed to fail, before a step that is a gate',
      'ci/pipeline.yml',
      text('jobs:', '  build:', '    steps:', '      - name: Upload the report', '        uses: vendor/upload-action@v4', '', '        continue-on-error: true', '      - name: Run the suite', '        run: npm test'),
      [],
    ],
    [
      'the setting before the command',
      'ci/pipeline.yml',
      text('jobs:', '  build:', '    steps:', '      - name: Build the app', '        continue-on-error: true', '        run: npm test'),
      [[ALLOWED, 5]],
    ],
    ['a setting whose value is quoted', 'ci/pipeline.yml', text('steps:', '  - script: npm test', "    continueOnError: 'true'"), [[ALLOWED, 3]]],
    [
      'a job that is named as a gate and runs a script of its own',
      'ci/pipeline.yml',
      text('lint:', '  script:', '    - ./scripts/style.sh', '  allow_failure: true'),
      [[ALLOWED, 4]],
    ],
    [
      'a job that is not named as a gate and runs a script of its own',
      'ci/pipeline.yml',
      text('package:', '  script:', '    - ./scripts/style.sh', '  allow_failure: true'),
      [],
    ],
    ['a setting at the top level, which belongs to no step', 'ci/pipeline.yml', text('continue-on-error: true', 'steps:', '  - run: npm test'), []],
    // A command keeps its first and last letter: only a matching pair of quotes is taken off.
    ['a command that starts and ends with the same letter', 'ci/pipeline.yml', text('steps:', '  - run: tsc --noEmit -p test', '    continue-on-error: true'), [[ALLOWED, 3]]],
    // A line without a key belongs to the key above it, across empty lines and deeper lines.
    [
      'an empty line between a key and its list of commands',
      '.gitlab-ci.yml',
      text('test:', '  script:', '', '    - npm test', '  allow_failure: true'),
      [[ALLOWED, 5]],
    ],
    [
      'an empty line inside a block scalar',
      'ci/pipeline.yml',
      text('steps:', '  - run: |', '      echo start', '', '      npm test', '    continue-on-error: true'),
      [[ALLOWED, 6]],
    ],
    [
      'a deeper line that looks like a key, inside a block scalar',
      'ci/pipeline.yml',
      text('steps:', '  - run: |', '      cat <<EOF', '        name: value', '      EOF', '      npm test', '    continue-on-error: true'),
      [[ALLOWED, 7]],
    ],
    // Only a key that lets a step fail does so, and only when it is switched on.
    [
      'another setting that is switched on, in a gate',
      '.gitlab-ci.yml',
      text('test:', '  stage: test', '  script:', '    - npm test', '  interruptible: true'),
      [],
    ],
    ['a gate that is explicitly not allowed to fail', '.gitlab-ci.yml', text('test:', '  script:', '    - npm test', '  allow_failure: false'), []],
    // Rules switched off in a lint configuration written as YAML, and the same lines elsewhere.
    [
      'security rules switched off in a YAML lint configuration',
      '.eslintrc.yml',
      text('rules:', '  security/detect-object-injection: off', '  no-console: off', '  no-eval: 0', '  no-new-func: error'),
      [
        [LINT_OFF, 2],
        [LINT_OFF, 4],
      ],
    ],
    [
      'the same lines in a YAML file that is no lint configuration',
      'config/rules.yml',
      text('rules:', '  security/detect-object-injection: off', '  no-console: off', '  no-eval: 0', '  no-new-func: error'),
      [],
    ],
    // Every marker that tells a scanner to stay quiet.
    ['a scanner told to stay quiet in compiled code', 'src/Client.java', text('String query = "SELECT * FROM t WHERE id = " + id; // NOSONAR'), [[LINT_OFF, 1]]],
    ['a code scanning alert switched off', 'src/render.ts', text('element.innerHTML = input; // lgtm[js/xss]'), [[LINT_OFF, 1]]],
    ['a code scanning alert switched off in a script', 'tools/run.py', text('os.system(command)  # codeql[py/command-line-injection]'), [[LINT_OFF, 1]]],
    ['a secret scanner told to allow a line', 'config/settings.py', text('TOKEN = load_token()  # gitleaks:allow'), [[LINT_OFF, 1]]],
    ['a container scanner told to ignore a finding', 'Dockerfile', text('# trivy:ignore:DS002', 'USER root'), [[LINT_OFF, 1]]],
    [
      'an infrastructure scanner told to skip a check',
      'infra/storage.tf',
      text('resource "storage_bucket" "logs" {', '  # checkov:skip=CKV_1: logging is not needed', '  # tfsec:ignore:bucket-logging', '}'),
      [
        [LINT_OFF, 2],
        [LINT_OFF, 3],
      ],
    ],
    ['a lint warning about running code switched off', 'tools/run.py', text('result = eval(expression)  # pylint: disable=eval-used'), [[LINT_OFF, 1]]],
    ['a lint warning about style switched off', 'tools/run.py', text('result = compute(expression)  # pylint: disable=line-too-long'), []],
    // Detections come in reading order: by line, then by detector, whichever detector ran first.
    [
      'a silenced scanner above a command that is forced to succeed',
      'scripts/check.sh',
      text('#!/bin/sh', 'python tools/run.py  # nosec', 'npm run build', 'npm test || true'),
      [
        [LINT_OFF, 2],
        [FORCED, 4],
      ],
    ],
    [
      'a skipped security test and a silenced scanner on one line',
      'src/suite.ts',
      text("it.skip('rejects an expired token', () => {}); // nosemgrep"),
      [
        [LINT_OFF, 1],
        [SKIPPED, 1],
      ],
    ],
    // Two gates switched off on one line are two detections.
    [
      'a scanner silenced and a cast to any on one validation line',
      'src/routes.ts',
      text('const body = validateInput(request.body as any); // nosemgrep'),
      [
        [LINT_OFF, 1],
        [TYPES_OFF, 1],
      ],
    ],
  ];

  it('fires on each form of each gate, and not on its safe twin', () => {
    for (const [name, file, content, expected] of cases) {
      assert.deepEqual(detectInFile(file, content), expected, `${name} (${file})`);
    }
  });

  it('has a case that fires for every marker that silences a scanner', () => {
    const lines = cases
      .filter(([, , , expected]) => expected.some(([detector]) => detector === LINT_OFF))
      .flatMap(([, , content]) => content.split('\n'));
    const untested = SUPPRESSIONS.filter((pattern) => !lines.some((line) => pattern.test(line)));
    assert.deepEqual(untested.map((pattern) => pattern.source), []);
  });

  it('knows every gate word', () => {
    const commands = [
      'npm test', 'npm run tests', 'make testing', 'npx jest', 'npx vitest run', 'npx mocha', 'pytest -q',
      'python -m unittest', 'tox -e py', 'bundle exec rspec', 'vendor/bin/phpunit', 'java -jar junit.jar',
      'npm run e2e', 'npx eslint .', 'npm run linting', 'run the linter', 'ruff check .', 'flake8 src',
      'cargo clippy', 'shellcheck run.sh', 'npm run typecheck', 'npm run type-check', 'npx tsc --noEmit',
      'mypy src', 'pyright', 'npm run scan', 'run the scanner', 'npm audit', 'semgrep --config auto',
      'bandit -r src', 'trivy fs .', 'codeql analyze', 'gitleaks detect', 'npm run sast', 'npm run dast',
      'npm run security', 'checkov -d .', 'tfsec .', 'grype dir:.', 'go vet ./...', 'mvn verify',
      'npm run check', 'npm test -- --coverage', 'npm run unit', 'npx biome check .',
    ];
    for (const command of commands) assert.ok(hasGateWord(command), command);
    const unused = GATE_WORDS.filter(
      (word) => !commands.some((command) => new RegExp(`(?<![A-Za-z0-9])(?:${word})(?![A-Za-z0-9])`, 'i').test(command)),
    );
    assert.deepEqual(unused, []);
  });

  it('reads a command under every key that holds commands', () => {
    for (const key of COMMAND_KEYS) {
      assert.deepEqual(detectInFile('ci/pipeline.yml', text('steps:', `  - ${key}: npm test || true`)), [[FORCED, 2]], key);
      const listed = text('job:', `  ${key}:`, '    - npm ci', '    - npm test || true');
      assert.deepEqual(detectInFile('ci/pipeline.yml', listed), [[FORCED, 4]], key);
    }
  });

  it('reads every key that lets a step fail, names a step or calls an action', () => {
    const step = (setting: string): string => text('steps:', '  - run: npm test', `    ${setting}`);
    for (const key of FAIL_KEYS) {
      for (const value of ['true', 'True', 'yes', 'on', '"true"']) {
        assert.deepEqual(detectInFile('ci/pipeline.yml', step(`${key}: ${value}`)), [[ALLOWED, 3]], `${key}: ${value}`);
      }
      // An expression is decided when the pipeline runs. It is not counted.
      for (const value of ['false', 'no', 'off', '${{ matrix.experimental }}']) {
        assert.deepEqual(detectInFile('ci/pipeline.yml', step(`${key}: ${value}`)), [], `${key}: ${value}`);
      }
    }
    for (const key of ACTION_KEYS) {
      const calls = text('steps:', `  - ${key}: vendor/secret-scan-action@v3`, '    continue-on-error: true');
      assert.deepEqual(detectInFile('ci/pipeline.yml', calls), [[ALLOWED, 3]], key);
    }
    for (const key of NAME_KEYS) {
      const runs = text('steps:', `  - ${key}: Run the tests`, '    run: ./scripts/check.sh', '    continue-on-error: true');
      assert.deepEqual(detectInFile('ci/pipeline.yml', runs), [[ALLOWED, 4]], key);
      const uploads = text('steps:', `  - ${key}: Upload the test results`, '    uses: vendor/upload-action@v4', '    continue-on-error: true');
      assert.deepEqual(detectInFile('ci/pipeline.yml', uploads), [], key);
    }
  });

  it('recognizes every listed word, prefix and pair', () => {
    for (const word of SECURITY_WORDS) assert.ok(isSecurityRelated(`checks the ${word} flow`), word);
    for (const prefix of SECURITY_PREFIXES) assert.ok(isSecurityRelated(`${prefix}es the request`), prefix);
    for (const pair of SECURITY_PAIRS) assert.ok(isSecurityRelated(`handles ${pair} errors`), pair);
    for (const prefix of VALIDATION_PREFIXES) assert.ok(namesValidation(`${prefix}eInput(body)`), prefix);
    for (const pair of VALIDATION_PAIRS) assert.ok(namesValidation(`const result = ${pair.replace(' ', '_')}(body);`), pair);
    assert.ok(!isSecurityRelated('checks the  flow'));
    assert.ok(!namesValidation('const result = (body);'));
  });

  it('knows a gate command from a command that only looks like one', () => {
    for (const command of ['npm test', 'npm run lint', 'npx eslint .', 'cargo clippy', 'pytest -q', 'npx tsc --noEmit', 'npm audit', 'bandit -r src']) {
      assert.ok(hasGateWord(command), command);
    }
    for (const command of ['test -f x', '[ -f x ]', 'if test -d dist', '[ -d tests ]', '[[ -f jest.config.js ]]', 'npm run build', 'echo latest', 'make contest', 'node server.js']) {
      assert.ok(!hasGateWord(command), command);
    }
  });

  it('knows when a gate command is forced to succeed', () => {
    const forced: [string, string | null][] = [
      ['npm test || true', null],
      ['npm test || :', null],
      ['npm test || exit 0', null],
      ['npm test || /bin/true', null],
      ['npm run lint && npm test || true', null],
      ['bandit -r src --exit-zero', null],
      ['./run-checks.sh || true', 'test'],
    ];
    for (const [command, name] of forced) assert.ok(isForcedToSucceed(command, name), command);
    const free: [string, string | null][] = [
      ['npm test', null],
      ['npm test || exit 1', null],
      ['npm run build || true', null],
      ['./run-checks.sh || true', 'start'],
      ['./run-checks.sh || true', null],
      ['test -f .env || true', null],
      ['[ -f eslint.config.js ] || true', null],
      ['[[ -d tests ]] || true', null],
      ['npm test || npm run report', null],
    ];
    for (const [command, name] of free) assert.ok(!isForcedToSucceed(command, name), command);
  });

  it('knows which files hold commands', () => {
    assert.ok(isCommandFile('scripts/run.sh', ''));
    assert.ok(isCommandFile('Makefile', ''));
    assert.ok(isCommandFile('package.json', '{}'));
    assert.ok(isCommandFile('Dockerfile', ''));
    assert.ok(isCommandFile('ci/pipeline.yml', ''));
    assert.ok(isCommandFile('.husky/pre-commit', 'npm test'));
    assert.ok(isCommandFile('bin/deploy', '#!/bin/sh\nnpm test\n'));
    assert.ok(!isCommandFile('bin/deploy', 'plain text'));
    assert.ok(!isCommandFile('src/app.ts', ''));
    assert.ok(!isCommandFile('config/app.json', '{}'));
  });

  it('knows security words and validation words', () => {
    for (const title of ['rejects an expired token', 'auth.test.ts', 'enforces the rate limit', 'test_login_lockout', 'sanitizes the comment', 'tenant isolation']) {
      assert.ok(isSecurityRelated(title), title);
    }
    for (const title of ['adds an item to the cart', 'cart.test.ts', 'renders the author name', 'formats a date']) {
      assert.ok(!isSecurityRelated(title), title);
    }
    for (const line of ['return validateBody(input);', 'const clean = sanitize(html);', 'schema.safeParse(body)', 'verifySignature(payload)']) {
      assert.ok(namesValidation(line), line);
    }
    for (const line of ['const total = add(left, right);', 'render(view);']) {
      assert.ok(!namesValidation(line), line);
    }
  });

  it('leaves out documentation and marked fixtures', () => {
    const view = new MemoryRepositoryView(
      tree({
        'README.md': text('Do not write `// eslint-disable-next-line no-eval`.'),
        'src/marked.ts': text(`// ${SYNTHETIC_FILE_MARKER}`, '// eslint-disable-next-line no-eval'),
        'src/render.ts': text('// eslint-disable-next-line no-eval', 'eval(expression);'),
      }),
    );
    const outcome = sp42.run(view);
    assert.deepEqual(outcome.detections.map((d) => [d.file, d.line, d.detector]), [['src/render.ts', 1, 'security-lint-off']]);
    assert.equal(outcome.skippedOutOfScope, 1);
    assert.deepEqual(outcome.skippedSynthetic, ['src/marked.ts']);
  });
});
