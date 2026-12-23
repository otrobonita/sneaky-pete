// The scope gate of section 5.2. Steps run in order and the first failure is the refusal.
// The gate decides from values given to it; it reads no file and no clock.

import { canonicalize } from '../core/canonical.js';
import { FAMILY_IDS } from '../core/catalog.js';
import { sha256OfCanonical } from '../core/hash.js';
import type {
  FamilyId,
  Impact,
  JsonValue,
  JurisdictionPack,
  Lane,
  ScopeFile,
  ScopeTarget,
  ScopeToken,
} from '../core/types.js';
import { normalizeNow } from './clock.js';
import { isEd25519PublicKey, verifyEd25519 } from './ed25519.js';
import { isUnreviewedReviewer, packAllowsLane, validateJurisdictionPack } from './jurisdiction.js';

export type GateStep =
  | 'kill-switch'
  | 'token-schema'
  | 'signature'
  | 'identities'
  | 'time'
  | 'lanes-and-families'
  | 'targets'
  | 'self-scheduled'
  | 'jurisdiction'
  | 'authorization'
  | 'control-proof';

export type GateRefusalCode =
  | 'stop-file'
  | 'malformed-token'
  | 'bad-signature'
  | 'unknown-signer'
  | 'signer-is-bot'
  | 'invalid-identities'
  | 'not-yet-valid'
  | 'expired'
  | 'lane-not-in-token'
  | 'family-not-in-token'
  | 'target-not-in-token'
  | 'scope-file-mismatch'
  | 'environment-not-covered'
  | 'lane-not-allowed-by-environment'
  | 'impact-exceeds-environment'
  | 'self-scheduled-not-granted'
  | 'outside-window'
  | 'invalid-scope-file'
  | 'malformed-request'
  | 'lane-one-needs-repository'
  | 'no-jurisdiction-pack'
  | 'invalid-jurisdiction-pack'
  | 'jurisdiction-country-mismatch'
  | 'lane-not-allowed-by-pack'
  | 'token-not-authorized-by-pack'
  | 'validity-exceeds-pack'
  | 'pack-not-reviewed'
  | 'control-proof-required'
  | 'control-proof-failed';

export interface GateRequest {
  lanes: readonly Lane[];
  families: readonly FamilyId[];
  targets: readonly ScopeTarget[];
  impacts: readonly Impact[];
  selfScheduled: boolean;
}

export interface GateInput {
  now: string;
  token: unknown;
  identities: unknown;
  jurisdiction: unknown | null;
  scopeFile: ScopeFile | null;
  stopFile: boolean;
  request: GateRequest;
  /** For a lane 2 request: the caller verified the control proof (section 5.3). */
  controlProofVerified?: boolean;
}

export type GateResult =
  | { allowed: true; steps: GateStep[]; token: ScopeToken }
  | {
      allowed: false;
      code: GateRefusalCode;
      step: GateStep;
      steps: GateStep[];
      message: string;
      tokenId: string | null;
    };

export interface Identity {
  id: string;
  kind: 'person' | 'bot';
  displayName: string;
  publicKey: string;
}

