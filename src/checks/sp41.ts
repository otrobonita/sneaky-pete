// SP-41: Verification switched off and left off (specification, sections 3 and 3.2).
//
// Four detectors over code, configuration and scripts: certificate verification off,
// world-writable permission changes, host-key checking off, commit hooks skipped.
// Comments are removed first. Documentation and test code are not read.
//
// Every pattern below holds at least one construct that its own source text cannot match,
// so this file does not report itself.

import { commentStyleOf, splitLines, stripComment } from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

interface LinePattern {
  detector: string;
  pattern: RegExp;
}

const TLS_CODE = 'tls-verification-off.code';
const TLS_CONFIG = 'tls-verification-off.config';
const TLS_FLAG = 'tls-verification-off.flag';
const WORLD_WRITABLE = 'world-writable';
const HOST_KEY = 'host-key-checking-off';
const HOOKS = 'commit-hooks-skipped';

const MODE = String.raw`[0-7]?[0-7]{2}[2367]`; // an octal mode whose last digit lets every user write
const NOT_IN_WORD = String.raw`(?<![\w.-])`;
// A mode that is one side of a bitwise "and" is a mask: it takes rights away and grants none.
// `mode & 0o777` keeps the rights a file has, and `0o666 & ~umask` is what a new file gets.
// A mode that a name is subtracted from, as in `0o777 - umask`, is reduced in the same way.
const NOT_MASKED_BEFORE = String.raw`(?<![^&]&\s*~?\s*)`;
const NOT_MASKED_AFTER = String.raw`(?!\s*(?:&(?!&)|-\s*[A-Za-z_]))`;
// A name between the question mark and the colon of a conditional expression is an operand, as
// in `secure ? options.strict : false`. Nothing is set to the value after that colon.
const COLON_OF_A_KEY = String.raw`(?<!\?[^?:{},;]*):`;
// A constant that is compared with a setting reads it. Only an assignment or an argument sets it.
const NOT_COMPARED_BEFORE = String.raw`(?<![=!]=\s*(?:[\w.]*(?:\.|::))?)`;
const NOT_COMPARED_AFTER = String.raw`(?!\s*[=!]=)`;

/**
 * A name that is set to a value, the way code and configuration write it: `name: value`,
 * `name = value`, `"name": value` and `options["name"] = value`. With `quoted`, the value
 * may stand in quotes, as it may in configuration. In code a quoted `"false"` is a true value.
 */
function setting(name: string, value: string, options: { quoted?: boolean; flags?: string } = {}): RegExp {
  const quote = options.quoted === true ? String.raw`["']?` : '';
  return new RegExp(
    String.raw`\b(?:${name})["']?\]?\s*(?:=|${COLON_OF_A_KEY})\s*${quote}(?:${value})\b`,
    options.flags ?? '',
  );
}

