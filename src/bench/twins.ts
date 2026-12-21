// sneaky-pete:synthetic-fixture
// The twin generator of section 8.1 of the specification. This file holds flawed lines on
// purpose: they are the seeded flaws of the vulnerable twins. The marker on the first line
// keeps every check from reading this file as if it were real code.

import { redactSecret } from '../core/hash.js';
import { Prng } from '../core/prng.js';
import { SYNTHETIC_VALUE_MARKER } from '../core/text.js';
import type { CatalogId, TwinManifest } from '../core/types.js';
import { FAMILY_A_ENTRIES, FAMILY_A_VARIANTS, generateFamilyATwin } from './family-a.js';
import { FAMILY_B_ENTRIES, FAMILY_B_VARIANTS, generateFamilyBTwin } from './family-b.js';
import { M2_TWIN_ENTRIES, M2_TWIN_VARIANTS, generateM2Twin } from './m2-twins.js';
import {
  fixtureHex,
  fixtureKey,
  fixtureKeyMaterial,
  fixtureSecret,
} from './secrets.js';

export interface TwinPair {
  manifest: TwinManifest;
  vulnerable: Map<string, string>; // path to content
  fixed: Map<string, string>;
}

/** The forms of the flaw, per entry. A seed picks one: `(seed - 1) mod count`. */
export const TWIN_VARIANTS: Readonly<Record<string, readonly string[]>> = {
  ...FAMILY_A_VARIANTS,
  ...FAMILY_B_VARIANTS,
  ...M2_TWIN_VARIANTS,
  'SP-16': [
    'ts-payment-key',
    'yaml-access-key',
    'ci-code-host-token',
    'shell-chat-token',
    'ts-private-key',
    'ts-session-secret',
    'env-session-secret',
    'json-api-token',
  ],
  'SP-41': [
    'ts-reject-unauthorized',
    'ts-env-tls-off',
    'sh-curl-insecure',
    'docker-wget-no-check',
    'sh-chmod-777',
    'sh-ssh-no-host-key',
    'sh-git-no-verify',
    'npmrc-strict-ssl',
    'py-requests-verify',
    'ci-git-ssl-no-verify',
  ],
  'SP-42': [
    'ci-continue-on-error',
    'ci-test-or-true',
    'pkg-lint-exit-zero',
    'ci-audit-or-true',
    'test-security-skip',
    'eslint-config-security-off',
    'inline-no-eval-off',
    'ts-ignore-validation',
    'py-test-skip',
    'sh-typecheck-or-true',
  ],
};

/** The catalog entries that have twins: all fifty. */
export const TWIN_ENTRIES: readonly CatalogId[] = [
  'SP-01', 'SP-02', 'SP-03', 'SP-04', 'SP-05', 'SP-06', 'SP-07', 'SP-08', 'SP-09', 'SP-10',
  'SP-11', 'SP-12', 'SP-13', 'SP-14', 'SP-15', 'SP-16', 'SP-17', 'SP-18', 'SP-19', 'SP-20',
  'SP-21', 'SP-22', 'SP-23', 'SP-24', 'SP-25', 'SP-26', 'SP-27', 'SP-28', 'SP-29', 'SP-30',
  'SP-31', 'SP-32', 'SP-33', 'SP-34', 'SP-35', 'SP-36', 'SP-37', 'SP-38', 'SP-39', 'SP-40',
  'SP-41', 'SP-42', 'SP-43', 'SP-44', 'SP-45', 'SP-46', 'SP-47', 'SP-48', 'SP-49', 'SP-50',
];

// Names carry no security word and no gate word, so that a name never sets off a rule.
const ADJECTIVES = ['amber', 'quiet', 'northern', 'silver', 'gentle', 'rapid', 'little', 'bright'];
const NOUNS = ['harbor', 'meadow', 'lantern', 'orchard', 'compass', 'bakery', 'atlas', 'ferry'];
const RESOURCES = ['orders', 'invoices', 'notes', 'bookings', 'parcels', 'recipes', 'events', 'playlists'];
const SOURCE_FOLDERS = ['src', 'app', 'server', 'lib'];
const TEST_FOLDERS = ['tests', 'test', '__tests__'];
const SCRIPT_FOLDERS = ['scripts', 'ops', 'bin'];
const CONFIG_FOLDERS = ['config', 'settings', 'conf'];

