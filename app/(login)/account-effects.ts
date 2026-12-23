import { and, eq, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { ActivityType, people, teamMembers, type User } from '@/lib/db/schema';
import { comparePasswords, hashPassword, newPasswordError } from '@/lib/auth/password';
import { getUserWithTeam } from '@/lib/db/queries';
import { Db, type DbTransaction } from '@/lib/effect/services';
import { logActivity, translations } from './action-support';

export const updatePasswordEffect = (
  user: User,
  data: { currentPassword: string; newPassword: string; confirmPassword: string }
) =>
  Effect.gen(function* () {
    const { currentPassword, newPassword, confirmPassword } = data;
    const t = yield* translations;
    const database = yield* Db;

    const isPasswordValid = yield* Effect.promise(() =>
      comparePasswords(currentPassword, user.passwordHash)
    );
    if (!isPasswordValid) {
      return { error: t('incorrectCurrentPassword') };
    }

    if (currentPassword === newPassword) {
      return { error: t('passwordUnchanged') };
    }

    const passwordError = newPasswordError(newPassword, confirmPassword, user.email);
    if (passwordError) return { error: t(passwordError) };

    const newPasswordHash = yield* Effect.promise(() => hashPassword(newPassword));
    const userWithTeam = yield* Effect.promise(() => getUserWithTeam(user.id));

    yield* Effect.all([
      database.use((d) =>
        d
          .update(people)
          .set({ passwordHash: newPasswordHash })
          .where(eq(people.id, user.personId))
      ),
      Effect.promise(() =>
        logActivity(userWithTeam?.teamId, user.id, ActivityType.UPDATE_PASSWORD)
      )
    ]);

    return { success: t('passwordUpdated') };
  });

async function softDeleteAccount(tx: DbTransaction, user: User, teamId: number | null | undefined) {
  await logActivity(teamId, user.id, ActivityType.DELETE_ACCOUNT, undefined, tx);

  await tx
    .update(people)
    .set({
      deletedAt: sql`CURRENT_TIMESTAMP`,
      email: sql`CONCAT(email, '-', id, '-deleted')` // Ensure email uniqueness
    })
    .where(eq(people.id, user.personId));

  if (teamId) {
    await tx
      .delete(teamMembers)
      .where(and(eq(teamMembers.peopleRolesId, user.id), eq(teamMembers.teamId, teamId)));
  }
}

export const deleteAccountEffect = (user: User, password: string) =>
  Effect.gen(function* () {
    const t = yield* translations;
    const database = yield* Db;

    const isPasswordValid = yield* Effect.promise(() =>
      comparePasswords(password, user.passwordHash)
    );
    if (!isPasswordValid) {
      return { error: t('deleteIncorrectPassword') };
    }

    const userWithTeam = yield* Effect.promise(() => getUserWithTeam(user.id));
    yield* database.transaction((tx) => softDeleteAccount(tx, user, userWithTeam?.teamId));

    return { deleted: true as const };
  });

export const updateAccountEffect = (user: User, data: { name: string; email: string }) =>
  Effect.gen(function* () {
    const { name, email } = data;
    const t = yield* translations;
    const database = yield* Db;
    const userWithTeam = yield* Effect.promise(() => getUserWithTeam(user.id));

    yield* database.transaction(async (tx) => {
      await tx.update(people).set({
        name,
        email,
        emailVerifiedAt: sql`case when ${people.email} = ${email} then ${people.emailVerifiedAt} else null end`
      }).where(eq(people.id, user.personId));
      await logActivity(userWithTeam?.teamId, user.id, ActivityType.UPDATE_ACCOUNT, undefined, tx);
    });

    return { name, success: t('accountUpdated') };
  });