export interface IdentitiesFile {
  version: 'sneaky-pete.identities.v1';
  identities: Identity[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isWholeNumberAtLeast(value: unknown, min: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min;
}

/** Problems of a scope token against the shape in section 2.4. Empty means valid. */
export function validateScopeToken(value: unknown): string[] {
  if (!isRecord(value)) return ['The token is not an object.'];
  const problems: string[] = [];
  if (value['version'] !== 'sneaky-pete.token.v1') problems.push('version must be sneaky-pete.token.v1.');
  if (!nonEmptyString(value['tokenId'])) problems.push('tokenId must be a non-empty string.');
  const issuedTo = value['issuedTo'];
  if (!isRecord(issuedTo) || (issuedTo['kind'] !== 'person' && issuedTo['kind'] !== 'bot') || !nonEmptyString(issuedTo['id'])) {
    problems.push('issuedTo must be { kind: person | bot, id }.');
  }
  const signedBy = value['signedBy'];
  if (
    !isRecord(signedBy) ||
    !nonEmptyString(signedBy['id']) ||
    !nonEmptyString(signedBy['publicKey']) ||
    !isEd25519PublicKey(signedBy['publicKey'])
  ) {
    problems.push('signedBy must be { id, publicKey } with an Ed25519 base64url public key.');
  }
  if (typeof value['country'] !== 'string' || !/^[A-Z]{2}$/.test(value['country'])) {
    problems.push('country must be two capital letters.');
  }
  if (!Array.isArray(value['targets'])) {
    problems.push('targets must be an array.');
  } else {
    for (const target of value['targets']) {
      if (!isRecord(target)) {
        problems.push('a target must be an object.');
        continue;
      }
      if (target['kind'] === 'repository') {
        if (!nonEmptyString(target['commit'])) problems.push('a repository target needs a commit.');
      } else if (target['kind'] === 'host') {
        if (
          (target['scheme'] !== 'https' && target['scheme'] !== 'http') ||
          !nonEmptyString(target['hostname']) ||
          !isWholeNumberAtLeast(target['port'], 1)
        ) {
          problems.push('a host target needs scheme, hostname and port.');
        }
      } else {
        problems.push('a target kind must be repository or host.');
      }
    }
  }
  const scopeFile = value['scopeFile'];
  if (scopeFile !== null) {
    if (!isRecord(scopeFile) || typeof scopeFile['digest'] !== 'string' || !/^[0-9a-f]{64}$/.test(scopeFile['digest'])) {
      problems.push('scopeFile must be null or { digest, environmentTags }.');
    } else if (!Array.isArray(scopeFile['environmentTags']) || !scopeFile['environmentTags'].every(nonEmptyString)) {
      problems.push('scopeFile.environmentTags must be strings.');
    }
  }
  if (typeof value['selfScheduled'] !== 'boolean') problems.push('selfScheduled must be a boolean.');
  if (!Array.isArray(value['lanes']) || !value['lanes'].every((lane) => lane === 0 || lane === 1 || lane === 2)) {
    problems.push('lanes must hold lane numbers.');
  }
  if (
    !Array.isArray(value['families']) ||
    !value['families'].every((family) => (FAMILY_IDS as readonly string[]).includes(family as string))
  ) {
    problems.push('families must hold family letters.');
  }
  for (const field of ['notBefore', 'notAfter']) {
    if (typeof value[field] !== 'string' || normalizeNow(value[field] as string) === null) {
      problems.push(`${field} must be an ISO 8601 date and time.`);
    }
  }
  const budget = value['requestBudget'];
  if (
    !isRecord(budget) ||
    !isWholeNumberAtLeast(budget['total'], 0) ||
    !isWholeNumberAtLeast(budget['perSecond'], 1) ||
    !isWholeNumberAtLeast(budget['burst'], 1)
  ) {
    problems.push('requestBudget must be { total, perSecond, burst }.');
  }
  if (value['controlProof'] !== null) {
    const proof = value['controlProof'];
    if (!isRecord(proof)) {
      problems.push('controlProof must be null or an object.');
    } else if (proof['kind'] === 'dns-txt') {
      if (!nonEmptyString(proof['record']) || !nonEmptyString(proof['value'])) {
        problems.push('a dns-txt controlProof needs record and value.');
      }
    } else if (proof['kind'] === 'well-known-file') {
      if (!nonEmptyString(proof['url']) || !nonEmptyString(proof['value'])) {
        problems.push('a well-known-file controlProof needs url and value.');
      }
    } else {
      problems.push('controlProof kind must be dns-txt or well-known-file.');
    }
  }
  if (!nonEmptyString(value['signature'])) problems.push('signature must be a non-empty string.');
  return problems;
}

/** Problems of an identities file (section 5.5); empty means valid. */
export function validateIdentities(value: unknown): string[] {
  if (!isRecord(value)) return ['The identities file is not an object.'];
  const problems: string[] = [];
  if (value['version'] !== 'sneaky-pete.identities.v1') problems.push('version must be sneaky-pete.identities.v1.');
  const identities = value['identities'];
  if (!Array.isArray(identities)) return [...problems, 'identities must be an array.'];
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const identity of identities) {
    if (
      !isRecord(identity) ||
      !nonEmptyString(identity['id']) ||
      (identity['kind'] !== 'person' && identity['kind'] !== 'bot') ||
      !nonEmptyString(identity['displayName']) ||
      typeof identity['publicKey'] !== 'string' ||
      !isEd25519PublicKey(identity['publicKey'])
    ) {
      problems.push('an identity must be { id, kind, displayName, publicKey }.');
      continue;
    }
    const id = identity['id'] as string;
    const key = identity['publicKey'] as string;
    if (ids.has(id)) problems.push(`identity id ${id} appears more than once.`);
    ids.add(id);
    if (keys.has(key)) problems.push('a public key may belong to only one identity.');
    keys.add(key);
  }
  return problems;
}

const ENVIRONMENT_CLASSES: readonly string[] = ['local', 'ephemeral', 'staging', 'production'];
const IMPACT_VALUES: readonly Impact[] = ['read-only', 'canary-write', 'intrusive'];
const TRIGGER_VALUES: readonly string[] = [
  'manual',
  'commit',
  'dependency-change',
  'deploy',
  'new-environment',
  'promotion',
  'identity-change',
  'agent-change',
  'schedule',
  'retest',
  'teardown',
];

export function validateScopeFile(value: unknown): string[] {
  if (!isRecord(value)) return ['The scope file is not an object.'];
  const problems: string[] = [];
  if (value['version'] !== 'sneaky-pete.scope.v1') problems.push('version must be sneaky-pete.scope.v1.');
  if (!nonEmptyString(value['service'])) problems.push('service must be a non-empty string.');
  if (!Array.isArray(value['environments'])) {
    problems.push('environments must be an array.');
  } else {
    value['environments'].forEach((environment, index) => {
      const where = `environments[${String(index)}]`;
      if (!isRecord(environment)) {
        problems.push(`${where} must be an object.`);
        return;
      }
      if (!nonEmptyString(environment['name'])) problems.push(`${where}.name must be a non-empty string.`);
      if (!ENVIRONMENT_CLASSES.includes(environment['class'] as string)) {
        problems.push(`${where}.class must be local, ephemeral, staging or production.`);
      }
      if (!Array.isArray(environment['hosts'])) {
        problems.push(`${where}.hosts must be an array.`);
      } else {
        environment['hosts'].forEach((host, hostIndex) => {
          if (
            !isRecord(host) ||
            (host['scheme'] !== 'https' && host['scheme'] !== 'http') ||
            !nonEmptyString(host['hostname']) ||
            !isWholeNumberAtLeast(host['port'], 1)
          ) {
            problems.push(`${where}.hosts[${String(hostIndex)}] must be a scheme, hostname and port.`);
          }
        });
      }
      if (!Array.isArray(environment['tags']) || !environment['tags'].every(nonEmptyString)) {
        problems.push(`${where}.tags must be an array of strings.`);
      }
      if (
        !Array.isArray(environment['lanes']) ||
        !environment['lanes'].every((lane) => lane === 0 || lane === 1 || lane === 2)
      ) {
        problems.push(`${where}.lanes must hold lane numbers.`);
      }
      if (!IMPACT_VALUES.includes(environment['maxImpact'] as Impact)) {
        problems.push(`${where}.maxImpact must be read-only, canary-write or intrusive.`);
      }
    });
  }
  if (!Array.isArray(value['excludedPaths']) || !value['excludedPaths'].every((path) => typeof path === 'string')) {
    problems.push('excludedPaths must be an array of strings.');
  }
  const budget = value['budget'];
  if (
    !isRecord(budget) ||
    !isWholeNumberAtLeast(budget['total'], 0) ||
    !isWholeNumberAtLeast(budget['perSecond'], 1) ||
    !isWholeNumberAtLeast(budget['burst'], 1)
  ) {
    problems.push('budget must be { total, perSecond, burst }.');
  }
  if (!Array.isArray(value['windows'])) {
    problems.push('windows must be an array.');
  } else {
    value['windows'].forEach((window, index) => {
      if (
        !isRecord(window) ||
        !Array.isArray(window['days']) ||
        !window['days'].every((day) => typeof day === 'string') ||
        typeof window['from'] !== 'string' ||
        minutesOf(window['from']) === null ||
        typeof window['to'] !== 'string' ||
        minutesOf(window['to']) === null ||
        !nonEmptyString(window['timeZone'])
      ) {
        problems.push(`windows[${String(index)}] must be { days, from, to, timeZone }.`);
      }
    });
  }
  if (!Array.isArray(value['triggers']) || !value['triggers'].every((trigger) => TRIGGER_VALUES.includes(trigger as string))) {
    problems.push('triggers must hold trigger kinds.');
  }
  if (!Array.isArray(value['contacts'])) {
    problems.push('contacts must be an array.');
  } else {
    value['contacts'].forEach((contact, index) => {
      if (!isRecord(contact) || !nonEmptyString(contact['role']) || !nonEmptyString(contact['address'])) {
        problems.push(`contacts[${String(index)}] must be { role, address }.`);
      }
    });
  }
  if (!nonEmptyString(value['stopFile'])) problems.push('stopFile must be a non-empty string.');
  return problems;
}

const IMPACT_RANK: Record<Impact, number> = { 'read-only': 0, 'canary-write': 1, intrusive: 2 };

function minutesOf(text: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  if (match === null) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) return null;
  return hours * 60 + minutes;
}

