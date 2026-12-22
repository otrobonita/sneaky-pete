import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canonicalize, roundSix, toPrettyJson } from '../src/core/canonical.js';
import {
  PROBABLE_THRESHOLD,
  UNCALIBRATED_PRIOR,
  fuse,
  labelFor,
  likelihoodRatio,
  wilsonInterval,
} from '../src/core/formulas.js';
import { globToRegExp, matchesGlob } from '../src/core/glob.js';
import { redactSecret, sha256Hex, sha256OfCanonical } from '../src/core/hash.js';
import { isIgnored, parseIgnoreFile } from '../src/core/ignore.js';
import { Prng } from '../src/core/prng.js';
import {
  SYNTHETIC_FILE_MARKER,
  SYNTHETIC_MARKER_LINES,
  commentStyleOf,
  compareCodeUnits,
  extensionOf,
  identifierWords,
  isDocumentation,
  isMarkedSynthetic,
  lineOfIndex,
  shannonEntropy,
  splitLines,
  stripComment,
} from '../src/core/text.js';
import { normalizeNow } from '../src/gate/clock.js';

describe('canonical JSON', () => {
  it('sorts keys, drops whitespace and keeps array order', () => {
    assert.equal(canonicalize({ b: 1, a: [3, 1, 2], c: { z: null, y: true } }), '{"a":[3,1,2],"b":1,"c":{"y":true,"z":null}}');
  });

  it('sorts keys by UTF-16 code units, not by locale', () => {
    assert.equal(canonicalize({ a: 1, Z: 2, 'å': 3, _: 4 }), '{"Z":2,"_":4,"a":1,"å":3}');
  });

  it('writes numbers the way ECMAScript does', () => {
    assert.equal(canonicalize([1, 1.5, -0, 1e21, 0.000001, 1e-7, 100]), '[1,1.5,0,1e+21,0.000001,1e-7,100]');
  });

  it('escapes only what the scheme names', () => {
    assert.equal(canonicalize('a"b\\c\n\u0001é'), '"a\\"b\\\\c\\n\\u0001é"');
  });

  it('gives the same text for the same value built in another order', () => {
    const one: Record<string, number> = {};
    one['x'] = 1;
    one['y'] = 2;
    const two: Record<string, number> = {};
    two['y'] = 2;
    two['x'] = 1;
    assert.equal(canonicalize(one), canonicalize(two));
  });

  it('refuses values that have no canonical form', () => {
    assert.throws(() => canonicalize(Number.NaN), TypeError);
    assert.throws(() => canonicalize(Number.POSITIVE_INFINITY), TypeError);
    assert.throws(() => canonicalize({ a: undefined }), TypeError);
    assert.throws(() => canonicalize(new Map()), TypeError);
    assert.throws(() => canonicalize(() => 1), TypeError);
    assert.throws(() => canonicalize('\ud800'), TypeError);
  });

  it('tells a surrogate pair from a lone surrogate at every boundary', () => {
    for (const pair of ['𐀀', '😀', '􏿿']) {
      assert.equal(canonicalize(pair), `"${pair}"`);
    }
    for (const neighbor of ['퟿', '']) assert.equal(canonicalize(neighbor), `"${neighbor}"`);
    const lone = ['\ud800', '\udbff', '\udc00', '\udfff', '\ud800a', 'a\udc00', '\ud800𐀀', '\ud800\udbff', '\ud800'];
    for (const text of lone) assert.throws(() => canonicalize(text), TypeError, JSON.stringify(text));
    assert.throws(() => canonicalize({ ['\udc00']: 1 }), TypeError);
  });

  it('lays out the same value over lines for files people read', () => {
    assert.equal(toPrettyJson({ b: [1], a: 'x' }), '{\n  "a": "x",\n  "b": [\n    1\n  ]\n}\n');
    assert.equal(canonicalize(JSON.parse(toPrettyJson({ b: [1], a: 'x' }))), '{"a":"x","b":[1]}');
    assert.equal(
      toPrettyJson({ '2': 'two', '10': 'ten', a: 'a' }),
      '{\n  "10": "ten",\n  "2": "two",\n  "a": "a"\n}\n',
    );
  });

  it('rounds to six decimals', () => {
    assert.equal(roundSix(21 / 22), 0.954545);
    assert.equal(roundSix(0.8388704), 0.83887);
    assert.equal(roundSix(1), 1);
  });
});

