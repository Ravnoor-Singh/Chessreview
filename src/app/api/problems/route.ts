import { z } from 'zod';
import {
  BROWSER_PATTERN,
  BUILD_PATTERN,
  NAME_PATTERN,
  PLACE_PATTERN,
  PROBLEM_CODES,
} from '@/lib/problems';
import { clientIp, TokenBucketRateLimiter } from '@/server/rateLimit';

export const runtime = 'nodejs';

/** Strict, so that nothing a person typed can reach the log. */
const Report = z.strictObject({
  code: z.enum(PROBLEM_CODES),
  name: z.string().regex(NAME_PATTERN).optional(),
  at: z.string().regex(PLACE_PATTERN).optional(),
  browser: z.string().regex(BROWSER_PATTERN).optional(),
  build: z.string().regex(BUILD_PATTERN),
});
const MAX_BYTES = 1000;

// shortcut: counts per server instance, move to the KV store if the log gets flooded.
const limiter = new TokenBucketRateLimiter({ capacity: 10, refillPerSecond: 0.1 });

/** The declared length is optional and can be wrong, so what arrives is counted. */
async function readUpTo(req: Request, maxBytes: number): Promise<string> {
  if (!req.body) return '';
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  // Leaving the loop early cancels the rest of the upload.
  for await (const chunk of req.body as unknown as AsyncIterable<Uint8Array>) {
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw new Error('body too large');
    text += decoder.decode(chunk, { stream: true });
  }
  return text;
}

/** One log line per problem that a visitor's browser ran into. */
export async function POST(req: Request): Promise<Response> {
  if (!(await limiter.tryConsume(clientIp(req))).allowed)
    return new Response(null, { status: 429 });
  let body: unknown;
  try {
    body = JSON.parse(await readUpTo(req, MAX_BYTES));
  } catch {
    body = null;
  }
  const report = Report.safeParse(body);
  if (!report.success) return new Response(null, { status: 400 });
  console.warn(JSON.stringify({ event: 'client_problem', ...report.data }));
  return new Response(null, { status: 204 });
}
