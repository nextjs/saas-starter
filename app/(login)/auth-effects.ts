import { and, eq, gt, isNotNull, isNull, lt, lte } from 'drizzle-orm';
import { Effect } from 'effect';
import { createHash, randomBytes } from 'node:crypto';
import {
  ActivityType,
  invitations,
  people,
  peopleRoles,
  roles,
  signupVerifications,
  teamMembers,
  teams,
  type Invitation,
  type Team,
  type User
} from '@/lib/db/schema';
import {
  ACCOUNT_ROLE_ID,
  LEADER_ROLE_ID,
  MAX_INT4,
  SIGNUP_COOLDOWN_MS,
  SIGNUP_TOKEN_TTL_MS
} from '@/lib/auth/constants';
import { setSession } from '@/lib/auth/session';
import { comparePasswords, hashPassword, newPasswordError } from '@/lib/auth/password';
import { sendEmail } from '@/lib/email/send';
import { Db, type DbTransaction } from '@/lib/effect/services';
import { logActivity, translations } from './action-support';

class SignupUserAlreadyExists extends Error {}

function hashSignupToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

const findAccountWithTeam = (email: string) =>
  Effect.gen(function* () {
    const database = yield* Db;
    const rows = yield* database.use((d) =>
      d
        .select({
          user: {
            id: peopleRoles.id,
            personId: people.id,
            name: people.name,
            email: people.email,
            passwordHash: people.passwordHash
          },
          team: teams
        })
        .from(peopleRoles)
        .innerJoin(people, eq(peopleRoles.peopleId, people.id))
        .innerJoin(roles, eq(peopleRoles.rolesId, roles.id))
        .leftJoin(teamMembers, eq(peopleRoles.id, teamMembers.peopleRolesId))
        .leftJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(people.email, email),
          eq(peopleRoles.rolesId, ACCOUNT_ROLE_ID),
          isNull(people.deletedAt),
          isNull(peopleRoles.deletedAt),
          isNull(roles.deletedAt)
        ))
        .limit(1)
    );
    return rows[0] ?? null;
  });

export const signInEffect = ({ email, password }: { email: string; password: string }) =>
  Effect.gen(function* () {
    const t = yield* translations;
    const found = yield* findAccountWithTeam(email);
    if (!found) return { state: { error: t('invalidCredentials'), email } };

    const { user: foundUser, team: foundTeam } = found;
    const isPasswordValid = foundUser.passwordHash
      ? yield* Effect.promise(() => comparePasswords(password, foundUser.passwordHash!))
      : false;
    if (!isPasswordValid) return { state: { error: t('invalidCredentials'), email } };

    yield* Effect.promise(() =>
      Promise.all([
        setSession(foundUser),
        logActivity(foundTeam?.id, foundUser.id, ActivityType.SIGN_IN)
      ])
    );

    return { signedInTeam: foundTeam };
  });

function isValidInvitationId(inviteId: string) {
  return /^[1-9]\d*$/.test(inviteId) && Number.isSafeInteger(Number(inviteId)) && Number(inviteId) <= MAX_INT4;
}

function getSignupBaseUrl() {
  if (!process.env.BASE_URL) {
    throw new Error('BASE_URL is not configured');
  }
  const baseUrl = new URL(process.env.BASE_URL);
  const isLocalDevelopment =
    process.env.NODE_ENV !== 'production' &&
    baseUrl.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(baseUrl.hostname);
  if (baseUrl.username || baseUrl.password || (baseUrl.protocol !== 'https:' && !isLocalDevelopment)) {
    throw new Error('BASE_URL must use HTTPS, except for local development');
  }
  return baseUrl;
}

