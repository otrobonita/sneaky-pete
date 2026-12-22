// A small JSON Schema checker for the jurisdiction pack (specification, section 2.5).
// It supports the keywords that the pack schema uses and no more. No dependency.

export interface SchemaNode {
  type?: 'object' | 'array' | 'string' | 'integer' | 'number' | 'boolean' | 'null';
  const?: unknown;
  enum?: unknown[];
  required?: string[];
  properties?: Record<string, SchemaNode>;
  additionalProperties?: boolean;
  items?: SchemaNode;
  minLength?: number;
  minItems?: number;
  minimum?: number;
  pattern?: string;
  uniqueItems?: boolean;
}

function typeMatches(type: string, value: unknown): boolean {
  switch (type) {
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return false;
  }
}

function equalJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Checks a value against a schema node and returns the problems; an empty list is valid. */
export function validateSchema(schema: SchemaNode, value: unknown, path = '$'): string[] {
  const problems: string[] = [];
  if (schema.type !== undefined && !typeMatches(schema.type, value)) {
    problems.push(`${path}: expected ${schema.type}.`);
    return problems;
  }
  if (schema.const !== undefined && !equalJson(value, schema.const)) {
    problems.push(`${path}: must equal ${JSON.stringify(schema.const)}.`);
  }
  if (schema.enum !== undefined && !schema.enum.some((option) => equalJson(option, value))) {
    problems.push(`${path}: must be one of ${schema.enum.map((option) => JSON.stringify(option)).join(', ')}.`);
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      problems.push(`${path}: must be at least ${String(schema.minLength)} characters.`);
    }
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
      problems.push(`${path}: must match ${schema.pattern}.`);
    }
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      problems.push(`${path}: must be at least ${String(schema.minimum)}.`);
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      problems.push(`${path}: must hold at least ${String(schema.minItems)} items.`);
    }
    if (schema.uniqueItems === true) {
      const seen = new Set(value.map((item) => JSON.stringify(item)));
      if (seen.size !== value.length) problems.push(`${path}: items must be unique.`);
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => {
        problems.push(...validateSchema(schema.items as SchemaNode, item, `${path}[${String(index)}]`));
      });
    }
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(record, key)) problems.push(`${path}: missing ${key}.`);
    }
    for (const [key, child] of Object.entries(record)) {
      const node = schema.properties !== undefined && Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined;
      if (node === undefined) {
        if (schema.additionalProperties === false) problems.push(`${path}: unknown field ${key}.`);
        continue;
      }
      problems.push(...validateSchema(node, child, `${path}.${key}`));
    }
  }
  return problems;
}
