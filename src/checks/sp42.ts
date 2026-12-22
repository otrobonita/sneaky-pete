// SP-42: Quality gates that cannot fail (specification, sections 3 and 3.2).
//
// Five detectors: a pipeline step for tests, lint or scanning that is allowed to fail; a test,
// lint or scan command that is forced to succeed; a security-related test that is skipped; a
// security lint rule or scanner warning that is switched off; a type check that is suppressed
// next to validation code.
//
// Every pattern below holds at least one construct that its own source text cannot match,
// so this file does not report itself.

import {
  baseName,
  commentStyleOf,
  extensionOf,
  identifierWords,
  splitLines,
  stripComment,
} from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const ALLOWED = 'gate-allowed-to-fail';
const FORCED = 'gate-forced-to-succeed';
const TEST_SKIPPED = 'security-test-skipped';
const LINT_OFF = 'security-lint-off';
const TYPES_OFF = 'type-check-suppressed';

const WORDING: Readonly<Record<string, { what: string; fix: string }>> = {
  [ALLOWED]: {
    what: 'A pipeline step for tests, lint or scanning is allowed to fail.',
    fix: 'Remove the setting, so that a failure stops the pipeline.',
  },
  [FORCED]: {
    what: 'A test, lint or scan command is forced to succeed.',
    fix: 'Remove the override, so that the command can fail.',
  },
  [TEST_SKIPPED]: {
    what: 'A security-related test is skipped.',
    fix: 'Run the test again and fix what it reports.',
  },
  [LINT_OFF]: {
    what: 'A security lint rule or a scanner warning is switched off.',
    fix: 'Remove the suppression and fix what the rule reports.',
  },
  [TYPES_OFF]: {
    what: 'A type check is suppressed next to validation code.',
    fix: 'Remove the suppression and give the value its real type.',
  },
};

// ---- Words ----

// Command and step names that mark a quality gate: tests, lint, type checks and scans.
/** The words that make a command a gate. Each has a case in the tests. */
export const GATE_WORDS: readonly string[] = [
  'tests?', 'testing', 'jest', 'vitest', 'mocha', 'pytest', 'unittest', 'tox', 'rspec',
  'phpunit', 'junit', 'e2e',
  '[a-z]*lint(?:er|ing)?', 'ruff', 'flake8', 'clippy', 'shellcheck',
  'typecheck', 'type-check', 'tsc', 'mypy', 'pyright',
  'scan(?:s|ner|ning)?', 'audit', 'semgrep', 'bandit', 'trivy', 'codeql', 'gitleaks', 'sast',
  'dast', 'security', 'checkov', 'tfsec', 'grype', 'vet', 'verify', 'check',
  'coverage', 'unit', 'biome',
];
const GATE = new RegExp(`(?<![A-Za-z0-9])(?:${GATE_WORDS.join('|')})(?![A-Za-z0-9])`, 'i');

// Each word, prefix, pair and key in the lists below is exercised by a test.
export const SECURITY_WORDS: ReadonlySet<string> = new Set([
  'auth', 'authn', 'authz', 'login', 'logout', 'signin', 'password', 'passwords', 'permission',
  'permissions', 'rbac', 'acl', 'csrf', 'xsrf', 'xss', 'cors', 'jwt', 'token', 'tokens',
  'session', 'sessions', 'secret', 'secrets', 'security', 'signature', 'signatures', 'tenant',
  'tenants', 'tenancy', 'owner', 'owners', 'ownership', 'privilege', 'privileges', 'privileged',
  'forbidden', 'unauthorized', 'unauthorised', 'unauthenticated', 'roles', 'admin', 'injection',
  'throttle', 'throttling', 'lockout', 'ratelimit', 'traversal', 'hijack', 'spoof',
]);
export const SECURITY_PREFIXES: readonly string[] = ['authenticat', 'authoriz', 'authoris', 'sanitiz', 'sanitis', 'encrypt', 'decrypt'];
export const SECURITY_PAIRS: ReadonlySet<string> = new Set(['rate limit', 'access control', 'brute force', 'sign in', 'log in']);

