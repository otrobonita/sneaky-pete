// Stable node identifiers of section 4.2 of the specification.

/** `entry:<METHOD> <route pattern>`, as in `entry:DELETE /api/orders/[id]`. */
export function entryId(method: string, route: string): string {
  return `entry:${method} ${route}`;
}

/** `guard:<file>#<symbol>`, as in `guard:src/lib/auth.ts#requireUser`. */
export function guardId(file: string, symbol: string): string {
  return `guard:${file}#${symbol}`;
}

/** `handler:<file>#<symbol>`, as in `handler:src/app/api/orders/[id]/route.ts#DELETE`. */
export function handlerId(file: string, symbol: string): string {
  return `handler:${file}#${symbol}`;
}

/** `sink:<file>:<line>`, as in `sink:src/app/api/orders/[id]/route.ts:42`. */
export function sinkId(file: string, line: number): string {
  return `sink:${file}:${String(line)}`;
}

/** `asset:<type>:<name>`, as in `asset:table:public.orders`. */
export function assetId(type: string, name: string): string {
  return `asset:${type}:${name}`;
}
