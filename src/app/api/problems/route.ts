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

/** One log line per problem that a visitor's browser ran into. */
export async function POST(req: Request): Promise<Response> {
  if (!(await limiter.tryConsume(clientIp(req))).allowed)
    return new Response(null, { status: 429 });
  if (Number(req.headers.get('content-length')) > MAX_BYTES) {
    return new Response(null, { status: 400 });
  }
  const text = await req.text();
  let body: unknown;
  try {
    body = text.length <= MAX_BYTES ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const report = Report.safeParse(body);
  if (!report.success) return new Response(null, { status: 400 });
  console.warn(JSON.stringify({ event: 'client_problem', ...report.data }));
  return new Response(null, { status: 204 });
}
