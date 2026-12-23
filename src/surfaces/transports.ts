// The three transports of section 10.3. All three call the same CLI dispatcher with
// the same argv and cwd, so the bytes can only differ if a transport changed the input.

import { COMMANDS, EXIT, runCli } from './cli.js';

export interface CommandInput {
  argv: readonly string[];
  cwd: string;
  contentRoot?: string;
}

export interface CommandReply {
  code: number;
  stdout: string;
  stderr: string;
}

export const MCP_TOOL_PREFIX = 'sneaky_pete_';

export const MCP_TOOLS: readonly string[] = COMMANDS.map(
  (command) => `${MCP_TOOL_PREFIX}${command.replaceAll(' ', '_')}`,
);

function execute(input: CommandInput): CommandReply {
  let stdout = '';
  let stderr = '';
  const code = runCli(input.argv, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    cwd: input.cwd,
    ...(input.contentRoot === undefined ? {} : { contentRoot: input.contentRoot }),
  });
  return { code, stdout, stderr };
}

function usage(message: string): CommandReply {
  return { code: EXIT.usage, stdout: '', stderr: `${message}\n` };
}

function inputFrom(value: unknown): CommandInput | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const argv = record['argv'];
  const cwd = record['cwd'];
  const contentRoot = record['contentRoot'];
  if (!Array.isArray(argv) || !argv.every((item) => typeof item === 'string') || typeof cwd !== 'string') return null;
  if (contentRoot !== undefined && typeof contentRoot !== 'string') return null;
  return {
    argv: argv as string[],
    cwd,
    ...(contentRoot === undefined ? {} : { contentRoot }),
  };
}

/** The local CLI transport: the same argv and cwd as `sneaky-pete <argv...>`. */
export function cliTransport(input: CommandInput): CommandReply {
  return execute(input);
}

/**
 * The stateless HTTP gateway, section 10.3: POST /v1/commands/<command>, JSON body.
 * The body holds the command's remaining argv and the cwd. Every call gets its own result.
 */
export function httpTransport(request: { method: string; path: string; body: unknown }): CommandReply {
  if (request.method !== 'POST') return usage('The command gateway accepts POST only.');
  const prefix = '/v1/commands/';
  if (!request.path.startsWith(prefix)) return usage('The command path must start with /v1/commands/.');
  let command: string;
  try {
    command = decodeURIComponent(request.path.slice(prefix.length));
  } catch {
    return usage('The command path is not valid URL encoding.');
  }
  const commandTokens = COMMANDS.find((candidate) => candidate === command);
  if (commandTokens === undefined) return usage(`Unknown command: ${command}`);
  const body = inputFrom(request.body);
  if (body === null) return usage('The HTTP body must hold argv (strings), cwd and optional contentRoot.');
  return execute({ ...body, argv: [...commandTokens.split(' '), ...body.argv] });
}

/** The stateless MCP adapter, section 10.3: one sneaky_pete_<command> tool per command. */
export function mcpTransport(tool: string, input: unknown): CommandReply {
  if (!tool.startsWith(MCP_TOOL_PREFIX)) return usage(`Unknown MCP tool: ${tool}`);
  const suffix = tool.slice(MCP_TOOL_PREFIX.length);
  const command = COMMANDS.find((candidate) => candidate.replaceAll(' ', '_') === suffix);
  if (command === undefined) return usage(`Unknown MCP tool: ${tool}`);
  const body = inputFrom(input);
  if (body === null) return usage('The MCP tool input must hold argv (strings), cwd and optional contentRoot.');
  return execute({ ...body, argv: [...command.split(' '), ...body.argv] });
}
