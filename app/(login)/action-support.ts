import { Effect } from 'effect';
import { getTranslations } from 'next-intl/server';
import { db } from '@/lib/db/drizzle';
import { activityLogs, type ActivityType, type NewActivityLog } from '@/lib/db/schema';
import { DbLive } from '@/lib/effect/auth-layers';
import { runOrThrow } from '@/lib/effect/run';
import type { Db } from '@/lib/effect/services';

export async function logActivity(
  teamId: number | null | undefined,
  userId: number,
  type: ActivityType,
  ipAddress?: string,
  database: Pick<typeof db, 'insert'> = db
) {
  if (teamId === null || teamId === undefined) {
    return;
  }
  const newActivity: NewActivityLog = {
    teamId,
    peopleRolesId: userId,
    action: type,
    ipAddress: ipAddress || ''
  };
  await database.insert(activityLogs).values(newActivity);
}

/** Runs an action's Effect with the live database layer. */
export const run = <A, E>(effect: Effect.Effect<A, E, Db>) =>
  runOrThrow(effect.pipe(Effect.provide(DbLive)));

export const translations = Effect.promise(() => getTranslations('ActionMessages'));