const VALIDATION_WORDS = new Set<string>();
// "schema" was in this list and is not: in real code it names the shape of data far more often
// than it names a check of input.
export const VALIDATION_PREFIXES: readonly string[] = [
  'validat', 'sanitiz', 'sanitis', 'verif', 'authoriz', 'authoris', 'authenticat', 'permission',
];
export const VALIDATION_PAIRS: ReadonlySet<string> = new Set(['safe parse']);

function mentions(
  text: string,
  exact: ReadonlySet<string>,
  prefixes: readonly string[],
  pairs: ReadonlySet<string>,
): boolean {
  const words = identifierWords(text);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === undefined) continue;
    if (exact.has(word) || prefixes.some((prefix) => word.startsWith(prefix))) return true;
    const next = words[i + 1];
    if (next !== undefined && pairs.has(`${word} ${next}`)) return true;
  }
  return false;
}

/** True when a test title, a test name or a file name is about security. */
export function isSecurityRelated(text: string): boolean {
  return mentions(text, SECURITY_WORDS, SECURITY_PREFIXES, SECURITY_PAIRS);
}

/** True when a line names validation, sanitizing, verifying or authorization. */
export function namesValidation(text: string): boolean {
  return mentions(text, VALIDATION_WORDS, VALIDATION_PREFIXES, VALIDATION_PAIRS);
}

// ---- Commands ----

const SHELL_LEAD =
  /^(?:if|then|elif|else|while|until|do|time|exec|sudo|env|command|!|[A-Za-z_][A-Za-z0-9_]*=\S*)$/;

/** The simple commands of a command line: the parts between `;`, `&&`, `||`, `|` and brackets. */
function simpleCommands(text: string): string[] {
  return text.split(/&&|\|\||[;|(){}]/);
}

/** A file test such as `test -f x`. The word "test" in it does not make the command a gate. */
function isShellTest(command: string): boolean {
  const words = command.trim().split(/\s+/);
  let first = 0;
  while (first < words.length - 1 && SHELL_LEAD.test(words[first] ?? '')) first++;
  const name = words[first] ?? '';
  return name === 'test' || name === '[' || name === '[[';
}

/** True when a command line runs a test, lint, type-check or scan command. */
export function hasGateWord(text: string): boolean {
  return simpleCommands(text).some((command) => !isShellTest(command) && GATE.test(command));
}

