import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { comparePasswords } from '../lib/auth/password';
import { hash as bcryptHash } from 'bcryptjs';
import postgres from 'postgres';
import { activityLogs, invitations, people, peopleRoles, signupVerifications, teamMembers, teams } from '../lib/db/schema';
import { migrateSchema } from './migrate-schema.mjs';

const mocks = vi.hoisted(() => ({ db: undefined, getUser: vi.fn(), setSession: vi.fn(), sendEmail: vi.fn() }));
vi.mock('@/lib/db/drizzle', () => ({ db: mocks.db }));
vi.mock('@/lib/db/queries', async (importOriginal) => ({
  ...await importOriginal(),
  getUser: mocks.getUser,
  getUserEffect: (await import('effect')).Effect.promise(() => mocks.getUser())
}));
vi.mock('@/lib/auth/session', async (importOriginal) => ({
  ...await importOriginal(),
  setSession: mocks.setSession
}));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key, values) => key === 'signupEmailBody' ? values.url : key
}));
vi.mock('@/lib/email/send', () => ({ sendEmail: mocks.sendEmail }));
vi.mock('next/navigation', () => ({
  redirect: (path) => { throw new Error(`redirect:${path}`); }
}));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('@/lib/payments/stripe', () => ({ createCheckoutSession: vi.fn() }));

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)('account and team actions with PostgreSQL', () => {
  const schemaName = `vitest_${randomUUID().replaceAll('-', '')}`;
  let client;
  let admin;
  let schemaCreated = false;
  let actions;
  let owner;
  let team;

  async function createAccount(email) {
    const [person] = await mocks.db.insert(people).values({
      email, passwordHash: 'unused'
    }).returning();
    const [role] = await mocks.db.insert(peopleRoles).values({
      peopleId: person.id, rolesId: 1
    }).returning();
    return { id: role.id, personId: person.id, name: person.name, email, passwordHash: person.passwordHash };
  }

  beforeAll(async () => {
    vi.stubEnv('BASE_URL', 'http://localhost:3000');
    admin = postgres(databaseUrl, { max: 1 });
    await admin`CREATE SCHEMA ${admin(schemaName)}`;
    schemaCreated = true;
    client = postgres(databaseUrl, { max: 3, connection: { search_path: schemaName } });
    await migrateSchema(client, schemaName);
    mocks.db = drizzle(client);
    actions = await import('../app/(login)/actions');

    await mocks.db.insert(people).values({ email: 'not-an-account@example.test' });
    owner = await createAccount('owner@example.test');
    await mocks.db.insert(peopleRoles).values({ peopleId: owner.personId, rolesId: 4 });
    expect(owner.id).not.toBe(owner.personId);
    [team] = await mocks.db.insert(teams).values({ name: 'Test team' }).returning();
    await mocks.db.insert(teamMembers).values({
      peopleRolesId: owner.id, teamId: team.id
    });
  });

  beforeEach(() => {
    mocks.getUser.mockResolvedValue(owner);
    mocks.setSession.mockClear();
    mocks.sendEmail.mockReset();
    mocks.sendEmail.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    if (admin) {
      try {
        if (client) await client.end();
        if (schemaCreated) await admin`DROP SCHEMA ${admin(schemaName)} CASCADE`;
      } finally {
        await admin.end();
      }
    }
    vi.unstubAllEnvs();
  });

  async function requestSignup(email, inviteId) {
    expect(await actions.signUp({}, form({ email, ...(inviteId ? { inviteId: String(inviteId) } : {}) })))
      .toMatchObject({ success: 'signupEmailSent' });
    const url = new URL(mocks.sendEmail.mock.lastCall[0].text);
    return url.hash.slice(1);
  }

  it('creates an invitation and rejects a duplicate pending invitation', async () => {
    const data = form({ email: 'invitee@example.test' });
    expect(await actions.inviteTeamMember({}, data)).toEqual({ success: 'invitationSent' });
    expect(await actions.inviteTeamMember({}, data)).toEqual({ error: 'invitationExists' });
    const stored = await mocks.db.select().from(invitations)
      .where(eq(invitations.email, 'invitee@example.test'));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      teamId: team.id, invitedBy: owner.id, status: 'pending'
    });
    expect(await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'INVITE_TEAM_MEMBER')))
      .toEqual([expect.objectContaining({ teamId: team.id, peopleRolesId: owner.id })]);
  });

  it('rejects invitations by a member without the Leader role', async () => {
    const actor = await createAccount('member-actor@example.test');
    await mocks.db.insert(teamMembers).values({
      peopleRolesId: actor.id, teamId: team.id
    });
    mocks.getUser.mockResolvedValue(actor);
    const before = await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'INVITE_TEAM_MEMBER'));
    expect(await actions.inviteTeamMember({}, form({
      email: 'forbidden@example.test'
    }))).toEqual({ error: 'inviteOwnerRequired' });
    expect(await mocks.db.select().from(invitations)
      .where(eq(invitations.email, 'forbidden@example.test'))).toHaveLength(0);
    expect(await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'INVITE_TEAM_MEMBER'))).toHaveLength(before.length);
  });

  it('rejects team management after the Leader assignment is deleted', async () => {
    const actor = await createAccount('revoked-leader@example.test');
    await mocks.db.insert(peopleRoles).values({
      peopleId: actor.personId, rolesId: 4, deletedAt: new Date()
    });
    await mocks.db.insert(teamMembers).values({ peopleRolesId: actor.id, teamId: team.id });
    mocks.getUser.mockResolvedValue(actor);
    expect(await actions.inviteTeamMember({}, form({ email: 'not-invited@example.test' })))
      .toEqual({ error: 'inviteOwnerRequired' });
    const [target] = await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.peopleRolesId, owner.id));
    expect(await actions.removeTeamMember({}, form({ memberId: String(target.id) })))
      .toEqual({ error: 'ownerRequired' });
  });

  it('rolls back the invitation if activity logging fails', async () => {
    const email = 'invitation-rollback@example.test';
    await client.unsafe(`
      CREATE FUNCTION fail_invite_activity() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'INVITE_TEAM_MEMBER' THEN RAISE EXCEPTION 'test invitation failure'; END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_invite_activity BEFORE INSERT ON activity_logs
      FOR EACH ROW EXECUTE FUNCTION fail_invite_activity();
    `);
    try {
      await expect(actions.inviteTeamMember({}, form({ email })))
        .rejects.toThrow('test invitation failure');
      expect(await mocks.db.select().from(invitations)
        .where(eq(invitations.email, email))).toHaveLength(0);
    } finally {
      await client.unsafe('DROP TRIGGER fail_invite_activity ON activity_logs');
      await client.unsafe('DROP FUNCTION fail_invite_activity()');
    }
  });

  it('serializes concurrent invitations by different owners of the same team', async () => {
    const secondOwner = await createAccount('second-owner@example.test');
    await mocks.db.insert(peopleRoles).values({ peopleId: secondOwner.personId, rolesId: 4 });
    await mocks.db.insert(teamMembers).values({
      peopleRolesId: secondOwner.id, teamId: team.id
    });
    mocks.getUser.mockResolvedValueOnce(owner).mockResolvedValueOnce(secondOwner);
    const email = 'concurrent-invite@example.test';
    const results = await Promise.all([
      actions.inviteTeamMember({}, form({ email })),
      actions.inviteTeamMember({}, form({ email }))
    ]);
    expect(results).toContainEqual({ success: 'invitationSent' });
    expect(results).toContainEqual({ error: 'invitationExists' });
    expect(await mocks.db.select().from(invitations)
      .where(eq(invitations.email, email))).toHaveLength(1);
  });

  it('rejects inviting an existing member without inserting an invitation', async () => {
    const member = await createAccount('member@example.test');
    await mocks.db.insert(teamMembers).values({
      peopleRolesId: member.id, teamId: team.id
    });
    expect(await actions.inviteTeamMember({}, form({
      email: member.email
    }))).toEqual({ error: 'alreadyMember' });
    expect(await mocks.db.select().from(invitations)
      .where(eq(invitations.email, member.email))).toHaveLength(0);
  });

  it('removes a team member and records the activity', async () => {
    const user = await createAccount('remove@example.test');
    const [member] = await mocks.db.insert(teamMembers).values({
      peopleRolesId: user.id, teamId: team.id
    }).returning();
    expect(await actions.removeTeamMember({}, form({ memberId: String(member.id) })))
      .toEqual({ success: 'memberRemoved' });
    expect(await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.id, member.id))).toHaveLength(0);
    expect(await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'REMOVE_TEAM_MEMBER')))
      .toEqual([expect.objectContaining({ teamId: team.id, peopleRolesId: owner.id })]);
  });

  it('does not remove a member from another team or log a removal', async () => {
    const [otherTeam] = await mocks.db.insert(teams).values({ name: 'Other team' }).returning();
    const user = await createAccount('other-team@example.test');
    const [member] = await mocks.db.insert(teamMembers).values({
      peopleRolesId: user.id, teamId: otherTeam.id
    }).returning();
    const before = await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'REMOVE_TEAM_MEMBER'));
    expect(await actions.removeTeamMember({}, form({ memberId: String(member.id) })))
      .toEqual({ error: 'memberNotFound' });
    expect(await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.id, member.id))).toHaveLength(1);
    expect(await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'REMOVE_TEAM_MEMBER'))).toHaveLength(before.length);
  });

  it('rejects removal by a non-owner', async () => {
    const actor = await createAccount('actor@example.test');
    await mocks.db.insert(teamMembers).values({ peopleRolesId: actor.id, teamId: team.id });
    const targetUser = await createAccount('target@example.test');
    const [target] = await mocks.db.insert(teamMembers).values({
      peopleRolesId: targetUser.id, teamId: team.id
    }).returning();
    mocks.getUser.mockResolvedValue(actor);
    expect(await actions.removeTeamMember({}, form({ memberId: String(target.id) })))
      .toEqual({ error: 'ownerRequired' });
    expect(await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.id, target.id))).toHaveLength(1);
  });

  it('does not allow an owner to remove their own membership', async () => {
    const [membership] = await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.peopleRolesId, owner.id));
    expect(await actions.removeTeamMember({}, form({ memberId: String(membership.id) })))
      .toEqual({ error: 'cannotRemoveSelf' });
    expect(await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.id, membership.id))).toHaveLength(1);
  });

  it('rolls back member removal if activity logging fails', async () => {
    const user = await createAccount('remove-rollback@example.test');
    const [member] = await mocks.db.insert(teamMembers).values({
      peopleRolesId: user.id, teamId: team.id
    }).returning();
    await client.unsafe(`
      CREATE FUNCTION fail_removal_activity() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'REMOVE_TEAM_MEMBER' THEN RAISE EXCEPTION 'test removal failure'; END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_removal_activity BEFORE INSERT ON activity_logs
      FOR EACH ROW EXECUTE FUNCTION fail_removal_activity();
    `);
    try {
      await expect(actions.removeTeamMember({}, form({ memberId: String(member.id) })))
        .rejects.toThrow('test removal failure');
      expect(await mocks.db.select().from(teamMembers)
        .where(eq(teamMembers.id, member.id))).toHaveLength(1);
    } finally {
      await client.unsafe('DROP TRIGGER fail_removal_activity ON activity_logs');
      await client.unsafe('DROP FUNCTION fail_removal_activity()');
    }
  });

  it('rejects an invalid invitation without creating a user or session', async () => {
    const email = 'invalid-invite@example.test';
    const token = await requestSignup(email, 999999);
    expect(await actions.completeSignUp({}, form({
      token, password: 'valid-password-123', confirmPassword: 'valid-password-123'
    }))).toMatchObject({ error: 'invalidInvitation' });
    expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it('stores only a token hash, rate-limits resends and rejects expired tokens', async () => {
    const email = 'expiry@example.test';
    const token = await requestSignup(email);
    const [stored] = await mocks.db.select().from(signupVerifications)
      .where(eq(signupVerifications.email, email));
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    await actions.signUp({}, form({ email }));
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    await mocks.db.update(signupVerifications)
      .set({ expiresAt: new Date('2000-01-01') })
      .where(eq(signupVerifications.email, email));
    expect(await actions.completeSignUp({}, form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' })))
      .toMatchObject({ error: 'invalidSignupToken' });
    expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it('serializes concurrent signup requests and invalidates the old link on resend', async () => {
    const email = 'resend@example.test';
    const results = await Promise.all([
      actions.signUp({}, form({ email })),
      actions.signUp({}, form({ email }))
    ]);
    expect(results).toEqual([
      expect.objectContaining({ success: 'signupEmailSent' }),
      expect.objectContaining({ success: 'signupEmailSent' })
    ]);
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    const oldToken = new URL(mocks.sendEmail.mock.lastCall[0].text).hash.slice(1);
    await mocks.db.update(signupVerifications)
      .set({ createdAt: new Date('2000-01-01') })
      .where(eq(signupVerifications.email, email));
    const token = await requestSignup(email);
    expect(token).not.toBe(oldToken);
    expect(await actions.completeSignUp({}, form({ token: oldToken, password: 'valid-password-123', confirmPassword: 'valid-password-123' })))
      .toMatchObject({ error: 'invalidSignupToken' });
    await expect(actions.completeSignUp({}, form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' })))
      .rejects.toThrow('redirect:/dashboard');
  });

  it('does not send a signup link for an existing account', async () => {
    expect(await actions.signUp({}, form({ email: owner.email })))
      .toMatchObject({ success: 'signupEmailSent' });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('rejects invalid passwords without consuming the signup link or creating a session', async () => {
    const email = 'policy@example.test';
    const token = await requestSignup(email);
    for (const [password, confirmPassword, error] of [
      ['short', 'short', 'passwordLength'],
      ['long-enough-password', 'different-password', 'passwordMismatch'],
      ['123456789012345', '123456789012345', 'passwordTooCommon']
    ]) {
      expect(await actions.completeSignUp({}, form({ token, password, confirmPassword })))
        .toMatchObject({ error });
      expect(await mocks.db.select().from(signupVerifications)
        .where(eq(signupVerifications.email, email))).toHaveLength(1);
      expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
      expect(mocks.setSession).not.toHaveBeenCalled();
    }
    await expect(actions.completeSignUp({}, form({
      token, password: 'a unique long passphrase', confirmPassword: 'a unique long passphrase'
    }))).rejects.toThrow('redirect:/dashboard');
  });

  it('uses the password chosen after verification, not one submitted with the email', async () => {
    const email = 'password-after-verification@example.test';
    await actions.signUp({}, form({ email, password: 'attacker-password' }));
    const token = new URL(mocks.sendEmail.mock.lastCall[0].text).hash.slice(1);
    await expect(actions.completeSignUp({}, form({
      token, password: 'owner-chosen-password-123', confirmPassword: 'owner-chosen-password-123'
    })))
      .rejects.toThrow('redirect:/dashboard');
    const [person] = await mocks.db.select().from(people).where(eq(people.email, email));
    expect(await comparePasswords('owner-chosen-password-123', person.passwordHash)).toBe(true);
    expect(await comparePasswords('attacker-password', person.passwordHash)).toBe(false);
  });

  it('signs in and changes long Unicode passwords without truncating them', async () => {
    const email = 'long-password@example.test';
    const token = await requestSignup(email);
    const password = '😀'.repeat(32) + ' a unique long passphrase';
    const changed = '😀'.repeat(32) + ' a different long passphrase';
    await expect(actions.completeSignUp({}, form({ token, password, confirmPassword: password })))
      .rejects.toThrow('redirect:/dashboard');
    const [person] = await mocks.db.select().from(people).where(eq(people.email, email));
    const [role] = await mocks.db.select().from(peopleRoles)
      .where(and(eq(peopleRoles.peopleId, person.id), eq(peopleRoles.rolesId, 1)));
    mocks.setSession.mockClear();
    expect(await actions.signIn({}, form({ email, password: changed })))
      .toMatchObject({ error: 'invalidCredentials' });
    expect(mocks.setSession).not.toHaveBeenCalled();
    await expect(actions.signIn({}, form({ email, password }))).rejects.toThrow('redirect:/dashboard');
    mocks.getUser.mockResolvedValue({
      id: role.id, personId: person.id, name: person.name, email, passwordHash: person.passwordHash
    });
    expect(await actions.updatePassword({}, form({
      currentPassword: password, newPassword: changed, confirmPassword: changed
    }))).toEqual({ success: 'passwordUpdated' });
    const [updated] = await mocks.db.select().from(people).where(eq(people.id, person.id));
    expect(await comparePasswords(password, updated.passwordHash)).toBe(false);
    expect(await comparePasswords(changed, updated.passwordHash)).toBe(true);
  });

  it('continues to sign in with existing bcrypt hashes without rewriting them', async () => {
    const user = await createAccount('legacy-bcrypt@example.test');
    const stored = await bcryptHash('old-password', 10);
    await mocks.db.update(people).set({ passwordHash: stored }).where(eq(people.id, user.personId));
    await expect(actions.signIn({}, form({ email: user.email, password: 'old-password' })))
      .rejects.toThrow('redirect:/dashboard');
    const [person] = await mocks.db.select().from(people).where(eq(people.id, user.personId));
    expect(person.passwordHash).toBe(stored);
  });

  it('clears email verification only when the account address changes', async () => {
    const user = await createAccount('verified-before-change@example.test');
    await mocks.db.update(people).set({ emailVerifiedAt: new Date() })
      .where(eq(people.id, user.personId));
    mocks.getUser.mockResolvedValue(user);
    await actions.updateAccount({}, form({ name: 'Test', email: user.email }));
    let [person] = await mocks.db.select().from(people).where(eq(people.id, user.personId));
    expect(person.emailVerifiedAt).toBeInstanceOf(Date);
    await actions.updateAccount({}, form({ name: 'Test', email: 'changed@example.test' }));
    [person] = await mocks.db.select().from(people).where(eq(people.id, user.personId));
    expect(person.emailVerifiedAt).toBeNull();
  });

  it('does not accept an invitation revoked after the link was sent', async () => {
    const email = 'revoked-invite@example.test';
    const [invitation] = await mocks.db.insert(invitations).values({
      email, teamId: team.id, invitedBy: owner.id
    }).returning();
    const token = await requestSignup(email, invitation.id);
    await mocks.db.update(invitations).set({ status: 'revoked' })
      .where(eq(invitations.id, invitation.id));
    expect(await actions.completeSignUp({}, form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' })))
      .toMatchObject({ error: 'invalidInvitation' });
    expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it('reports a delivery failure and permits a retry', async () => {
    const email = 'send-failure@example.test';
    mocks.sendEmail.mockRejectedValueOnce(new Error('delivery failure'));
    expect(await actions.signUp({}, form({ email }))).toMatchObject({ error: 'signupEmailFailed' });
    expect(await mocks.db.select().from(signupVerifications)
      .where(eq(signupVerifications.email, email))).toHaveLength(0);
    await requestSignup(email);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(2);
  });

  it('creates an invited user with role 1', async () => {
    const email = 'accepted@example.test';
    const [invitation] = await mocks.db.insert(invitations).values({
      email, teamId: team.id, invitedBy: owner.id
    }).returning();
    const token = await requestSignup(email, invitation.id);
    expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
    const [before] = await mocks.db.select().from(invitations).where(eq(invitations.id, invitation.id));
    expect(before.status).toBe('pending');
    await expect(actions.completeSignUp({}, form({
      token, password: 'valid-password-123', confirmPassword: 'valid-password-123'
    }))).rejects.toThrow('redirect:/dashboard');
    const [person] = await mocks.db.select().from(people).where(eq(people.email, email));
    expect(person.emailVerifiedAt).toBeInstanceOf(Date);
    const [user] = await mocks.db.select().from(peopleRoles).where(eq(peopleRoles.peopleId, person.id));
    const [member] = await mocks.db.select().from(teamMembers).where(eq(teamMembers.peopleRolesId, user.id));
    const [accepted] = await mocks.db.select().from(invitations).where(eq(invitations.id, invitation.id));
    expect(user.rolesId).toBe(1);
    expect(member).toMatchObject({ teamId: team.id });
    expect(await mocks.db.select().from(peopleRoles).where(eq(peopleRoles.peopleId, person.id)))
      .toHaveLength(1);
    expect(accepted.status).toBe('accepted');
    expect(mocks.setSession).toHaveBeenCalledWith(expect.objectContaining({ id: user.id }));
    expect(await actions.completeSignUp({}, form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' })))
      .toMatchObject({ error: 'invalidSignupToken' });
  });

  it('does not claim an invitation for a different email', async () => {
    const [invitation] = await mocks.db.insert(invitations).values({
      email: 'intended@example.test', teamId: team.id, invitedBy: owner.id
    }).returning();
    const email = 'other@example.test';
    const token = await requestSignup(email, invitation.id);
    expect(await actions.completeSignUp({}, form({
      token, password: 'valid-password-123', confirmPassword: 'valid-password-123'
    }))).toMatchObject({ error: 'invalidInvitation' });
    expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
    const [pending] = await mocks.db.select().from(invitations).where(eq(invitations.id, invitation.id));
    expect(pending.status).toBe('pending');
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it('rolls back the user and invitation claim when signup activity fails', async () => {
    const email = 'rollback@example.test';
    const [invitation] = await mocks.db.insert(invitations).values({
      email, teamId: team.id, invitedBy: owner.id
    }).returning();
    const activityBefore = await mocks.db.select().from(activityLogs)
      .where(eq(activityLogs.action, 'ACCEPT_INVITATION'));
    await client.unsafe(`
      CREATE FUNCTION fail_signup_activity() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'SIGN_UP' THEN RAISE EXCEPTION 'test signup failure'; END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_signup_activity BEFORE INSERT ON activity_logs
      FOR EACH ROW EXECUTE FUNCTION fail_signup_activity();
    `);
    try {
      const token = await requestSignup(email, invitation.id);
      await expect(actions.completeSignUp({}, form({
        token, password: 'valid-password-123', confirmPassword: 'valid-password-123'
      }))).rejects.toThrow('test signup failure');
      expect(await mocks.db.select().from(people).where(eq(people.email, email))).toHaveLength(0);
      const [pending] = await mocks.db.select().from(invitations).where(eq(invitations.id, invitation.id));
      expect(pending.status).toBe('pending');
      expect(await mocks.db.select().from(activityLogs)
        .where(eq(activityLogs.action, 'ACCEPT_INVITATION'))).toHaveLength(activityBefore.length);
      expect(mocks.setSession).not.toHaveBeenCalled();

      const newEmail = 'new-team-rollback@example.test';
      const newToken = await requestSignup(newEmail);
      await expect(actions.completeSignUp({}, form({
        token: newToken, password: 'valid-password-123', confirmPassword: 'valid-password-123'
      }))).rejects.toThrow('test signup failure');
      expect(await mocks.db.select().from(people).where(eq(people.email, newEmail))).toHaveLength(0);
      expect(await mocks.db.select().from(teams)
        .where(eq(teams.name, `${newEmail}'s Team`))).toHaveLength(0);
      expect(mocks.setSession).not.toHaveBeenCalled();
    } finally {
      await client.unsafe('DROP TRIGGER fail_signup_activity ON activity_logs');
      await client.unsafe('DROP FUNCTION fail_signup_activity()');
    }
  });

  it('accepts a pending invitation at most once under concurrent signup', async () => {
    const email = 'concurrent@example.test';
    const [invitation] = await mocks.db.insert(invitations).values({
      email, teamId: team.id, invitedBy: owner.id
    }).returning();
    const token = await requestSignup(email, invitation.id);
    const createForm = () => form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' });
    const results = await Promise.allSettled([
      actions.completeSignUp({}, createForm()), actions.completeSignUp({}, createForm())
    ]);
    expect(results.filter((result) =>
      result.status === 'rejected' && result.reason.message === 'redirect:/dashboard'
    )).toHaveLength(1);
    expect(results.filter((result) =>
      result.status === 'fulfilled' &&
      result.value.error === 'invalidSignupToken'
    )).toHaveLength(1);
    const created = await mocks.db.select().from(people).where(eq(people.email, email));
    expect(created).toHaveLength(1);
    const [role] = await mocks.db.select().from(peopleRoles).where(eq(peopleRoles.peopleId, created[0].id));
    expect(await mocks.db.select().from(teamMembers)
      .where(eq(teamMembers.peopleRolesId, role.id))).toHaveLength(1);
    expect(mocks.setSession).toHaveBeenCalledOnce();
  });

  it('creates only one account for concurrent signups with the same email', async () => {
    const email = 'concurrent-account@example.test';
    const token = await requestSignup(email);
    const createForm = () => form({ token, password: 'valid-password-123', confirmPassword: 'valid-password-123' });
    const results = await Promise.allSettled([
      actions.completeSignUp({}, createForm()), actions.completeSignUp({}, createForm())
    ]);
    expect(results.filter((result) =>
      result.status === 'rejected' && result.reason.message === 'redirect:/dashboard'
    )).toHaveLength(1);
    expect(results.filter((result) =>
      result.status === 'fulfilled' && result.value.error === 'invalidSignupToken'
    )).toHaveLength(1);
    const createdPeople = await mocks.db.select().from(people).where(eq(people.email, email));
    expect(createdPeople).toHaveLength(1);
    const roles = await mocks.db.select().from(peopleRoles).where(eq(peopleRoles.peopleId, createdPeople[0].id));
    expect(roles.map((role) => role.rolesId).sort()).toEqual([1, 4]);
    const accountRole = roles.find((role) => role.rolesId === 1);
    expect(mocks.setSession).toHaveBeenCalledWith(expect.objectContaining({
      id: accountRole.id, personId: createdPeople[0].id
    }));
  });
});