describe('hashing and redaction', () => {
  it('matches the published SHA-256 test vectors', () => {
    assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('hashes a value through its canonical form', () => {
    assert.equal(sha256OfCanonical({ b: 1, a: 2 }), sha256Hex('{"a":2,"b":1}'));
    assert.equal(sha256OfCanonical({ b: 1, a: 2 }), sha256OfCanonical({ a: 2, b: 1 }));
  });

  it('redacts a secret to its first four characters and a digest', () => {
    const value = 'abcd-the-rest-is-never-shown';
    const redacted = redactSecret(value);
    assert.equal(redacted, `abcd~sha256:${sha256Hex(value)}`);
    assert.match(redacted, /^.{4}~sha256:[0-9a-f]{64}$/);
    assert.ok(!redacted.includes('the-rest'));
  });
});

describe('the seeded generator', () => {
  it('gives the same sequence for the same label', () => {
    const a = new Prng('label');
    const b = new Prng('label');
    const first = Array.from({ length: 50 }, () => a.nextUint32());
    const second = Array.from({ length: 50 }, () => b.nextUint32());
    assert.deepEqual(first, second);
  });

  it('gives another sequence for another label', () => {
    const a = new Prng('label-1');
    const b = new Prng('label-2');
    assert.notDeepEqual(
      Array.from({ length: 8 }, () => a.nextUint32()),
      Array.from({ length: 8 }, () => b.nextUint32()),
    );
  });

  it('stays inside its bounds', () => {
    const prng = new Prng('bounds');
    for (let i = 0; i < 2000; i++) {
      const value = prng.int(7);
      assert.ok(Number.isInteger(value) && value >= 0 && value < 7);
      const ranged = prng.between(3, 5);
      assert.ok(ranged >= 3 && ranged <= 5);
    }
    assert.match(prng.chars('ab', 40), /^[ab]{40}$/);
    assert.ok(['x', 'y', 'z'].includes(prng.pick(['x', 'y', 'z'])));
  });

  it('refuses a bound it cannot honor', () => {
    const prng = new Prng('errors');
    assert.throws(() => prng.int(0), RangeError);
    assert.throws(() => prng.int(1.5), RangeError);
    assert.throws(() => prng.pick([]), RangeError);
  });

  it('honors the smallest bounds and reaches both ends of a range', () => {
    const prng = new Prng('small');
    for (let i = 0; i < 20; i++) {
      assert.equal(prng.int(1), 0);
      assert.equal(prng.between(4, 4), 4);
      assert.equal(prng.pick(['only']), 'only');
    }
    assert.equal(prng.chars('z', 3), 'zzz');
    assert.equal(prng.chars('abc', 0), '');
    const drawn = new Set<number>();
    const ranged = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      drawn.add(prng.int(7));
      ranged.add(prng.between(3, 5));
    }
    assert.deepEqual([...drawn].sort(), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual([...ranged].sort(), [3, 4, 5]);
  });

  it('keeps the sequence it had, so that every fixture stays what it was', () => {
    // Fixtures are drawn from this sequence. A change here changes every twin without a word.
    const first = new Prng('sneaky-pete:golden');
    assert.deepEqual(Array.from({ length: 4 }, () => first.nextUint32()), [4049651038, 2601829781, 40293288, 3786634638]);
    const second = new Prng('sneaky-pete:golden:2');
    assert.deepEqual(Array.from({ length: 4 }, () => second.nextUint32()), [1750290750, 3582424309, 4002683422, 2071729436]);
  });
});

describe('formulas', () => {
  it('counts a likelihood ratio with one added to every count (7.7)', () => {
    assert.equal(likelihoodRatio({ seeded: 20, found: 20, fixedTwins: 20, findingsOnFixed: 0 }), 21);
    assert.equal(likelihoodRatio({ seeded: 20, found: 20, fixedTwins: 20, findingsOnFixed: 20 }), 1);
    assert.ok(likelihoodRatio({ seeded: 20, found: 0, fixedTwins: 20, findingsOnFixed: 0 }) > 0);
  });

  it('fuses a prior of 0.5 and a ratio of 21 into 21/22', () => {
    const fused = fuse(UNCALIBRATED_PRIOR, new Map([[0, [21]]]));
    assert.ok(Math.abs(fused - 21 / 22) < 1e-12);
    assert.equal(roundSix(fused), 0.954545);
  });

  it('multiplies across lanes and takes the largest ratio within a lane', () => {
    const withinLane = fuse(0.5, new Map([[0, [2, 21, 3]]]));
    assert.ok(Math.abs(withinLane - 21 / 22) < 1e-12);
    const acrossLanes = fuse(0.5, new Map([[0, [3]], [1, [4]]]));
    assert.ok(Math.abs(acrossLanes - 12 / 13) < 1e-12);
    assert.equal(fuse(0.25, new Map()), 0.25);
  });

  it('refuses a prior or a ratio outside its range', () => {
    assert.throws(() => fuse(0, new Map([[0, [2]]])), RangeError);
    assert.throws(() => fuse(1, new Map([[0, [2]]])), RangeError);
    assert.throws(() => fuse(0.5, new Map([[0, [0]]])), RangeError);
    assert.throws(() => fuse(0.5, new Map([[0, [Number.POSITIVE_INFINITY]]])), RangeError);
  });

  it('labels a finding from its probability and its proof', () => {
    assert.equal(PROBABLE_THRESHOLD, 0.5);
    assert.equal(labelFor(0.2, true), 'proven');
    assert.equal(labelFor(0.954545, false), 'probable');
    assert.equal(labelFor(0.5, false), 'probable');
    assert.equal(labelFor(0.499999, false), 'indicator');
  });

  it('gives the Wilson interval of section 7.5', () => {
    const [low, high] = wilsonInterval(1, 20);
    assert.equal(roundSix(low), 0.83887);
    assert.equal(high, 1);
    const [low0, high0] = wilsonInterval(0, 20);
    assert.equal(low0, 0);
    assert.equal(roundSix(high0), 0.16113);
    const [lowHalf, highHalf] = wilsonInterval(0.5, 100);
    assert.ok(Math.abs(lowHalf - 0.40383) < 1e-4 && Math.abs(highHalf - 0.59617) < 1e-4);
    assert.throws(() => wilsonInterval(0.5, 0), RangeError);
    assert.throws(() => wilsonInterval(1.5, 10), RangeError);
  });

  it('gives the interval of one trial in its closed form', () => {
    const z2 = 1.96 * 1.96;
    const [lowNone, highNone] = wilsonInterval(0, 1);
    assert.equal(lowNone, 0);
    assert.ok(Math.abs(highNone - z2 / (1 + z2)) < 1e-12);
    const [lowAll, highAll] = wilsonInterval(1, 1);
    assert.ok(Math.abs(lowAll - 1 / (1 + z2)) < 1e-12);
    assert.equal(highAll, 1);
    // With every trial a hit, the lower bound is n / (n + z squared).
    assert.ok(Math.abs(wilsonInterval(1, 20)[0] - 20 / (20 + z2)) < 1e-12);
    assert.throws(() => wilsonInterval(-0.1, 10), RangeError);
    assert.throws(() => wilsonInterval(0.5, -1), RangeError);
    assert.throws(() => wilsonInterval(Number.NaN, 10), RangeError);
    assert.throws(() => wilsonInterval(0.5, Number.NaN), RangeError);
  });
});

describe('globs and ignore files', () => {
  it('matches the forms the readers use', () => {
    assert.ok(matchesGlob('**', 'a/b/c.ts'));
    assert.ok(matchesGlob('src/**/*.ts', 'src/core/hash.ts'));
    assert.ok(matchesGlob('src/**/*.ts', 'src/hash.ts'));
    assert.ok(!matchesGlob('src/**/*.ts', 'tests/hash.ts'));
    assert.ok(!matchesGlob('src/*.ts', 'src/core/hash.ts'));
    assert.ok(matchesGlob('*.{json,yml}', 'ci.yml'));
    assert.ok(!matchesGlob('*.{json,yml}', 'ci.yaml'));
    assert.ok(matchesGlob('file?.txt', 'file1.txt'));
    assert.ok(!matchesGlob('file?.txt', 'file10.txt'));
    assert.ok(matchesGlob('[ab].md', 'a.md'));
    assert.ok(!matchesGlob('[!ab].md', 'a.md'));
    assert.ok(!matchesGlob('a.b', 'aXb'));
    assert.equal(globToRegExp('src/**'), globToRegExp('src/**'));
  });

  it('lets a double asterisk span folders only where it stands as a whole segment', () => {
    assert.ok(matchesGlob('a/**/b', 'a/b'));
    assert.ok(matchesGlob('a/**/b', 'a/x/y/b'));
    assert.ok(!matchesGlob('a/**/b', 'a/xb'));
    assert.ok(!matchesGlob('a/**/b', 'xa/b'));
    assert.ok(matchesGlob('a/**', 'a/x/y'));
    assert.ok(!matchesGlob('a/**', 'b/x'));
  });

  it('reads a character class the way a path pattern means it', () => {
    assert.ok(matchesGlob('[a-c].md', 'b.md'));
    assert.ok(!matchesGlob('[a-c].md', 'd.md'));
    assert.ok(matchesGlob('[^ab].md', 'c.md'));
    assert.ok(!matchesGlob('[^ab].md', 'a.md'));
    assert.ok(matchesGlob('[a^].md', '^.md'));
    // A closing bracket that comes first is a member of the class.
    assert.ok(matchesGlob('[]].md', '].md'));
    assert.ok(!matchesGlob('[]].md', 'a.md'));
    assert.ok(matchesGlob('[!]].md', 'a.md'));
    assert.ok(!matchesGlob('[!]].md', '].md'));
    // A class never matches a slash, so a pattern stays inside one folder.
    assert.ok(matchesGlob('a[!b]c', 'axc'));
    assert.ok(!matchesGlob('a[!b]c', 'a/c'));
    // A range that runs backwards holds no character. It must not stop the scan.
    assert.ok(!matchesGlob('[z-a].md', 'm.md'));
    assert.ok(matchesGlob('[!z-a].md', 'm.md'));
    assert.ok(!matchesGlob('x[!z-a]y', 'x/y'));
    // A bracket or a brace that never closes stands for itself.
    assert.ok(matchesGlob('[ab', '[ab'));
    assert.ok(matchesGlob('[!', '[!'));
    assert.ok(matchesGlob('{a', '{a'));
    assert.ok(matchesGlob('a/[b/c', 'a/[b/c'));
  });

  it('applies ignore rules in order, with negation and directory rules', () => {
    const rules = parseIgnoreFile(['# build output', 'dist/', '*.log', '!keep.log', '/only-at-root.txt', 'docs/**/draft.md', ''].join('\n'), '');
    assert.ok(isIgnored(rules, 'dist', true));
    assert.ok(!isIgnored(rules, 'dist', false));
    assert.ok(isIgnored(rules, 'a/b/debug.log', false));
    assert.ok(!isIgnored(rules, 'a/keep.log', false));
    assert.ok(isIgnored(rules, 'only-at-root.txt', false));
    assert.ok(!isIgnored(rules, 'sub/only-at-root.txt', false));
    assert.ok(isIgnored(rules, 'docs/x/y/draft.md', false));
    assert.ok(isIgnored(rules, 'docs/draft.md', false));
    assert.ok(!isIgnored(rules, 'src/draft.md', false));
  });

  it('applies a nested ignore file only below its own folder', () => {
    const rules = parseIgnoreFile('*.tmp\n', 'packages/a');
    assert.ok(isIgnored(rules, 'packages/a/x.tmp', false));
    assert.ok(isIgnored(rules, 'packages/a/deep/x.tmp', false));
    assert.ok(!isIgnored(rules, 'packages/b/x.tmp', false));
  });

  it('reads the double asterisk, the escapes and the classes of an ignore file', () => {
    const ignored = (content: string, path: string, isDirectory = false): boolean =>
      isIgnored(parseIgnoreFile(content, ''), path, isDirectory);
    // `**/` stands for any number of folders, also none.
    assert.ok(ignored('**/foo', 'foo'));
    assert.ok(ignored('**/foo', 'a/b/foo'));
    assert.ok(!ignored('**/foo', 'a/xfoo'));
    assert.ok(ignored('a/**/b', 'a/b'));
    assert.ok(ignored('a/**/b', 'a/x/y/b'));
    assert.ok(!ignored('a/**/b', 'a/xb'));
    // A trailing `/**` is everything inside the folder, not the folder itself.
    assert.ok(ignored('logs/**', 'logs/a/b.txt'));
    assert.ok(!ignored('logs/**', 'logs', true));
    assert.ok(!ignored('logs/**', 'other/logs/a'));
    // Any other run of asterisks acts as one asterisk, which stays inside a folder.
    assert.ok(ignored('a**/b', 'axx/b'));
    assert.ok(!ignored('a**/b', 'ab'));
    assert.ok(!ignored('a**/b', 'a/x/b'));
    // A backslash takes the special meaning from the character after it.
    assert.ok(ignored('\\#file', '#file'));
    assert.ok(ignored('\\!keep', '!keep'));
    assert.ok(ignored('star\\*', 'star*'));
    assert.ok(!ignored('star\\*', 'stars'));
    assert.ok(ignored('a\\ ', 'a '));
    assert.ok(!ignored('a ', 'a '));
    assert.ok(ignored('a ', 'a'));
    // Git strips trailing spaces, not trailing tabs.
    assert.ok(ignored('a\t', 'a\t'));
    assert.ok(!ignored('a\t', 'a'));
    // A backslash at the end stays a character. The pattern does not grow to match more.
    assert.ok(!ignored('name\\', 'name'));
    // One character, and never a slash.
    assert.ok(ignored('file?.txt', 'file1.txt'));
    assert.ok(!ignored('file?.txt', 'file10.txt'));
    assert.ok(ignored('[!a].txt', 'b.txt'));
    assert.ok(!ignored('[!a].txt', 'a.txt'));
    assert.ok(!ignored('a[!b]c', 'a/c'));
    // As in git, an unclosed bracket matches nothing, and non-ASCII class members
    // do not match a whole character while their ASCII companions still do.
    assert.ok(!ignored('[ab', '[ab'));
    assert.ok(!ignored('[é]', 'é'));
    assert.ok(ignored('[aé]', 'a'));
    assert.ok(!ignored('[aé]', 'é'));
    assert.ok(ignored('[éa-c]', 'b'));
    // A range that runs backwards holds no character. It must not stop the scan.
    assert.ok(!ignored('[z-a].txt', 'm.txt'));
    assert.ok(ignored(['[z-a].txt', '*.log'].join('\n'), 'x.log'));
    // A line that holds no pattern gives no rule, and a line may end in a carriage return.
    assert.deepEqual(parseIgnoreFile(['', '# note', '/', '!', '   '].join('\n'), ''), []);
    assert.ok(ignored('*.log\r\n', 'x.log'));
  });
});

/** Everything that ends a line (specification, section 3.2). */
const LINE_BREAKS = ['\n', '\r\n', '\r', '\u2028', '\u2029'];

describe('text helpers', () => {
  it('splits lines without their terminators', () => {
    assert.deepEqual(splitLines('a\r\nb\nc\n'), ['a', 'b', 'c']);
    assert.deepEqual(splitLines(''), []);
    assert.deepEqual(splitLines('a\n\nb'), ['a', '', 'b']);
    assert.equal(lineOfIndex('a\nb\nc', 0), 1);
    assert.equal(lineOfIndex('a\nb\nc', 2), 2);
    assert.equal(lineOfIndex('a\nb\nc', 4), 3);
  });

  it('ends a line at every kind of line break, and counts lines the same way', () => {
    for (const lineBreak of LINE_BREAKS) {
      const content = ['one', 'two', '', 'four'].join(lineBreak) + lineBreak;
      const name = JSON.stringify(lineBreak);
      assert.deepEqual(splitLines(content), ['one', 'two', '', 'four'], name);
      assert.equal(lineOfIndex(content, content.indexOf('one')), 1, name);
      assert.equal(lineOfIndex(content, content.indexOf('two')), 2, name);
      assert.equal(lineOfIndex(content, content.indexOf('four')), 4, name);
      assert.equal(lineOfIndex(content, content.length), 5, name);
    }
    const mixed = 'a\rb\r\nc\nd\u2028e\u2029f';
    assert.deepEqual(splitLines(mixed), ['a', 'b', 'c', 'd', 'e', 'f']);
    assert.equal(lineOfIndex(mixed, mixed.indexOf('f')), 6);
    // A carriage return and the line feed after it are one break, wherever the index points.
    assert.equal(lineOfIndex('a\r\nb', 1), 1);
    assert.equal(lineOfIndex('a\r\nb', 2), 1);
    assert.equal(lineOfIndex('a\r\nb', 3), 2);
    // A line feed and the carriage return after it are two breaks.
    assert.deepEqual(splitLines('a\n\rb'), ['a', '', 'b']);
    assert.equal(lineOfIndex('a\n\rb', 3), 3);
    // An index past the end counts to the end.
    assert.equal(lineOfIndex('a\nb', 99), 2);
    assert.equal(lineOfIndex('', 0), 1);
    // A break at the very end adds no line. Two do.
    assert.deepEqual(splitLines('a\r'), ['a']);
    assert.deepEqual(splitLines('a\r\r'), ['a', '']);
  });

  it('gives each character the line that splitting puts it on', () => {
    const prng = new Prng('tests.core.lines');
    for (let round = 0; round < 300; round++) {
      // Words that occur once each, with one to three breaks of any kind between them.
      let content = '';
      const words: string[] = [];
      const count = prng.between(1, 12);
      for (let index = 0; index < count; index++) {
        const word = `word${String(index)}x`;
        words.push(word);
        content += word;
        const breaks = prng.between(index === count - 1 ? 0 : 1, 3);
        for (let extra = 0; extra < breaks; extra++) content += prng.pick(LINE_BREAKS);
      }
      const lines = splitLines(content);
      for (const word of words) {
        const line = lineOfIndex(content, content.indexOf(word));
        assert.equal(lines[line - 1], word, JSON.stringify(content));
        // The last character of the word is on the same line.
        assert.equal(lineOfIndex(content, content.indexOf(word) + word.length - 1), line);
      }
    }
  });

  it('compares by code units', () => {
    assert.deepEqual(['b', 'a', 'B', '_', '10', '9'].sort(compareCodeUnits), ['10', '9', 'B', '_', 'a', 'b']);
  });

  it('measures entropy in bits per character', () => {
    assert.equal(shannonEntropy(''), 0);
    assert.equal(shannonEntropy('aaaa'), 0);
    assert.equal(shannonEntropy('abab'), 1);
    assert.equal(shannonEntropy('abcd'), 2);
  });

  it('splits identifiers into words', () => {
    assert.deepEqual(identifierWords('apiSecretKey'), ['api', 'secret', 'key']);
    assert.deepEqual(identifierWords('API_SECRET-KEY'), ['api', 'secret', 'key']);
    assert.deepEqual(identifierWords('db.password'), ['db', 'password']);
    assert.deepEqual(identifierWords('HTTPServerToken'), ['http', 'server', 'token']);
  });

  it('knows which files are prose and how each file writes comments', () => {
    assert.ok(isDocumentation('docs/guide.md'));
    assert.ok(!isDocumentation('src/a.ts'));
    assert.equal(extensionOf('a/b/.env'), '');
    assert.equal(extensionOf('a/b/c.TS'), '.ts');
    assert.equal(commentStyleOf('a.ts'), 'slash');
    assert.equal(commentStyleOf('run.sh'), 'hash');
    assert.equal(commentStyleOf('Dockerfile'), 'hash');
    assert.equal(commentStyleOf('.npmrc'), 'hash');
    assert.equal(commentStyleOf('data.json'), 'none');
  });

  it('removes comments and keeps what sits in quotes', () => {
    assert.equal(stripComment('run(); // later', 'slash'), 'run(); ');
    assert.equal(stripComment('// whole line', 'slash'), '');
    assert.equal(stripComment(' * inside a block comment', 'slash'), '');
    assert.equal(stripComment('const u = "http://localhost/x";', 'slash'), 'const u = "http://localhost/x";');
    assert.equal(stripComment('echo hi # note', 'hash'), 'echo hi ');
    assert.equal(stripComment('echo "a # b"', 'hash'), 'echo "a # b"');
    assert.equal(stripComment('color=#fff', 'hash'), 'color=#fff');
    assert.equal(stripComment('{"a": "# not a comment"}', 'none'), '{"a": "# not a comment"}');
  });

  it('keeps a comment marker that sits inside any kind of quotes', () => {
    assert.equal(stripComment("const u = 'a // b';", 'slash'), "const u = 'a // b';");
    assert.equal(stripComment('const u = `a // b`;', 'slash'), 'const u = `a // b`;');
    assert.equal(stripComment("echo 'a # b'", 'hash'), "echo 'a # b'");
    assert.equal(stripComment('echo `a # b`', 'hash'), 'echo `a # b`');
    // An escaped quote does not end the text it sits in.
    assert.equal(stripComment('const u = "a \\" // b"; // c', 'slash'), 'const u = "a \\" // b"; ');
    assert.equal(stripComment("run('x'); // later", 'slash'), "run('x'); ");
    assert.equal(stripComment('# whole line', 'hash'), '');
    assert.equal(stripComment('go(http://localhost/x)', 'slash'), 'go(http://localhost/x)');
  });

  it('reads the synthetic-fixture marker only in the first five lines', () => {
    assert.ok(isMarkedSynthetic(`// ${SYNTHETIC_FILE_MARKER}\ncode();\n`));
    assert.ok(isMarkedSynthetic(`a\nb\nc\nd\n# ${SYNTHETIC_FILE_MARKER}\n`));
    assert.ok(!isMarkedSynthetic(`a\nb\nc\nd\ne\n# ${SYNTHETIC_FILE_MARKER}\n`));
    assert.ok(!isMarkedSynthetic('code();\n'));
    assert.ok(!isMarkedSynthetic(''));
    assert.equal(SYNTHETIC_MARKER_LINES, 5);
    // The five lines are counted with every kind of line break. A file whose lines end in a
    // bare carriage return is not one long first line.
    for (const lineBreak of LINE_BREAKS) {
      const name = JSON.stringify(lineBreak);
      assert.ok(isMarkedSynthetic(['a', 'b', 'c', 'd', `# ${SYNTHETIC_FILE_MARKER}`, 'f'].join(lineBreak)), name);
      assert.ok(!isMarkedSynthetic(['a', 'b', 'c', 'd', 'e', `# ${SYNTHETIC_FILE_MARKER}`].join(lineBreak)), name);
      assert.ok(isMarkedSynthetic(`# ${SYNTHETIC_FILE_MARKER}${lineBreak}`), name);
    }
  });
});

describe('the clock value', () => {
  it('accepts a full date and time with a zone and records it in UTC', () => {
    assert.equal(normalizeNow('2026-12-19T10:00:00Z'), '2026-12-19T10:00:00.000Z');
    assert.equal(normalizeNow('2026-12-19T11:00:00+01:00'), '2026-12-19T10:00:00.000Z');
    assert.equal(normalizeNow('2026-12-19T10:00:00.123Z'), '2026-12-19T10:00:00.123Z');
    assert.equal(normalizeNow('2026-12-19T10:00Z'), '2026-12-19T10:00:00.000Z');
  });

  it('refuses a time without a zone, a date alone, and anything else', () => {
    assert.equal(normalizeNow('2026-12-19T10:00:00'), null);
    assert.equal(normalizeNow('2026-12-19'), null);
    assert.equal(normalizeNow('yesterday'), null);
    assert.equal(normalizeNow(''), null);
    assert.equal(normalizeNow('2026-13-45T10:00:00Z'), null);
    assert.equal(normalizeNow('2026-02-30T10:00:00Z'), null);
    assert.equal(normalizeNow('2026-02-29T10:00:00Z'), null);
    assert.equal(normalizeNow('2024-02-29T10:00:00Z'), '2024-02-29T10:00:00.000Z');
    assert.equal(normalizeNow('2026-01-01T24:00:00Z'), null);
    assert.equal(normalizeNow('2026-01-01T10:60:00Z'), null);
  });
});
