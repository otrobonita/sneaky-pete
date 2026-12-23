// SP-018, first half: the CLI, HTTP gateway and MCP adapter are three transports for the
// same commands and return byte-identical stdout, stderr and exit code.

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { generateTwin } from '../src/bench/twins.js';
import { COMMANDS } from '../src/surfaces/cli.js';
import { MCP_TOOLS, cliTransport, httpTransport, mcpTransport, type CommandReply } from '../src/surfaces/transports.js';
import { ROOT, cli as runCliHelper, removeFolder, temporaryFolder, writeTree } from './helpers.js';

function http(command: string, argv: readonly string[], cwd: string): CommandReply {
  return httpTransport({
    method: 'POST',
    path: `/v1/commands/${encodeURIComponent(command)}`,
    body: { argv, cwd },
  });
}

function mcp(command: string, argv: readonly string[], cwd: string): CommandReply {
  return mcpTransport(`sneaky_pete_${command.replaceAll(' ', '_')}`, { argv, cwd });
}

describe('SP-ACC-018: transport parity for every command', () => {
  it('lists one MCP tool per command with the documented name', () => {
    assert.equal(MCP_TOOLS.length, COMMANDS.length);
    for (const command of COMMANDS) {
      assert.ok(MCP_TOOLS.includes(`sneaky_pete_${command.replaceAll(' ', '_')}`), command);
    }
  });

  it('returns byte-identical output from CLI, HTTP and MCP for every command', () => {
    const folder = temporaryFolder();
    try {
      const twin = generateTwin('SP-16', 1);
      const twinDir = join(folder, 'twin');
      mkdirSync(twinDir);
      writeTree(twinDir, twin.vulnerable);

      const scanned = runCliHelper(['scan', twinDir, '--json', '--now', '2026-12-19T10:00:00Z'], ROOT);
      assert.equal(scanned.code, 1);
      const reportFile = join(folder, 'report.json');
      writeFileSync(reportFile, scanned.stdout, 'utf8');

      const cases: { command: string; argv: string[] }[] = [
        { command: 'catalog list', argv: ['--json'] },
        { command: 'catalog show', argv: ['SP-16', '--json'] },
        { command: 'scan', argv: [twinDir, '--json', '--now', '2026-12-19T10:00:00Z'] },
        { command: 'bench generate', argv: [] },
        { command: 'bench run', argv: ['--json'] },
        { command: 'compliance', argv: ['--json'] },
        { command: 'report verify', argv: [reportFile, '--json'] },
        {
          command: 'verify-hypothesis',
          argv: ['--entry', 'SP-16', '--lane', '0', '--subject', twin.manifest.subject, twinDir, '--json'],
        },
      ];
      assert.deepEqual(cases.map((entry) => entry.command).sort(), [...COMMANDS].sort());

      for (const testCase of cases) {
        const argsFor = (surface: string): string[] => {
          if (testCase.command !== 'bench generate') return testCase.argv;
          const out = join(folder, `generate-${surface}`);
          mkdirSync(out);
          return ['--entry', 'SP-16', '--seed', '1', '--out', out, '--json'];
        };
        const cliArgv = [...testCase.command.split(' '), ...argsFor('cli')];
        const cliReply = cliTransport({ argv: cliArgv, cwd: ROOT });
        const httpReply = http(testCase.command, argsFor('http'), ROOT);
        const mcpReply = mcp(testCase.command, argsFor('mcp'), ROOT);
        assert.deepEqual(httpReply, cliReply, `${testCase.command}: HTTP`);
        assert.deepEqual(mcpReply, cliReply, `${testCase.command}: MCP`);
        assert.equal(`${httpReply.stdout}\u0000${httpReply.stderr}\u0000${String(httpReply.code)}`, `${cliReply.stdout}\u0000${cliReply.stderr}\u0000${String(cliReply.code)}`, testCase.command);
        assert.equal(`${mcpReply.stdout}\u0000${mcpReply.stderr}\u0000${String(mcpReply.code)}`, `${cliReply.stdout}\u0000${cliReply.stderr}\u0000${String(cliReply.code)}`, testCase.command);
      }
    } finally {
      removeFolder(folder);
    }
  });

  it('refuses malformed transport input with a usage reply instead of running a command', () => {
    const badPath = httpTransport({ method: 'POST', path: '/v1/commands/nope', body: { argv: [], cwd: ROOT } });
    assert.equal(badPath.code, 2);
    const badMethod = httpTransport({ method: 'GET', path: '/v1/commands/scan', body: { argv: [], cwd: ROOT } });
    assert.equal(badMethod.code, 2);
    const badBody = mcpTransport('sneaky_pete_compliance', { argv: 'nope', cwd: ROOT });
    assert.equal(badBody.code, 2);
    const badTool = mcpTransport('sneaky_pete_nope', { argv: [], cwd: ROOT });
    assert.equal(badTool.code, 2);
  });
});