/** Stores the pending verification; false while the per-address cooldown blocks a replacement. */
const storeVerificationRequest = (values: typeof signupVerifications.$inferInsert, now: Date) =>
  Effect.gen(function* () {
    const database = yield* Db;
    yield* database.use((d) =>
      d.delete(signupVerifications).where(lt(signupVerifications.expiresAt, now))
    );
    const [request] = yield* database.use((d) =>
      d.insert(signupVerifications).values(values)
        .onConflictDoUpdate({
          target: signupVerifications.email,
          set: values,
          setWhere: lte(signupVerifications.createdAt, new Date(now.getTime() - SIGNUP_COOLDOWN_MS))
        }).returning({ email: signupVerifications.email })
    );
    return !!request;
  });

const discardVerificationRequest = (tokenHash: string) =>
  Effect.gen(function* () {
    const database = yield* Db;
    yield* database.use((d) =>
      d.delete(signupVerifications).where(eq(signupVerifications.tokenHash, tokenHash))
    );
  });

/** Sends the verification email; delivery failures are logged and reported as `false`. */
const sendVerificationEmail = (message: { to: string; subject: string; text: string }) =>
  Effect.tryPromise({
    try: () => sendEmail(message),
    catch: (cause) => cause
  }).pipe(
    Effect.as(true),
    Effect.catch((error) =>
      Effect.sync(() =>
        console.error(
          'Signup verification email delivery failed:',
          error instanceof Error ? error.name : 'UnknownError'
        )
      ).pipe(Effect.as(false))
    )
  );

export const signUpEffect = (data: {
  email: string;
  inviteId?: string;
  redirect?: string;
  priceId?: string;
}) =>
  Effect.gen(function* () {
    const { email, inviteId } = data;
    const t = yield* translations;
    const database = yield* Db;

    if (inviteId && !isValidInvitationId(inviteId)) {
      return { error: t('invalidInvitation'), email };
    }

    const existingUser = yield* database.use((d) =>
      d
        .select()
        .from(people)
        .where(and(eq(people.email, email), isNotNull(people.passwordHash)))
        .limit(1)
    );
    if (existingUser.length > 0) return { success: t('signupEmailSent'), email };

    const baseUrl = getSignupBaseUrl();
    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const values = {
      email,
      tokenHash: hashSignupToken(token),
      invitationId: inviteId ? Number(inviteId) : null,
      priceId: data.redirect === 'checkout' && data.priceId ? data.priceId : null,
      createdAt: now,
      expiresAt: new Date(now.getTime() + SIGNUP_TOKEN_TTL_MS)
    };
    if (!(yield* storeVerificationRequest(values, now))) {
      return { success: t('signupEmailSent'), email };
    }

    const url = new URL('/complete-sign-up', baseUrl);
    url.hash = token;
    const delivered = yield* sendVerificationEmail({
      to: email,
      subject: t('signupEmailSubject'),
      text: t('signupEmailBody', { url: url.toString() })
    });
    if (!delivered) {
      yield* discardVerificationRequest(values.tokenHash);
      return { error: t('signupEmailFailed'), email };
    }
    return { success: t('signupEmailSent'), email };
  });

async function assertAccountRoleExists(tx: DbTransaction) {
  const [accountRole] = await tx.select().from(roles)
    .where(and(eq(roles.id, ACCOUNT_ROLE_ID), isNull(roles.deletedAt)))
    .limit(1);
  if (!accountRole) throw new Error('Account role not found or deleted');
}

async function acceptInvitation(tx: DbTransaction, invitationId: number, email: string) {
  const [invitation] = await tx
    .update(invitations)
    .set({ status: 'accepted' })
    .where(
      and(
        eq(invitations.id, invitationId),
        eq(invitations.email, email),
        eq(invitations.status, 'pending')
      )
    )
    .returning();
  return invitation;
}

async function createAccountUser(tx: DbTransaction, email: string, passwordHash: string): Promise<User> {
  const [person] = await tx
    .insert(people)
    .values({ email, passwordHash, emailVerifiedAt: new Date() })
    .onConflictDoNothing()
    .returning();
  if (!person) throw new SignupUserAlreadyExists();

  const [personRole] = await tx.insert(peopleRoles).values({
    peopleId: person.id,
    rolesId: ACCOUNT_ROLE_ID
  }).returning();
  if (!personRole) throw new Error('Failed to assign account role');
  return {
    id: personRole.id,
    personId: person.id,
    name: person.name,
    email: person.email,
    passwordHash
  };
}

