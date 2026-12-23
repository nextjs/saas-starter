'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { MAX_INT4 } from '@/lib/auth/constants';
import { setSession } from '@/lib/auth/session';
import { PASSWORD_MAX_INPUT_LENGTH } from '@/lib/auth/password-policy';
import { createCheckoutSession } from '@/lib/payments/stripe';
import { getUser, getUserWithTeam } from '@/lib/db/queries';
import { ActivityType } from '@/lib/db/schema';
import {
  validatedAction,
  validatedActionWithUser
} from '@/lib/auth/middleware';
import { logActivity, run } from './action-support';
import { completeSignUpEffect, signInEffect, signUpEffect } from './auth-effects';
import { deleteAccountEffect, updateAccountEffect, updatePasswordEffect } from './account-effects';
import { inviteTeamMemberEffect, removeTeamMemberEffect } from './team-effects';

const signInSchema = z.object({
  email: z.string().email().min(3).max(255),
  password: z.string().min(8).max(PASSWORD_MAX_INPUT_LENGTH)
});

export const signIn = validatedAction(signInSchema, async (data, formData) => {
  const outcome = await run(signInEffect(data));
  if (outcome.state) return outcome.state;

  const redirectTo = formData.get('redirect') as string | null;
  if (redirectTo === 'checkout') {
    const priceId = formData.get('priceId') as string;
    return createCheckoutSession({ team: outcome.signedInTeam, priceId });
  }

  redirect('/dashboard');
});

const signUpSchema = z.object({
  email: z.string().email().min(3).max(255),
  inviteId: z.string().optional(),
  redirect: z.string().optional(),
  priceId: z.string().max(255).optional()
});

export const signUp = validatedAction(signUpSchema, async (data) => run(signUpEffect(data)));

const completeSignUpSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: z.string().max(PASSWORD_MAX_INPUT_LENGTH),
  confirmPassword: z.string().max(PASSWORD_MAX_INPUT_LENGTH)
});

export const completeSignUp = validatedAction(completeSignUpSchema, async (data) => {
  const result = await run(completeSignUpEffect(data));
  if (result.state) return result.state;
  const { createdUser, createdTeam, priceId } = result.created;

  await setSession(createdUser);

  if (priceId) {
    await createCheckoutSession({ team: createdTeam, priceId });
  }

  redirect('/dashboard');
});

export async function signOut() {
  const user = await getUser();
  if (!user) throw new Error('User is not authenticated');
  const userWithTeam = await getUserWithTeam(user.id);
  await logActivity(userWithTeam?.teamId, user.id, ActivityType.SIGN_OUT);
  (await cookies()).delete('session');
}

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(PASSWORD_MAX_INPUT_LENGTH),
  newPassword: z.string().max(PASSWORD_MAX_INPUT_LENGTH),
  confirmPassword: z.string().max(PASSWORD_MAX_INPUT_LENGTH)
});

export const updatePassword = validatedActionWithUser(
  updatePasswordSchema,
  async (data, _, user) => run(updatePasswordEffect(user, data))
);

const deleteAccountSchema = z.object({
  password: z.string().min(8).max(PASSWORD_MAX_INPUT_LENGTH)
});

export const deleteAccount = validatedActionWithUser(
  deleteAccountSchema,
  async (data, _, user) => {
    const outcome = await run(deleteAccountEffect(user, data.password));
    if ('error' in outcome) return outcome;

    (await cookies()).delete('session');
    redirect('/sign-in');
  }
);

const updateAccountSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address')
});

export const updateAccount = validatedActionWithUser(
  updateAccountSchema,
  async (data, _, user) => run(updateAccountEffect(user, data))
);

const removeTeamMemberSchema = z.object({
  memberId: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .refine((id) => Number.isSafeInteger(id) && id <= MAX_INT4)
});

export const removeTeamMember = validatedActionWithUser(
  removeTeamMemberSchema,
  async (data, _, user) => run(removeTeamMemberEffect(user, data.memberId))
);

const inviteTeamMemberSchema = z.object({
  email: z.string().email('Invalid email address')
});

export const inviteTeamMember = validatedActionWithUser(
  inviteTeamMemberSchema,
  async (data, _, user) => run(inviteTeamMemberEffect(user, data.email))
);