export function inWindow(
  now: Date,
  window: { days: string[]; from: string; to: string; timeZone: string },
): boolean {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: window.timeZone,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    return false;
  }
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  const day = get('weekday').toLowerCase().slice(0, 3);
  const nowMinutes = Number(get('hour')) * 60 + Number(get('minute'));
  const dayMatches = (candidate: string): boolean =>
    window.days.some((allowed) => allowed.toLowerCase().slice(0, 3) === candidate);
  const dayAllowed = dayMatches(day);
  const from = minutesOf(window.from);
  const to = minutesOf(window.to);
  if (from === null || to === null) return false;
  // from == to is a whole day. 24:00 is accepted as the end of a whole-day window.
  if (from === to) return dayAllowed;
  if (from < to) return dayAllowed && nowMinutes >= from && nowMinutes < to;
  // An overnight window that starts on an allowed day includes the next morning.
  if (nowMinutes >= from) return dayAllowed;
  if (nowMinutes < to) {
    const previous = new Date(Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')) - 1));
    const previousDay = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][previous.getUTCDay()] ?? '';
    return dayMatches(previousDay);
  }
  return false;
}

interface HostLike {
  scheme: 'https' | 'http';
  hostname: string;
  port: number;
}

function sameHost(a: HostLike, b: HostLike): boolean {
  return a.scheme === b.scheme && a.hostname === b.hostname && a.port === b.port;
}