async function joinInvitedTeam(tx: DbTransaction, invitation: Invitation, user: User): Promise<Team> {
  const [team] = await tx
    .select()
    .from(teams)
    .where(eq(teams.id, invitation.teamId))
    .limit(1);
  if (!team) throw new Error('Invited team not found');
  await logActivity(team.id, user.id, ActivityType.ACCEPT_INVITATION, undefined, tx);
  return team;
}

async function createLeaderTeam(tx: DbTransaction, user: User): Promise<Team> {
  const [leaderRole] = await tx.select({ id: roles.id }).from(roles)
    .where(and(eq(roles.id, LEADER_ROLE_ID), isNull(roles.deletedAt)))
    .limit(1);
  if (!leaderRole) throw new Error('Leader role not found or deleted');
  await tx.insert(peopleRoles).values({
    peopleId: user.personId,
    rolesId: LEADER_ROLE_ID
  });
  const [team] = await tx
    .insert(teams)
    .values({ name: `${user.email}'s Team` })
    .returning();
  if (!team) throw new Error('Failed to create team');
  await logActivity(team.id, user.id, ActivityType.CREATE_TEAM, undefined, tx);
  return team;
}

/** Creates the account, role, team membership and activity rows atomically. */
async function createAccountFromVerification(
  tx: DbTransaction,
  tokenHash: string,
  passwordHash: string
) {
  const [verification] = await tx.delete(signupVerifications)
    .where(and(
      eq(signupVerifications.tokenHash, tokenHash),
      gt(signupVerifications.expiresAt, new Date())
    )).returning();
  if (!verification) return { invalidToken: true as const };
  const { email, invitationId, priceId } = verification;
  await assertAccountRoleExists(tx);

  const invitation = invitationId === null
    ? undefined
    : await acceptInvitation(tx, invitationId, email);
  if (invitationId !== null && !invitation) return { invalidInvitation: true as const };

  const createdUser = await createAccountUser(tx, email, passwordHash);
  const createdTeam = invitation
    ? await joinInvitedTeam(tx, invitation, createdUser)
    : await createLeaderTeam(tx, createdUser);

  await tx.insert(teamMembers).values({
    peopleRolesId: createdUser.id,
    teamId: createdTeam.id
  });
  await logActivity(createdTeam.id, createdUser.id, ActivityType.SIGN_UP, undefined, tx);
  return { createdUser, createdTeam, priceId };
}

export const completeSignUpEffect = ({
  token,
  password,
  confirmPassword
}: {
  token: string;
  password: string;
  confirmPassword: string;
}) =>
  Effect.gen(function* () {
    const t = yield* translations;
    const database = yield* Db;
    const tokenHash = hashSignupToken(token);

    const [pending] = yield* database.use((d) =>
      d.select({ email: signupVerifications.email })
        .from(signupVerifications)
        .where(and(
          eq(signupVerifications.tokenHash, tokenHash),
          gt(signupVerifications.expiresAt, new Date())
        )).limit(1)
    );
    if (!pending) return { state: { error: t('invalidSignupToken') } };

    const passwordError = newPasswordError(password, confirmPassword, pending.email);
    if (passwordError) return { state: { error: t(passwordError) } };

    const passwordHash = yield* Effect.promise(() => hashPassword(password));
    const created = yield* database
      .transaction((tx) => createAccountFromVerification(tx, tokenHash, passwordHash))
      .pipe(
        Effect.catchTag('DbError', (error) =>
          error.cause instanceof SignupUserAlreadyExists
            ? Effect.succeed({ alreadyExists: true as const })
            : Effect.fail(error)
        )
      );

    if ('alreadyExists' in created) return { state: { error: t('createUserFailed') } };
    if ('invalidToken' in created) return { state: { error: t('invalidSignupToken') } };
    if ('invalidInvitation' in created) return { state: { error: t('invalidInvitation') } };
    return { created };
  });
