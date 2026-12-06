import { z } from 'zod';
import { authenticated } from '@/server/http/handler';
import { ok, parseQuery } from '@/server/http/respond';
import { NotFoundError, BadRequestError } from '@/server/http/errors';
import { isoDateSchema, uuidSchema } from '@/lib/validation/common';
import { historyFeed, insightsFeed, todayFeed } from '@/server/modules/tracker/service';
export const dynamic = 'force-dynamic';
export const GET = authenticated<{ view: string }>(async ({ db, userId, params, request }) => {
  const query = parseQuery(
    request,
    z.object({
      workspaceId: uuidSchema.optional(),
      projectId: uuidSchema.optional(),
      from: isoDateSchema.optional(),
      to: isoDateSchema.optional(),
      search: z.string().max(120).optional(),
      offset: z.coerce.number().int().min(0).max(100000).optional(),
    }),
  );
  if (params.view === 'today') return ok(await todayFeed(db, userId, query));
  if (params.view === 'history') return ok(await historyFeed(db, userId, query));
  if (params.view === 'insights') {
    if (!query.from || !query.to || query.from > query.to)
      throw new BadRequestError('Choose a valid date range.');
    return ok(await insightsFeed(db, userId, query));
  }
  throw new NotFoundError();
});