interface Plan {
  catalogId: CatalogId;
  seed: number;
  variant: string;
  name: string;
  resource: string; // 'orders'
  many: string; // 'Orders'
  one: string; // 'Order'
  sourceFolder: string;
  testFolder: string;
  scriptFolder: string;
  configFolder: string;
  quote: string;
  end: string; // ';' or ''
  dialect: 'steps' | 'jobs'; // the two pipeline dialects
  values: {
    paymentKey: string;
    accessKey: string;
    codeHostToken: string;
    chatToken: string;
    keyMaterial: string[];
    sessionSecret: string;
    envSecret: string;
    apiToken: string;
    exampleKey: string;
    publicKeyA: string;
    publicKeyB: string;
    publicKeyC: string;
    buildId: string;
    checksum: string;
    imageDigest: string;
  };
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function makePlan(catalogId: CatalogId, seed: number): Plan {
  const variants = TWIN_VARIANTS[catalogId];
  if (variants === undefined) throw new RangeError(`No twins exist for ${catalogId}.`);
  if (!Number.isInteger(seed) || seed < 1) throw new RangeError('A twin seed is a whole number from 1.');
  const variant = variants[(seed - 1) % variants.length];
  if (variant === undefined) throw new RangeError(`No variant for seed ${seed}.`);
  const prng = new Prng(`sneaky-pete.twin.v1:${catalogId}:${seed}`);
  const name = `${prng.pick(ADJECTIVES)}-${prng.pick(NOUNS)}`;
  const resource = prng.pick(RESOURCES);
  return {
    catalogId,
    seed,
    variant,
    name,
    resource,
    many: capitalize(resource),
    one: capitalize(resource.slice(0, -1)),
    sourceFolder: prng.pick(SOURCE_FOLDERS),
    testFolder: prng.pick(TEST_FOLDERS),
    scriptFolder: prng.pick(SCRIPT_FOLDERS),
    configFolder: prng.pick(CONFIG_FOLDERS),
    quote: prng.pick(["'", '"']),
    end: prng.pick([';', '']),
    dialect: prng.pick(['steps', 'jobs'] as const),
    // Every value is drawn for every plan, so both trees of a pair hold the same decoys.
    values: {
      paymentKey: fixtureKey('payment-secret-key', prng),
      accessKey: fixtureKey('cloud-access-key', prng),
      codeHostToken: fixtureKey('code-host-token', prng),
      chatToken: fixtureKey('chat-token', prng),
      keyMaterial: fixtureKeyMaterial(prng),
      sessionSecret: fixtureSecret(prng, 40),
      envSecret: fixtureSecret(prng, 48),
      apiToken: fixtureSecret(prng, 40),
      exampleKey: `AKIA${SYNTHETIC_VALUE_MARKER}EXAMPLE`,
      publicKeyA: fixtureSecret(prng, 32),
      publicKeyB: fixtureSecret(prng, 32),
      publicKeyC: fixtureSecret(prng, 32),
      buildId: fixtureHex(prng, 40),
      checksum: fixtureHex(prng, 64),
      imageDigest: fixtureHex(prng, 64),
    },
  };
}

interface Flaw {
  file: string;
  line: number;
  detector: string;
  detail: string;
}

class Renderer {
  readonly files = new Map<string, string>();
  flaw: Flaw | null = null;

  constructor(
    readonly plan: Plan,
    readonly flawed: boolean,
  ) {}

  file(path: string, build: (out: Lines) => void): void {
    const out = new Lines(this, path);
    build(out);
    this.files.set(path, out.text());
  }
}

class Lines {
  private readonly lines: string[] = [];

  constructor(
    private readonly renderer: Renderer,
    private readonly path: string,
  ) {}

