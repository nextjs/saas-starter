import { and, eq, isNull } from 'drizzle-orm';
import { Effect } from 'effect';
import {
  ActivityType,
  invitations,
  people,
  peopleRoles,
  roles,
  teamMembers,
  teams,
  type User
} from '@/lib/db/schema';
import { LEADER_ROLE_ID } from '@/lib/auth/constants';
import { getUserWithTeam } from '@/lib/db/queries';
import { Db, type DbTransaction } from '@/lib/effect/services';
import { logActivity, translations } from './action-support';

async function hasLeaderRole(tx: DbTransaction, personId: number) {
  const [leader] = await tx.select({ id: peopleRoles.id })
    .from(peopleRoles)
    .innerJoin(roles, eq(roles.id, peopleRoles.rolesId))
    .where(and(
      eq(peopleRoles.peopleId, personId),
      eq(peopleRoles.rolesId, LEADER_ROLE_ID),
      isNull(peopleRoles.deletedAt),
      isNull(roles.deletedAt)
    ))
    .limit(1)
    .for('share');
  return !!leader;
}

/** Locks the caller's membership row and returns it only if the caller is a Leader. */
async function lockLeaderMembership(tx: DbTransaction, user: User, teamId: number) {
  const [membership] = await tx
    .select()
    .from(teamMembers)
    .where(and(eq(teamMembers.peopleRolesId, user.id), eq(teamMembers.teamId, teamId)))
    .limit(1)
    .for('update');
  return membership && await hasLeaderRole(tx, user.personId) ? membership : undefined;
}

async function removeMember(tx: DbTransaction, user: User, teamId: number, memberId: number) {
  const membership = await lockLeaderMembership(tx, user, teamId);
  if (!membership) return 'ownerRequired' as const;
  if (membership.id === memberId) return 'cannotRemoveSelf' as const;

  const [removed] = await tx
    .delete(teamMembers)
    .where(and(eq(teamMembers.id, memberId), eq(teamMembers.teamId, teamId)))
    .returning({ id: teamMembers.id });
  if (!removed) return 'memberNotFound' as const;

  await logActivity(teamId, user.id, ActivityType.REMOVE_TEAM_MEMBER, undefined, tx);
  return 'memberRemoved' as const;
}

export const removeTeamMemberEffect = (user: User, memberId: number) =>
  Effect.gen(function* () {
    const t = yield* translations;
    const database = yield* Db;
    const userWithTeam = yield* Effect.promise(() => getUserWithTeam(user.id));

    if (!userWithTeam?.teamId) {
      return { error: t('noTeam') };
    }

    const teamId = userWithTeam.teamId;
    // Membership and Leader rows are locked inside the transaction before mutating.
    const outcome = yield* database.transaction((tx) => removeMember(tx, user, teamId, memberId));

    return outcome === 'memberRemoved'
      ? { success: t(outcome) }
      : { error: t(outcome) };
  });

async function createInvitation(tx: DbTransaction, user: User, teamId: number, email: string) {
  if (!await lockLeaderMembership(tx, user, teamId)) return 'inviteOwnerRequired' as const;

  // Serialize invitation checks for the team, including requests by different owners.
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId)).limit(1).for('update');
  if (!team) throw new Error('Team not found');

  const existingMember = await tx
    .select()
    .from(people)
    .innerJoin(peopleRoles, eq(peopleRoles.peopleId, people.id))
    .leftJoin(teamMembers, eq(peopleRoles.id, teamMembers.peopleRolesId))
    .where(and(eq(people.email, email), eq(teamMembers.teamId, teamId)))
    .limit(1);
  if (existingMember.length > 0) return 'alreadyMember' as const;

  const existingInvitation = await tx
    .select()
    .from(invitations)
    .where(
      and(
        eq(invitations.email, email),
        eq(invitations.teamId, teamId),
        eq(invitations.status, 'pending')
      )
    )
    .limit(1);
  if (existingInvitation.length > 0) return 'invitationExists' as const;

  await tx.insert(invitations).values({
    teamId,
    email,
    invitedBy: user.id,
    status: 'pending'
  });

  await logActivity(teamId, user.id, ActivityType.INVITE_TEAM_MEMBER, undefined, tx);
  return 'invitationSent' as const;
}

export const inviteTeamMemberEffect = (user: User, email: string) =>
  Effect.gen(function* () {
    const t = yield* translations;
    const database = yield* Db;
    const userWithTeam = yield* Effect.promise(() => getUserWithTeam(user.id));

    if (!userWithTeam?.teamId) {
      return { error: t('noTeam') };
    }

    const teamId = userWithTeam.teamId;
    const outcome = yield* database.transaction((tx) => createInvitation(tx, user, teamId, email));

    // TODO: Send invitation email and include ?inviteId={id} to sign-up URL
    // await sendInvitationEmail(email, userWithTeam.team.name)

    return outcome === 'invitationSent'
      ? { success: t(outcome) }
      : { error: t(outcome) };
  });