function sameTarget(a: ScopeTarget, b: ScopeTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'repository' && b.kind === 'repository') return a.commit === b.commit;
  if (a.kind === 'host' && b.kind === 'host') return sameHost(a, b);
  return false;
}

function isNonEmptyField(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0;
  return true;
}

/** Problems of the gate request itself; an empty request is not a small request. */
function gateRequestProblem(request: GateRequest): string | null {
  const raw = request as unknown as Record<string, unknown>;
  const lanes = raw['lanes'];
  const families = raw['families'];
  const targets = raw['targets'];
  const impacts = raw['impacts'];
  if (!Array.isArray(lanes) || !Array.isArray(families) || !Array.isArray(targets) || !Array.isArray(impacts)) {
    return 'The request must hold arrays of lanes, families, targets and impacts.';
  }
  if (lanes.length === 0) return 'The request names no lane.';
  if (families.length === 0) return 'The request names no family.';
  if (targets.length === 0) return 'The request names no target.';
  if (impacts.length === 0) return 'The request names no impact.';
  if (!lanes.every((lane) => lane === 0 || lane === 1 || lane === 2)) return 'The request has an unknown lane.';
  if (!families.every((family) => (FAMILY_IDS as readonly unknown[]).includes(family))) {
    return 'The request has an unknown family.';
  }
  for (const target of targets) {
    if (!isRecord(target)) return 'A requested target is not an object.';
    if (target['kind'] === 'repository') {
      if (!nonEmptyString(target['commit'])) return 'A repository target needs a commit.';
    } else if (target['kind'] === 'host') {
      if (
        (target['scheme'] !== 'https' && target['scheme'] !== 'http') ||
        !nonEmptyString(target['hostname']) ||
        !isWholeNumberAtLeast(target['port'], 1)
      ) {
        return 'A host target needs scheme, hostname and port.';
      }
    } else {
      return 'A requested target kind must be repository or host.';
    }
  }
  if (!impacts.every((impact) => IMPACT_VALUES.includes(impact as Impact))) {
    return 'The request has an unknown impact.';
  }
  return null;
}