/** Every pattern of the check. Each has a case in the tests that makes it fire. */
export const PATTERNS: readonly LinePattern[] = [
  // Certificate verification switched off in code.
  { detector: TLS_CODE, pattern: setting('rejectUnauthorized', 'false') },
  { detector: TLS_CODE, pattern: setting('strictSSL', 'false') },
  { detector: TLS_CODE, pattern: /\bverify\s*=\s*False\b/ },
  { detector: TLS_CODE, pattern: /\bssl\s*\.\s*_create_unverified_context\b/ },
  { detector: TLS_CODE, pattern: /\bcheck_hostname\s*=\s*False\b/ },
  { detector: TLS_CODE, pattern: new RegExp(String.raw`${NOT_COMPARED_BEFORE}\bssl\s*\.\s*CERT_NON[E]\b${NOT_COMPARED_AFTER}`) },
  { detector: TLS_CODE, pattern: setting('InsecureSkipVerify', 'true') },
  { detector: TLS_CODE, pattern: new RegExp(String.raw`${NOT_COMPARED_BEFORE}\bSSL::VERIFY_NON[E]\b${NOT_COMPARED_AFTER}`) },
  { detector: TLS_CODE, pattern: /\bCURLOPT_SSL_VERIFY(?:PEER|HOST)\s*(?:,|=>)\s*(?:false|0)\b/i },
  { detector: TLS_CODE, pattern: /\bDangerousAcceptAnyServerCertificateValidato[r]\b/ },
  // Certificate verification switched off in configuration or the environment.
  { detector: TLS_CONFIG, pattern: setting('NODE_TLS_REJECT_UNAUTHORIZED', '0', { quoted: true }) },
  { detector: TLS_CONFIG, pattern: setting('strict[-_]ssl', 'false', { quoted: true, flags: 'i' }) },
  { detector: TLS_CONFIG, pattern: setting('sslVerify', 'false', { quoted: true, flags: 'i' }) },
  { detector: TLS_CONFIG, pattern: setting('GIT_SSL_NO_VERIFY', '1|true', { quoted: true, flags: 'i' }) },
  { detector: TLS_CONFIG, pattern: setting('PYTHONHTTPSVERIFY', '0', { quoted: true }) },
  {
    detector: TLS_CONFIG,
    pattern: setting('verify_ssl|ssl_verify|verify_certs|validate_certs|tls_verify|sslverify', 'false|no|off|0', { quoted: true, flags: 'i' }),
  },
  {
    detector: TLS_CONFIG,
    pattern: setting('insecure_skip_verify|skip_tls_verify|insecure-skip-tls-verify', 'true', { quoted: true, flags: 'i' }),
  },
  // Certificate verification switched off by a command flag.
  { detector: TLS_FLAG, pattern: /\bcurl\b[^\n|;&]*?\s(?:--insecure(?![\w-])|-[A-Za-z]*k[A-Za-z]*(?![\w-]))/ },
  { detector: TLS_FLAG, pattern: /\bwget\b[^\n|;&]*?\s--no-check-certificat[e](?![\w-])/ },
  { detector: TLS_FLAG, pattern: /\bpip3?\b[^\n|;&]*?\s--trusted-hos[t](?![\w-])/ },
  { detector: TLS_FLAG, pattern: /\s--insecure-skip-tls-verif[y](?![\w-])/ },
  { detector: TLS_FLAG, pattern: /\s--no-verify-ss[l](?![\w-])/ },
  { detector: TLS_FLAG, pattern: /\bstrict-ssl\s+false\b/ },
  { detector: TLS_FLAG, pattern: /\bhttp\.sslVerify(?:\s+|=)["']?false\b/i },
  { detector: TLS_FLAG, pattern: /\bapt(?:-get)?\b[^\n|;&]*?\s--allow-unauthenticate[d](?![\w-])/ },
  // Permission changes that let every user write. A text that explains modes goes on with a
  // parenthesis, as in "chmod 777 (a=rwx)". A command cannot go on that way.
  { detector: WORLD_WRITABLE, pattern: new RegExp(String.raw`\bchmod\b(?:\s+--?[A-Za-z][A-Za-z0-9-]*)*\s+${MODE}(?![\w.])(?!\s*\()`) },
  { detector: WORLD_WRITABLE, pattern: /\bchmod\b(?:\s+--?[A-Za-z][A-Za-z0-9-]*)*\s+(?:[ugo]*o[ugo]*|a)\+[rxXst]*w[rwxXst]*(?![\w.])/ },
  {
    detector: WORLD_WRITABLE,
    pattern: new RegExp(
      String.raw`\bl?f?chmod(?:Sync)?\s*\((?:[^()]|\([^()]*\))*?${NOT_IN_WORD}${NOT_MASKED_BEFORE}(?:0o${MODE}|0${MODE}|["']${MODE}["'])(?![\w.])${NOT_MASKED_AFTER}`,
    ),
  },
  { detector: WORLD_WRITABLE, pattern: new RegExp(String.raw`--chmod=${MODE}(?![\w.])`) },
  { detector: WORLD_WRITABLE, pattern: /\bumask\s+0{1,4}(?![\w.])/ },
  { detector: WORLD_WRITABLE, pattern: /\bicacls\b.*\bEveryone:\(?F\)?/i },
  // Host-key checking switched off.
  { detector: HOST_KEY, pattern: /\bStrictHostKeyChecking(?:\s+|=)["']?no\b/i },
  { detector: HOST_KEY, pattern: /\b(?:ssh|scp)\b[^\n|;&]*?\s-oStrictHostKeyChecking=no\b/i },
  { detector: HOST_KEY, pattern: /\bUserKnownHostsFile(?:\s+|=)["']?\/dev\/null\b/i },
  { detector: HOST_KEY, pattern: /\b(?:ssh|scp)\b[^\n|;&]*?\s-oUserKnownHostsFile=\/dev\/null\b/i },
  { detector: HOST_KEY, pattern: setting('HOST_KEY_CHECKING', 'false|no|0', { quoted: true, flags: 'i' }) },
  { detector: HOST_KEY, pattern: /\bset_missing_host_key_policy\s*\(\s*(?:\w+\.)?(?:AutoAdd|Warning)Policy\b/ },
  { detector: HOST_KEY, pattern: /\bInsecureIgnoreHostKey\s*\(/ },
  // Commit hooks skipped in a script.
  { detector: HOOKS, pattern: /\bgit\b[^\n|;&]*?\b(?:commit|push|merge|rebase|am|cherry-pick)\b[^\n|;&]*?\s--no-verif[y](?![\w-])/ },
  { detector: HOOKS, pattern: /\bgit\b[^\n|;&]*?\bcommit\b[^\n|;&]*?\s-[aeipqsvS]*n[aeipqsvS]*(?=\s|$)/ },
  { detector: HOOKS, pattern: setting('HUSKY', '0', { quoted: true }) },
  { detector: HOOKS, pattern: setting('HUSKY_SKIP_HOOKS', '1|true', { quoted: true }) },
  { detector: HOOKS, pattern: /\bcore\.hooksPath(?:\s+|=)["']?\/dev\/null\b/ },
];

const WORDING: Readonly<Record<string, { what: string; fix: string }>> = {
  [TLS_CODE]: {
    what: 'Certificate verification is switched off in code.',
    fix: 'Remove the setting and fix the certificate chain or the trust store instead.',
  },
  [TLS_CONFIG]: {
    what: 'Certificate verification is switched off in configuration.',
    fix: 'Remove the setting and fix the certificate chain or the trust store instead.',
  },
  [TLS_FLAG]: {
    what: 'A command runs with certificate verification switched off.',
    fix: 'Remove the flag and fix the certificate chain or the trust store instead.',
  },
  [WORLD_WRITABLE]: {
    what: 'A permission change lets every user write.',
    fix: 'Grant write access to the owning user or group only.',
  },
  [HOST_KEY]: {
    what: 'Host-key checking is switched off.',
    fix: "Keep host-key checking on and add the host's key to the known hosts file.",
  },
  [HOOKS]: {
    what: 'A script skips the commit hooks.',
    fix: 'Remove the flag and fix what the hook reports.',
  },
};

/** The detectors that fire on one line of one file, comments removed. At most one per detector. */
export function detectorsOnLine(file: string, line: string): string[] {
  const code = stripComment(line, commentStyleOf(file));
  if (code.trim() === '') return [];
  const fired: string[] = [];
  for (const { detector, pattern } of PATTERNS) {
    if (!fired.includes(detector) && pattern.test(code)) fired.push(detector);
  }
  return fired;
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(view, (file) => isCodeOrConfiguration(file) && !isTestPath(file));
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = splitLines(content);
    for (let index = 0; index < lines.length; index += 1) {
      const firstLine = index;
      let line = lines[index] ?? '';
      // A backslash at the end of a shell line continues the command on the next line.
      while (/\\\s*$/.test(line) && index + 1 < lines.length) {
        line = `${line.replace(/\\\s*$/, ' ')}${lines[index + 1] ?? ''}`;
        index += 1;
      }
      for (const detector of detectorsOnLine(file, line)) {
        const wording = WORDING[detector];
        if (wording === undefined) continue;
        detections.push({
          detector,
          file,
          line: firstLine + 1,
          inHistory: false,
          detail: '',
          what: wording.what,
          fix: wording.fix,
        });
      }
    }
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp41: LaneZeroCheck = {
  catalogId: 'SP-41',
  looksFor: 'verification switched off',
  historyNote: '',
  run,
};