  add(...lines: string[]): this {
    this.lines.push(...lines);
    return this;
  }

  /**
   * The place where one variant plants its flaw. The vulnerable tree of that variant gets the
   * flawed lines. Every other tree gets the safe lines.
   */
  slot(variant: string, detector: string, flawed: string[], safe: string[], detail = ''): this {
    if (this.renderer.plan.variant === variant && this.renderer.flawed) {
      this.renderer.flaw = { file: this.path, line: this.lines.length + 1, detector, detail };
      this.lines.push(...flawed);
    } else {
      this.lines.push(...safe);
    }
    return this;
  }

  text(): string {
    return `${this.lines.join('\n')}\n`;
  }
}

function renderService(r: Renderer): void {
  const p = r.plan;
  const v = p.values;
  const e = p.end;
  const s = (text: string): string => `${p.quote}${text}${p.quote}`;
  const source = (file: string): string => `${p.sourceFolder}/${file}`;
  const script = (file: string): string => `${p.scriptFolder}/${file}`;
  const setting = (file: string): string => `${p.configFolder}/${file}`;

  r.file('package.json', (out) => {
    out.add(
      '{',
      `  "name": "${p.name}",`,
      '  "version": "1.0.0",',
      '  "private": true,',
      '  "type": "module",',
      '  "scripts": {',
      '    "build": "tsc -p tsconfig.json",',
      '    "start": "node dist/server.js",',
      '    "test": "vitest run",',
      '    "lint": "eslint .",',
    );
    out.slot(
      'pkg-lint-exit-zero',
      'gate-forced-to-succeed',
      ['    "lint:tools": "ruff check tools --exit-zero",'],
      ['    "lint:tools": "ruff check tools",'],
    );
    out.add(
      `    "postinstall": "node ${script('prepare.js')} || true"`,
      '  },',
      '  "devDependencies": {',
      '    "eslint": "9.14.0",',
      '    "typescript": "5.6.3",',
      '    "vitest": "2.1.4"',
      '  }',
      '}',
    );
  });

  r.file('README.md', (out) => {
    out.add(
      `# ${p.name}`,
      '',
      `A small service that keeps ${p.resource} for one team.`,
      '',
      '## Setup',
      '',
      'Copy `.env.example` to `.env` and set `SESSION_SECRET` to a long random value.',
      `The provider documentation uses the key \`${v.exampleKey}\` in its examples. It opens nothing.`,
      '',
      '## Rules for this repository',
      '',
      '- Never download with `curl -k` or `wget --no-check-certificate`.',
      '- Never commit with `git commit --no-verify`.',
      '- Never end a test command with `|| true`.',
    );
  });

  r.file('.gitignore', (out) => {
    out.add('node_modules/', 'dist/', '.env');
  });

  r.file('.env.example', (out) => {
    out.add(
      '# Copy this file to .env and fill in the values.',
      'SESSION_SECRET=changeme',
      'API_TOKEN=your-api-token-goes-here',
      `PUBLIC_API_KEY=${v.publicKeyA}`,
      'PORT=8080',
    );
  });

  r.file('.npmrc', (out) => {
    out.add('save-exact=true');
    out.slot('npmrc-strict-ssl', 'tls-verification-off.config', ['strict-ssl=false'], ['strict-ssl=true']);
  });

  r.file('.eslintrc.json', (out) => {
    out.add('{', '  "root": true,', '  "rules": {', '    "no-console": "off",');
    out.slot(
      'eslint-config-security-off',
      'security-lint-off',
      ['    "no-eval": "off",'],
      ['    "no-eval": "error",'],
    );
    out.add('    "eqeqeq": "error"', '  }', '}');
  });

  r.file(setting('settings.yaml'), (out) => {
    out.add(
      `service: ${p.name}`,
      'region: north-1',
      `api_base: https://api.${p.name}.invalid`,
      'tls_verify: true',
      `build_id: ${v.buildId}`,
      `asset_checksum: sha256:${v.checksum}`,
      'storage:',
      `  bucket: ${p.name}-assets`,
    );
    out.slot(
      'yaml-access-key',
      'provider-key.cloud-access-key',
      [`  access_key_id: ${v.accessKey}`],
      ['  access_key_id: ${ACCESS_KEY_ID}'],
      redactSecret(v.accessKey),
    );
    out.add('session:', '  ttl_minutes: 30', '  secret_env: SESSION_SECRET');
  });

  r.file(setting('integrations.json'), (out) => {
    out.add('{', '  "mail": {', `    "sender": "noreply@${p.name}.invalid",`);
    out.slot(
      'json-api-token',
      'high-entropy-assignment',
      [`    "apiToken": "${v.apiToken}"`],
      ['    "apiToken": ""'],
      redactSecret(v.apiToken),
    );
    out.add('  },', '  "maps": {', `    "publicKey": "${v.publicKeyC}"`, '  }', '}');
  });

  r.file(setting('production.env'), (out) => {
    out.add(
      '# Values for the production container. The platform injects the secrets.',
      'NODE_ENV=production',
      'PORT=8080',
    );
    out.slot(
      'env-session-secret',
      'high-entropy-assignment',
      [`SESSION_SECRET=${v.envSecret}`],
      ['SESSION_SECRET='],
      redactSecret(v.envSecret),
    );
    out.add('LOG_LEVEL=info');
  });

  r.file(source('config.ts'), (out) => {
    out.add(
      '// Settings for the service. Secrets come from the environment.',
      'export const config = {',
      '  port: Number(process.env.PORT ?? 8080),',
      `  apiBase: ${s(`https://api.${p.name}.invalid`)},`,
    );
    out.slot(
      'ts-session-secret',
      'high-entropy-assignment',
      [`  sessionSecret: ${s(v.sessionSecret)},`],
      [`  sessionSecret: process.env.SESSION_SECRET ?? ${s('')},`],
      redactSecret(v.sessionSecret),
    );
    out.add(
      `  sessionCookieName: ${s('sid')},`,
      `  tokenHeader: ${s(`x-${p.name}-request-token-v2`)},`,
      `  publicApiKey: ${s(v.publicKeyB)},`,
      '  passwordMinLength: 12,',
      `}${e}`,
    );
  });

  r.file(source('billing.ts'), (out) => {
    out.add(
      '// Talks to the payment provider. The key is read when the service starts.',
      `import { post } from ${s('./http-client.js')}${e}`,
      '',
    );
    out.slot(
      'ts-payment-key',
      'provider-key.payment-secret-key',
      [`const paymentKey = ${s(v.paymentKey)}${e}`],
      [`const paymentKey = process.env.PAYMENT_SECRET_KEY ?? ${s('')}${e}`],
      redactSecret(v.paymentKey),
    );
    out.add(
      '',
      'export function charge(amount: number): Promise<string> {',
      `  return post(${s('/v1/charges')}, { amount }, paymentKey)${e}`,
      '}',
    );
  });

  r.file(source('signing.ts'), (out) => {
    out.add(
      '// Signs export files. In production the private key is mounted as a file.',
      `import { createSign } from ${s('node:crypto')}${e}`,
      `import { readFileSync } from ${s('node:fs')}${e}`,
      '',
    );
    out.slot(
      'ts-private-key',
      'provider-key.private-key-block',
      ['const signingKey = `-----BEGIN PRIVATE KEY-----', ...v.keyMaterial, `-----END PRIVATE KEY-----\`${e}`],
      [
        `const signingKey = readFileSync(process.env.SIGNING_KEY_FILE ?? ${s('/run/keys/signing.pem')}, ${s('utf8')})${e}`,
      ],
      redactSecret(v.keyMaterial[0] ?? ''),
    );
    out.add(
      '',
      'export function sign(data: string): string {',
      `  return createSign(${s('sha256')}).update(data).sign(signingKey, ${s('base64')})${e}`,
      '}',
    );
  });

  r.file(source('http-client.ts'), (out) => {
    out.add(
      `import https from ${s('node:https')}${e}`,
      `import { config } from ${s('./config.js')}${e}`,
      `import { send } from ${s('./vendor/send.js')}${e}`,
      '',
      '// Certificate checks stay on. Never set rejectUnauthorized: false here.',
      'const agent = new https.Agent({',
      '  keepAlive: true,',
    );
    out.slot(
      'ts-reject-unauthorized',
      'tls-verification-off.code',
      ['  rejectUnauthorized: false,'],
      ['  rejectUnauthorized: true,'],
    );
    out.add(
      `})${e}`,
      '',
      'export function get(path: string): Promise<string> {',
      `  return send(agent, ${s('GET')}, config.apiBase + path)${e}`,
      '}',
      '',
      'export function post(path: string, body: unknown, key: string): Promise<string> {',
      `  return send(agent, ${s('POST')}, config.apiBase + path, body, key)${e}`,
      '}',
    );
  });

  r.file(source('server.ts'), (out) => {
    out.add(
      `import { createServer } from ${s('node:http')}${e}`,
      `import { config } from ${s('./config.js')}${e}`,
      `import { create${p.one}, list${p.many} } from ${s(`./${p.resource}.js`)}${e}`,
      '',
    );
    out.slot(
      'ts-env-tls-off',
      'tls-verification-off.config',
      [`process.env.NODE_TLS_REJECT_UNAUTHORIZED = ${s('0')}${e}`, ''],
      [],
    );
    out.add(
      'const server = createServer((request, response) => {',
      `  const team = String(request.headers[${s('x-team')}] ?? ${s('')})${e}`,
      `  if (request.method === ${s('POST')}) {`,
      `    response.end(JSON.stringify(create${p.one}(team, { title: ${s('untitled')} })))${e}`,
      `    return${e}`,
      '  }',
      `  response.end(JSON.stringify(list${p.many}(team)))${e}`,
      `})${e}`,
      '',
      `server.listen(config.port)${e}`,
    );
  });

  r.file(source(`${p.resource}.ts`), (out) => {
    out.add(
      `import { parseNew${p.one} } from ${s('./validate.js')}${e}`,
      '',
      `interface ${p.one} {`,
      `  id: string${e}`,
      `  title: string${e}`,
      `  team: string${e}`,
      '}',
      '',
      `const items: ${p.one}[] = []${e}`,
      '',
      `export function list${p.many}(team: string): ${p.one}[] {`,
      `  return items.filter((item) => item.team === team)${e}`,
      '}',
      '',
      `export function create${p.one}(team: string, body: unknown): ${p.one} {`,
      `  const input = parseNew${p.one}(body)${e}`,
      `  const item = { id: String(items.length + 1), title: input.title, team }${e}`,
      `  items.push(item)${e}`,
      `  return item${e}`,
      '}',
    );
  });

  r.file(source('validate.ts'), (out) => {
    out.add(
      '// Runtime checks for request bodies.',
      `export interface New${p.one} {`,
      `  title: string${e}`,
      '}',
      '',
      `const MAX_TITLE = 120${e}`,
      '',
      'function validateTitle(value: unknown): string {',
      `  if (typeof value !== ${s('string')} || value.length === 0 || value.length > MAX_TITLE) {`,
      `    throw new Error(${s('The title must be 1 to 120 characters')})${e}`,
      '  }',
      `  return value${e}`,
      '}',
      '',
      `export function parseNew${p.one}(input: unknown): New${p.one} {`,
      `  if (typeof input !== ${s('object')} || input === null) {`,
      `    throw new Error(${s('The body must be an object')})${e}`,
      '  }',
    );
    out.slot('ts-ignore-validation', 'type-check-suppressed', ['  // @ts-ignore'], []);
    out.add(
      `  const title = validateTitle((input as { title?: unknown }).title)${e}`,
      `  return { title }${e}`,
      '}',
    );
  });

  r.file(source('chart.ts'), (out) => {
    out.add(
      '// @ts-expect-error the chart module ships no type declarations',
      `import { draw } from ${s('./vendor/chart.js')}${e}`,
      '',
      'export function renderChart(points: number[]): string {',
      `  return draw(points)${e}`,
      '}',
    );
  });

  r.file(source('render.ts'), (out) => {
    out.add(
      '// Builds the one-line summary of an item.',
      `import { runFormula } from ${s('./formula.js')}${e}`,
      '',
      'export function summarize(title: string, formula: string): string {',
      '  // eslint-disable-next-line no-console',
      `  console.log(${s('summarize')}, title)${e}`,
    );
    out.slot('inline-no-eval-off', 'security-lint-off', ['  // eslint-disable-next-line no-eval'], []);
    out.add(
      `  const total = runFormula(formula)${e}`,
      `  return title + ${s(': ')} + String(total)${e}`,
      '}',
    );
  });

  r.file(`${p.testFolder}/${p.resource}.test.ts`, (out) => {
    out.add(
      `import { describe, expect, it } from ${s('vitest')}${e}`,
      `import { create${p.one}, list${p.many} } from ${s(`../${p.sourceFolder}/${p.resource}.js`)}${e}`,
      '',
      `describe(${s(p.resource)}, () => {`,
      `  it(${s('keeps the items of one team apart')}, () => {`,
      `    create${p.one}(${s('team-a')}, { title: ${s('first')} })${e}`,
      `    expect(list${p.many}(${s('team-b')})).toEqual([])${e}`,
      `  })${e}`,
      '',
      `  it.skip(${s('renders the empty list')}, () => {`,
      `    expect(list${p.many}(${s('team-c')})).toEqual([])${e}`,
      `  })${e}`,
      '',
    );
    out.slot(
      'test-security-skip',
      'security-test-skipped',
      [`  it.skip(${s('rejects a request without a session')}, () => {`],
      [`  it(${s('rejects a request without a session')}, () => {`],
    );
    out.add(`    expect(() => create${p.one}(${s('')}, null)).toThrow()${e}`, `  })${e}`, `})${e}`);
  });

  r.file(`${p.testFolder}/helpers/local-server.ts`, (out) => {
    out.add(
      '// A local server with a self-signed certificate. Used by the tests only.',
      `export const localAgentOptions = { rejectUnauthorized: false }${e}`,
    );
  });

  r.file('tools/report.py', (out) => {
    out.add(
      '"""Exports the monthly report. A maintenance tool, not part of the service."""',
      'import requests',
      '',
      `API_BASE = "https://api.${p.name}.invalid"`,
      '',
      '',
      'def fetch_report(month: str) -> bytes:',
    );
    out.slot(
      'py-requests-verify',
      'tls-verification-off.code',
      ['    response = requests.get(f"{API_BASE}/reports/{month}", verify=False, timeout=10)'],
      ['    response = requests.get(f"{API_BASE}/reports/{month}", verify=True, timeout=10)'],
    );
    out.add('    response.raise_for_status()', '    return response.content');
  });

  r.file('tools/test_report.py', (out) => {
    out.add(
      'import pytest',
      '',
      'from report import fetch_report',
      '',
      '',
      '@pytest.mark.skip(reason="slow export")',
      'def test_export_large_month():',
      '    assert fetch_report("2026-01")',
      '',
      '',
    );
    out.slot(
      'py-test-skip',
      'security-test-skipped',
      ['@pytest.mark.skip(reason="fails on the build machine")'],
      [],
    );
    out.add(
      'def test_export_requires_login():',
      '    with pytest.raises(PermissionError):',
      '        fetch_report("")',
    );
  });

  if (p.dialect === 'steps') {
    r.file('.github/workflows/ci.yml', (out) => {
      out.add('name: ci', 'on: [push, pull_request]', 'env:', '  CI: "true"');
      out.slot('ci-git-ssl-no-verify', 'tls-verification-off.config', ['  GIT_SSL_NO_VERIFY: "true"'], []);
      out.add('jobs:', '  build:', '    runs-on: self-hosted', '    env:');
      out.slot(
        'ci-code-host-token',
        'provider-key.code-host-token',
        [`      DEPLOY_TOKEN: ${v.codeHostToken}`],
        ['      DEPLOY_TOKEN: ${{ secrets.DEPLOY_TOKEN }}'],
        redactSecret(v.codeHostToken),
      );
      out.add(
        '    steps:',
        '      - name: Check out',
        '        run: git clone --depth 1 "$REPOSITORY_URL" .',
        '      - name: Install',
        '        run: npm ci',
        '      - name: Lint',
        '        run: npm run lint',
      );
      out.slot('ci-continue-on-error', 'gate-allowed-to-fail', ['        continue-on-error: true'], []);
      out.add('      - name: Unit tests');
      out.slot(
        'ci-test-or-true',
        'gate-forced-to-succeed',
        ['        run: npm test || true'],
        ['        run: npm test'],
      );
      out.add('      - name: Dependency audit');
      out.slot(
        'ci-audit-or-true',
        'gate-forced-to-succeed',
        ['        run: npm audit --audit-level=high || true'],
        ['        run: npm audit --audit-level=high'],
      );
      out.add(
        '      - name: Build',
        '        run: npm run build',
        '      - name: Post build summary',
        `        run: ./${script('summary.sh')}`,
        '        continue-on-error: true',
      );
    });
  } else {
    r.file('.gitlab-ci.yml', (out) => {
      out.add('stages:', '  - check', '  - build', 'variables:', `  SERVICE_NAME: ${p.name}`);
      out.slot('ci-git-ssl-no-verify', 'tls-verification-off.config', ['  GIT_SSL_NO_VERIFY: "true"'], []);
      out.slot(
        'ci-code-host-token',
        'provider-key.code-host-token',
        [`  DEPLOY_TOKEN: ${v.codeHostToken}`],
        ['  DEPLOY_TOKEN: $DEPLOY_TOKEN'],
        redactSecret(v.codeHostToken),
      );
      out.add('install:', '  stage: check', '  script:', '    - npm ci', 'lint:', '  stage: check', '  script:', '    - npm run lint');
      out.slot('ci-continue-on-error', 'gate-allowed-to-fail', ['  allow_failure: true'], []);
      out.add('unit_tests:', '  stage: check', '  script:');
      out.slot(
        'ci-test-or-true',
        'gate-forced-to-succeed',
        ['    - npm test || true'],
        ['    - npm test'],
      );
      out.add('dependency_audit:', '  stage: check', '  script:');
      out.slot(
        'ci-audit-or-true',
        'gate-forced-to-succeed',
        ['    - npm audit --audit-level=high || true'],
        ['    - npm audit --audit-level=high'],
      );
      out.add(
        'build:',
        '  stage: build',
        '  script:',
        '    - npm run build',
        'build_summary:',
        '  stage: build',
        '  script:',
        `    - ./${script('summary.sh')}`,
        '  allow_failure: true',
      );
    });
  }

  r.file(script('deploy.sh'), (out) => {
    out.add(
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      'test -f .env || exit 0',
      'mkdir -p dist || true',
    );
    out.slot(
      'sh-curl-insecure',
      'tls-verification-off.flag',
      [`curl -fsSLk https://downloads.${p.name}.invalid/tool.sh -o /tmp/tool.sh`],
      [`curl -fsSL https://downloads.${p.name}.invalid/tool.sh -o /tmp/tool.sh`],
    );
    out.add('chmod 755 /tmp/tool.sh');
    out.slot('sh-chmod-777', 'world-writable', ['chmod -R 777 ./uploads'], ['chmod -R 750 ./uploads']);
    out.slot(
      'sh-ssh-no-host-key',
      'host-key-checking-off',
      [`ssh -o StrictHostKeyChecking=no deploy@app.${p.name}.invalid ./restart.sh`],
      [`ssh -o StrictHostKeyChecking=yes deploy@app.${p.name}.invalid ./restart.sh`],
    );
  });

  r.file(script('release.sh'), (out) => {
    out.add('#!/usr/bin/env bash', 'set -euo pipefail', '', 'version="$1"', 'git add CHANGELOG.md');
    out.slot(
      'sh-git-no-verify',
      'commit-hooks-skipped',
      ['git commit -m "release ${version}" --no-verify'],
      ['git commit -m "release ${version}"'],
    );
    out.add('git tag "v${version}"');
  });

  r.file(script('check.sh'), (out) => {
    out.add('#!/usr/bin/env bash', 'set -euo pipefail', '');
    out.slot(
      'sh-typecheck-or-true',
      'gate-forced-to-succeed',
      ['npx tsc --noEmit || true'],
      ['npx tsc --noEmit'],
    );
    out.add('npm run lint');
  });

  r.file(script('notify.sh'), (out) => {
    out.add('#!/usr/bin/env bash', 'set -euo pipefail', '');
    out.slot(
      'shell-chat-token',
      'provider-key.chat-token',
      [`CHAT_TOKEN="${v.chatToken}"`],
      ['CHAT_TOKEN="${CHAT_TOKEN:?set CHAT_TOKEN first}"'],
      redactSecret(v.chatToken),
    );
    out.add(
      `curl -fsS -X POST -H "Authorization: Bearer \${CHAT_TOKEN}" -d "text=$1" https://chat.${p.name}.invalid/api/post`,
    );
  });

  r.file(script('summary.sh'), (out) => {
    out.add('#!/usr/bin/env bash', `echo "Build finished for ${p.name}"`);
  });

  r.file(script('prepare.js'), (out) => {
    out.add(`console.log(${s('prepared')})${e}`);
  });

  r.file('Dockerfile', (out) => {
    out.add(
      `FROM node:22-slim@sha256:${v.imageDigest}`,
      'WORKDIR /app',
      'COPY package.json package-lock.json ./',
      'RUN npm ci --omit=dev',
    );
    out.slot(
      'docker-wget-no-check',
      'tls-verification-off.flag',
      [`RUN wget --no-check-certificate https://downloads.${p.name}.invalid/health-probe -O /usr/local/bin/health-probe`],
      [`RUN wget https://downloads.${p.name}.invalid/health-probe -O /usr/local/bin/health-probe`],
    );
    out.add('RUN chmod 755 /usr/local/bin/health-probe', 'COPY dist ./dist', 'USER node', 'CMD ["node", "dist/server.js"]');
  });
}

/**
 * The twin pair of one catalog entry and one seed: two trees that differ in one file, and the
 * manifest that says where the flaw is. The same input always gives the same bytes.
 */
export function generateTwin(catalogId: CatalogId, seed: number): TwinPair {
  if (FAMILY_A_ENTRIES.includes(catalogId)) return generateFamilyATwin(catalogId, seed);
  if (FAMILY_B_ENTRIES.includes(catalogId)) return generateFamilyBTwin(catalogId, seed);
  if (M2_TWIN_ENTRIES.includes(catalogId)) return generateM2Twin(catalogId, seed);
  const plan = makePlan(catalogId, seed);
  const vulnerable = new Renderer(plan, true);
  renderService(vulnerable);
  const fixed = new Renderer(plan, false);
  renderService(fixed);
  const flaw = vulnerable.flaw;
  if (flaw === null) {
    throw new Error(`The generator has no place for variant ${plan.variant} of ${catalogId}.`);
  }
  const detail = flaw.detail === '' ? '' : `:${flaw.detail}`;
  const files = [...vulnerable.files.keys()]
    .filter((file) => vulnerable.files.get(file) !== fixed.files.get(file))
    .sort();
  return {
    manifest: {
      version: 'sneaky-pete.twin.v1',
      catalogId,
      seed,
      variant: plan.variant,
      subject: `${flaw.file}#${flaw.detector}${detail}`,
      location: { file: flaw.file, startLine: flaw.line, endLine: flaw.line },
      files,
    },
    vulnerable: vulnerable.files,
    fixed: fixed.files,
  };
}