const FORCE =
  /\|\|\s*(?:(?:\/usr)?\/bin\/)?(?:true(?![\w-])|:(?=[\s"');]|$)|exit\s+0(?![\w.])|echo(?![\w-]))/g;
const AFTER_SEMICOLON_FORCE =
  /;\s*(?:(?:\/usr)?\/bin\/)?(?:true(?![\w-])|:(?=[\s"');]|$)|exit\s+0(?![\w.])|echo(?![\w-]))/g;
const FORCE_FLAG = /(?<![\w-])--(?:exit-zero|soft-fail)(?![\w-])/;

/**
 * True when a command line forces a gate command to succeed. `name` is the name the command
 * runs under, such as a script name, or null.
 */
export function isForcedToSucceed(text: string, name: string | null): boolean {
  for (const match of text.matchAll(FORCE)) {
    // `a && b || true` covers both a and b, so the scope runs back to the last `;`.
    const scope = text.slice(text.lastIndexOf(';', match.index) + 1, match.index);
    if (hasGateWord(scope)) return true;
    const decidesTheResult = !text.includes(';', match.index);
    if (decidesTheResult && name !== null && GATE.test(name)) return true;
  }
  for (const match of text.matchAll(AFTER_SEMICOLON_FORCE)) {
    if (hasGateWord(text.slice(0, match.index))) return true;
  }
  return simpleCommands(text).some(
    (command) => FORCE_FLAG.test(command) && !isShellTest(command) && GATE.test(command),
  );
}

// ---- Pipeline files (YAML) ----

interface YamlLine {
  indent: number;
  dash: boolean; // the line starts a list item
  key: string | null;
  rest: string; // the value after the key, or the whole text when there is no key
  blank: boolean;
}

export const COMMAND_KEYS: ReadonlySet<string> = new Set([
  'run', 'script', 'before_script', 'after_script', 'command', 'commands', 'cmd', 'entrypoint',
  'args', 'bash', 'sh', 'pwsh', 'powershell', 'inlineScript',
]);
export const ACTION_KEYS: ReadonlySet<string> = new Set(['uses', 'task']);
export const NAME_KEYS: ReadonlySet<string> = new Set(['name', 'displayName', 'stage', 'job']);
export const FAIL_KEYS: ReadonlySet<string> = new Set(['continue-on-error', 'continueOnError', 'allow_failure']);

function unquote(text: string): string {
  const trimmed = text.trim();
  const first = trimmed.charAt(0);
  if (trimmed.length >= 2 && (first === '"' || first === "'") && trimmed.endsWith(first)) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseYamlLine(raw: string): YamlLine {
  const code = stripComment(raw, 'hash');
  const body = code.trimStart();
  const indent = code.length - body.length;
  let text = body.trimEnd();
  if (text === '') return { indent, dash: false, key: null, rest: '', blank: true };
  let dash = false;
  if (text === '-' || text.startsWith('- ')) {
    dash = true;
    text = text.slice(1).trimStart();
  }
  const match = /^(["']?)([A-Za-z_][\w.-]*)\1\s*:(?:\s+(.*))?$/.exec(text);
  const key = match?.[2] ?? null;
  let rest = unquote(key === null ? text : (match?.[3] ?? ''));
  if (/^[|>][+-]?\d?$/.test(rest)) rest = ''; // a block scalar: the value is on the lines below
  return { indent, dash, key, rest, blank: false };
}

/** The key that a line without a key belongs to: the list or the block scalar it sits in. */
function parentKey(lines: readonly YamlLine[], index: number): string | null {
  const line = lines[index];
  if (line === undefined) return null;
  for (let i = index - 1; i >= 0; i--) {
    const above = lines[i];
    if (above === undefined || above.blank || above.indent > line.indent) continue;
    if (above.indent === line.indent) {
      // A list may sit at the same indentation as its key.
      if (line.dash && !above.dash) return above.rest === '' ? above.key : null;
      continue;
    }
    return above.key ?? parentKey(lines, i);
  }
  return null;
}

/** The command on a line of a pipeline file, or null when the line holds no command. */
function commandOnYamlLine(lines: readonly YamlLine[], index: number): string | null {
  const line = lines[index];
  if (line === undefined || line.blank) return null;
  if (line.key !== null) return COMMAND_KEYS.has(line.key) ? line.rest : null;
  const parent = parentKey(lines, index);
  return parent !== null && COMMAND_KEYS.has(parent) ? line.rest : null;
}

/** The step or job that a setting belongs to: its first line and its last line. */
function blockOf(lines: readonly YamlLine[], index: number): { first: number; last: number } | null {
  const line = lines[index];
  if (line === undefined) return null;
  let first = index;
  if (!line.dash) {
    first = -1;
    for (let i = index - 1; i >= 0; i--) {
      const above = lines[i];
      if (above === undefined || above.blank) continue;
      if (above.indent < line.indent) {
        first = i;
        break;
      }
    }
    if (first < 0) return null; // a top-level setting belongs to no step and no job
  }
  const owner = lines[first];
  if (owner === undefined) return null;
  let last = first;
  for (let i = first + 1; i < lines.length; i++) {
    const below = lines[i];
    if (below === undefined || below.blank) continue;
    if (below.indent <= owner.indent) break;
    last = i;
  }
  return { first, last };
}

function blockIsGate(lines: readonly YamlLine[], first: number, last: number): boolean {
  let runsCommand = false;
  let namedAsGate = false;
  for (let i = first; i <= last; i++) {
    const line = lines[i];
    if (line === undefined || line.blank) continue;
    const command = commandOnYamlLine(lines, i);
    if (command !== null) {
      runsCommand = true;
      if (hasGateWord(command)) return true;
      continue;
    }
    if (line.key === null) continue;
    if (ACTION_KEYS.has(line.key) && GATE.test(line.rest)) return true;
    if (NAME_KEYS.has(line.key) && GATE.test(line.rest)) namedAsGate = true;
    // The owner of a job block is the job's own name.
    if (i === first && !line.dash && line.rest === '' && GATE.test(line.key)) return true;
  }
  // A step called "Upload test results" that only calls an action is not a gate.
  return namedAsGate && runsCommand;
}

type Report = (detector: string, line: number) => void;

function allowedToFail(lines: readonly string[], report: Report): void {
  const parsed = lines.map(parseYamlLine);
  parsed.forEach((line, index) => {
    if (line.key === null || !FAIL_KEYS.has(line.key) || !/^(?:true|yes|on)$/i.test(line.rest)) return;
    const block = blockOf(parsed, index);
    if (block !== null && blockIsGate(parsed, block.first, block.last)) report(ALLOWED, index + 1);
  });
}

// ---- Command files ----

const COMMAND_EXTENSIONS = new Set(['.sh', '.bash', '.zsh', '.yml', '.yaml', '.mk']);
const COMMAND_NAMES = new Set([
  'Makefile', 'makefile', 'GNUmakefile', 'Jenkinsfile', 'justfile', 'Justfile', 'Procfile',
  'package.json', 'composer.json', 'deno.json', 'tox.ini',
]);

/** Files whose lines are commands: scripts, pipeline files, build files, package scripts. */
export function isCommandFile(file: string, content: string): boolean {
  const base = baseName(file);
  const extension = extensionOf(file);
  if (COMMAND_EXTENSIONS.has(extension) || COMMAND_NAMES.has(base)) return true;
  if (/^(?:Dockerfile|Containerfile)(?:\..+)?$/.test(base) || extension === '.dockerfile') return true;
  if (file.split('/').includes('.husky')) return true;
  return extension === '' && content.startsWith('#!');
}

const JSON_STRING_PROPERTY = /^\s*"([^"\\]+)"\s*:\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/;

function forcedToSucceed(file: string, lines: readonly string[], report: Report): void {
  const extension = extensionOf(file);
  if (extension === '.yml' || extension === '.yaml') {
    const parsed = lines.map(parseYamlLine);
    parsed.forEach((_, index) => {
      const command = commandOnYamlLine(parsed, index);
      if (command !== null && isForcedToSucceed(command, null)) report(FORCED, index + 1);
    });
    return;
  }
  if (extension === '.json') {
    lines.forEach((line, index) => {
      const match = JSON_STRING_PROPERTY.exec(line);
      if (match?.[1] === undefined || match[2] === undefined) return;
      let command: string;
      try {
        command = String(JSON.parse(match[2]));
      } catch {
        return;
      }
      if (isForcedToSucceed(command, match[1])) report(FORCED, index + 1);
    });
    return;
  }
  const style = commentStyleOf(file);
  const isMake = extension === '.mk' || /makefile$/i.test(baseName(file));
  lines.forEach((line, index) => {
    const raw = stripComment(line, style)
      .trim()
      .replace(/^RUN\s+/i, ''); // a container build step
    const prefix = /^[@+-]*/.exec(raw)?.[0] ?? '';
    const command = raw.slice(prefix.length); // a recipe line of a make file
    if (isMake && prefix.includes('-') && hasGateWord(command)) report(FORCED, index + 1);
    if (command !== '' && isForcedToSucceed(command, null)) report(FORCED, index + 1);
  });
}

// ---- Skipped security tests ----

const SCRIPT_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);
const TYPED_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);

const SKIP_CALL =
  /(?<![\w$.])(?:(?:it|test|describe|context|suite)(?:\.(?:describe|context|suite))?\.skip|x(?:it|test|describe|context))\s*\(\s*(.*)$/;
const QUOTED_START = /^(["'`])(.*?)\1/;
const SKIP_DECORATOR = /^\s*@(?:pytest\.mark\.skip(?!if)|unittest\.skip(?!If|Unless)|skip(?![\w.]))(.*)$/;

function skippedTests(file: string, lines: readonly string[], report: Report): void {
  const extension = extensionOf(file);
  const fileIsAboutSecurity = isSecurityRelated(baseName(file));
  if (SCRIPT_EXTENSIONS.has(extension)) {
    lines.forEach((line, index) => {
      const call = SKIP_CALL.exec(stripComment(line, 'slash'));
      if (call === null) return;
      const title = QUOTED_START.exec(call[1] ?? '')?.[2] ?? '';
      if (fileIsAboutSecurity || isSecurityRelated(title)) report(TEST_SKIPPED, index + 1);
    });
  } else if (extension === '.py') {
    lines.forEach((line, index) => {
      const decorator = SKIP_DECORATOR.exec(line);
      if (decorator === null) return;
      // The reason given for the skip, and the test below the decorator.
      let subject = decorator[1] ?? '';
      for (let i = index + 1; i < Math.min(lines.length, index + 4); i++) {
        const below = /^\s*(?:async\s+)?(?:def|class)\s+(\w+)/.exec(lines[i] ?? '');
        if (below?.[1] !== undefined) {
          subject += ` ${below[1]}`;
          break;
        }
      }
      if (fileIsAboutSecurity || isSecurityRelated(subject)) report(TEST_SKIPPED, index + 1);
    });
  }
}

// ---- Security lint rules and scanner warnings switched off ----

const SECURITY_RULE = String.raw`(?:security(?:-node)?/[\w-]+|no-unsanitized/[\w-]+|no-secrets/[\w-]+|(?:@typescript-eslint/)?no-implied-eval|no-eval|no-new-func|no-script-url|react/no-danger(?:-with-children)?|vue/no-v-html)`;
const SECURITY_RULE_ONLY = new RegExp(`^${SECURITY_RULE}$`);
const INLINE_DISABLE = /eslint-disable(?:-next-line|-line)?[ \t]+([^\n]+)/;
const RULE_OFF_QUOTED = new RegExp(
  `(["'])${SECURITY_RULE}\\1\\s*:\\s*(?:\\[\\s*)?(?:(["'])off\\2|0(?![\\w.]))`,
);
const RULE_OFF_PLAIN = new RegExp(`^\\s*${SECURITY_RULE}\\s*:\\s*(?:\\[\\s*)?(?:off|0)(?![\\w.])`);

// Markers that tell a scanner to stay quiet about a line. Each has a case in the tests.
export const SUPPRESSIONS: readonly RegExp[] = [
  /#\s*nose[c](?![\w-])/,
  /#\s*noqa\s*:\s*(?:[A-Z]+\d+\s*,\s*)*S\d{3}(?!\d)/,
  /(?:#|\/\/)\s*nosemgre[p](?![\w-])/,
  /\/\/\s*NOSONA[R](?![\w-])/,
  /(?:#|\/\/)\s*(?:lgtm|codeql)\s*\[/,
  /gitleaks:allo[w](?![\w-])/,
  /trivy:ignor[e]/,
  /checkov:ski[p]=/,
  /tfsec:ignor[e]/,
  /#\s*pylint:\s*disable=[\w, -]*(?:eval-used|exec-used)/,
];

function disablesSecurityRule(line: string): boolean {
  const listed = INLINE_DISABLE.exec(line)?.[1];
  if (listed === undefined) return false;
  const rules = (listed.split(' -- ')[0] ?? '').replace(/\*\/.*$/, '').split(',');
  return rules.some((rule) => SECURITY_RULE_ONLY.test(rule.trim()));
}

function lintOff(file: string, lines: readonly string[], report: Report): void {
  const base = baseName(file);
  const isLintConfiguration = /eslint/i.test(base) || base === 'package.json';
  const isYaml = /\.ya?ml$/.test(base);
  lines.forEach((line, index) => {
    if (
      disablesSecurityRule(line) ||
      SUPPRESSIONS.some((pattern) => pattern.test(line)) ||
      (isLintConfiguration && RULE_OFF_QUOTED.test(line)) ||
      (isLintConfiguration && isYaml && RULE_OFF_PLAIN.test(line))
    ) {
      report(LINT_OFF, index + 1);
    }
  });
}

// ---- Type checks suppressed next to validation ----

const NEXT_LINE_DIRECTIVE = /\/[/*].*@ts-(?:ignore|expect-error)(?![\w-])/;
const FILE_DIRECTIVE = /\/[/*].*@ts-nochec[k](?![\w-])/;
const CAST_TO_ANY = /\bas\s+any\b/;
const PYTHON_IGNORE = /#\s*type:\s*ignor[e](?![\w-])/;
const PYTHON_IMPORT = /^\s*(?:from\s+\S+\s+import|import)\b/;

function typesOff(file: string, lines: readonly string[], report: Report): void {
  const extension = extensionOf(file);
  if (SCRIPT_EXTENSIONS.has(extension)) {
    lines.forEach((line, index) => {
      if (NEXT_LINE_DIRECTIVE.test(line)) {
        // The directive silences the next line of code.
        let next = '';
        for (let i = index + 1; i < lines.length && next === ''; i++) next = (lines[i] ?? '').trim();
        if (namesValidation(next)) report(TYPES_OFF, index + 1);
      } else if (FILE_DIRECTIVE.test(line) && index < 10) {
        if (namesValidation(file)) report(TYPES_OFF, index + 1);
      } else if (TYPED_EXTENSIONS.has(extension)) {
        const code = stripComment(line, 'slash');
        if (CAST_TO_ANY.test(code) && namesValidation(code)) report(TYPES_OFF, index + 1);
      }
    });
  } else if (extension === '.py') {
    lines.forEach((line, index) => {
      // On an import the directive says that a module has no type information. No check of
      // input is silenced there, whatever the module is called.
      if (PYTHON_IMPORT.test(line)) return;
      if (PYTHON_IGNORE.test(line) && namesValidation(stripComment(line, 'hash'))) {
        report(TYPES_OFF, index + 1);
      }
    });
  }
}

// ---- The check ----

/** Every detector that fires in one file, as [detector, 1-based line], in reading order. */
export function detectInFile(file: string, content: string): [string, number][] {
  const lines = splitLines(content);
  const found: [string, number][] = [];
  const report: Report = (detector, line) => {
    if (!found.some(([d, l]) => d === detector && l === line)) found.push([detector, line]);
  };
  const extension = extensionOf(file);
  if (extension === '.yml' || extension === '.yaml') allowedToFail(lines, report);
  if (isCommandFile(file, content)) forcedToSucceed(file, lines, report);
  skippedTests(file, lines, report);
  if (!isTestPath(file)) {
    lintOff(file, lines, report);
    typesOff(file, lines, report);
  }
  return found.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(view, isCodeOrConfiguration);
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    for (const [detector, line] of detectInFile(file, content)) {
      const wording = WORDING[detector];
      if (wording === undefined) continue;
      detections.push({
        detector,
        file,
        line,
        inHistory: false,
        detail: '',
        what: wording.what,
        fix: wording.fix,
      });
    }
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp42: LaneZeroCheck = {
  catalogId: 'SP-42',
  looksFor: 'quality gates that cannot fail',
  historyNote: '',
  run,
};