/**
 * Section 5.2, steps 1 to 11. Returns the first refusal, or allowed with the steps that ran.
 */
export function verifyGate(input: GateInput): GateResult {
  const steps: GateStep[] = [];
  const fail = (step: GateStep, code: GateRefusalCode, message: string, tokenId: string | null = null): GateResult => ({
    allowed: false,
    code,
    step,
    steps,
    message,
    tokenId,
  });

  if (input.stopFile) return fail('kill-switch', 'stop-file', 'A stop file is present. No run starts.');
  steps.push('kill-switch');

  const tokenProblems = validateScopeToken(input.token);
  if (tokenProblems.length > 0) {
    return fail('token-schema', 'malformed-token', `The token is malformed: ${tokenProblems[0] ?? ''}`);
  }
  const token = input.token as ScopeToken;
  steps.push('token-schema');

  const unsigned = { ...(token as unknown as Record<string, JsonValue>) };
  delete unsigned['signature'];
  let signatureOkay: boolean;
  try {
    signatureOkay = verifyEd25519(canonicalize(unsigned), token.signature, token.signedBy.publicKey);
  } catch {
    // A string with a lone surrogate cannot be canonical JSON; it cannot have a valid signature.
    signatureOkay = false;
  }
  if (!signatureOkay) {
    return fail('signature', 'bad-signature', 'The Ed25519 signature of the token does not match.');
  }
  steps.push('signature');

  const identityProblems = validateIdentities(input.identities);
  if (identityProblems.length > 0) {
    return fail('identities', 'invalid-identities', `The identities file is malformed: ${identityProblems[0] ?? ''}`);
  }
  const identities = input.identities as IdentitiesFile;
  const signer = identities.identities.find(
    (identity) => identity.id === token.signedBy.id && identity.publicKey === token.signedBy.publicKey,
  );
  if (signer === undefined) return fail('identities', 'unknown-signer', 'The signer is not in the identities file.');
  if (signer.kind !== 'person') return fail('identities', 'signer-is-bot', 'The signer is registered as a bot, not a person.');
  steps.push('identities');

  const nowMs = normalizeNow(input.now) === null ? Number.NaN : Date.parse(input.now);
  const notBefore = Date.parse(token.notBefore);
  const notAfter = Date.parse(token.notAfter);
  if (Number.isNaN(nowMs) || nowMs < notBefore) return fail('time', 'not-yet-valid', 'The token is not valid yet.');
  if (nowMs > notAfter) return fail('time', 'expired', 'The token has expired.');
  steps.push('time');

  const requestProblem = gateRequestProblem(input.request);
  if (requestProblem !== null) return fail('lanes-and-families', 'malformed-request', requestProblem);
  if (
    input.request.lanes.includes(1) &&
    !input.request.targets.some((target) => target?.kind === 'repository')
  ) {
    return fail(
      'lanes-and-families',
      'lane-one-needs-repository',
      'Lane 1 needs a repository target with a commit.',
    );
  }
  for (const lane of input.request.lanes) {
    if (!token.lanes.includes(lane)) return fail('lanes-and-families', 'lane-not-in-token', `The token does not grant lane ${String(lane)}.`);
  }
  for (const family of input.request.families) {
    if (!token.families.includes(family)) {
      return fail('lanes-and-families', 'family-not-in-token', `The token does not grant family ${family}.`);
    }
  }
  steps.push('lanes-and-families');

  let scope: ScopeFile | null = null;
  if (token.scopeFile !== null) {
    if (input.scopeFile === null) {
      return fail('targets', 'scope-file-mismatch', 'The token names a scope file and none was given.');
    }
    if (validateScopeFile(input.scopeFile).length > 0) {
      return fail('targets', 'invalid-scope-file', 'The scope file is malformed.');
    }
    if (sha256OfCanonical(input.scopeFile) !== token.scopeFile.digest) {
      return fail('targets', 'scope-file-mismatch', 'The scope file does not have the digest the token names.');
    }
    scope = input.scopeFile;
  }

  for (const requested of input.request.targets) {
    if (token.targets.some((candidate) => sameTarget(candidate, requested))) continue;
    if (scope === null || token.scopeFile === null) {
      return fail('targets', 'target-not-in-token', 'The requested target is not in the token.');
    }
    if (requested.kind !== 'host') {
      return fail('targets', 'target-not-in-token', 'A repository target is not covered by a scope file.');
    }
    const environment = scope.environments.find((candidate) =>
      candidate.hosts.some((host) => sameHost(host, requested)),
    );
    if (environment === undefined) {
      return fail('targets', 'environment-not-covered', 'No environment of the scope file holds the requested host.');
    }
    if (!token.scopeFile.environmentTags.every((tag) => environment.tags.includes(tag))) {
      return fail('targets', 'environment-not-covered', 'The environment does not carry every tag the token requires.');
    }
    for (const lane of input.request.lanes) {
      if (!environment.lanes.includes(lane)) {
        return fail('targets', 'lane-not-allowed-by-environment', `The environment does not allow lane ${String(lane)}.`);
      }
    }
    const allowedRank = IMPACT_RANK[environment.maxImpact] ?? 0;
    for (const impact of input.request.impacts) {
      if (IMPACT_RANK[impact] > allowedRank) {
        return fail('targets', 'impact-exceeds-environment', 'A requested impact exceeds the environment maxImpact.');
      }
    }
  }
  steps.push('targets');

  if (input.request.selfScheduled) {
    if (!token.selfScheduled) {
      return fail('self-scheduled', 'self-scheduled-not-granted', 'The token does not allow self-scheduled runs.');
    }
    if (scope === null || !scope.windows.some((window) => inWindow(new Date(nowMs), window))) {
      return fail('self-scheduled', 'outside-window', 'The time is outside every window of the scope file.');
    }
  }
  steps.push('self-scheduled');

  const wantsLaneTwo = input.request.lanes.includes(2);
  let pack: JurisdictionPack | null = null;
  if (input.jurisdiction === null) {
    if (wantsLaneTwo) return fail('jurisdiction', 'no-jurisdiction-pack', 'Lane 2 needs a jurisdiction pack.');
  } else {
    const packProblems = validateJurisdictionPack(input.jurisdiction);
    if (packProblems.length > 0) {
      return fail('jurisdiction', 'invalid-jurisdiction-pack', `The jurisdiction pack is malformed: ${packProblems[0] ?? ''}`);
    }
    pack = input.jurisdiction as JurisdictionPack;
  }
  if (pack !== null && pack.country !== token.country) {
    return fail(
      'jurisdiction',
      'jurisdiction-country-mismatch',
      `The token names country ${token.country}, and the jurisdiction pack is for ${pack.country}.`,
    );
  }
  steps.push('jurisdiction');

  if (pack !== null) {
    for (const lane of input.request.lanes) {
      if (!packAllowsLane(pack, lane)) {
        return fail(
          'authorization',
          lane === 2 && isUnreviewedReviewer(pack.reviewedBy) ? 'pack-not-reviewed' : 'lane-not-allowed-by-pack',
          `The jurisdiction pack does not allow lane ${String(lane)}.`,
        );
      }
    }
    const record = token as unknown as Record<string, unknown>;
    for (const field of pack.authorization.requiredFields) {
      if (!isNonEmptyField(record[field])) {
        return fail('authorization', 'token-not-authorized-by-pack', `The jurisdiction pack requires the token field ${field}.`);
      }
    }
    if ((notAfter - notBefore) / 86_400_000 > pack.authorization.maxValidityDays) {
      return fail('authorization', 'validity-exceeds-pack', 'The token is valid for longer than the pack allows.');
    }
    if (pack.authorization.controlProofRequired && token.controlProof === null) {
      return fail('authorization', 'control-proof-required', 'The jurisdiction pack requires a control proof.');
    }
  }
  steps.push('authorization');

  if (wantsLaneTwo) {
    if (token.controlProof === null) {
      return fail('control-proof', 'control-proof-required', 'Lane 2 needs a control proof.');
    }
    if (input.controlProofVerified !== true) {
      return fail('control-proof', 'control-proof-failed', 'The control proof was not verified.');
    }
  }
  steps.push('control-proof');

  return { allowed: true, steps, token };
}

/** Signs a token without its signature field. */
export function signScopeToken(
  token: Omit<ScopeToken, 'signature'>,
  sign: (message: string) => string,
): ScopeToken {
  return { ...token, signature: sign(canonicalize(token as unknown as JsonValue)) };
}
