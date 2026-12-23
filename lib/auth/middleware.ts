import { z } from 'zod';
import { Effect } from 'effect';
import { TeamDataWithMembers, User } from '@/lib/db/schema';
import { getTeamForUserEffect, getUserEffect } from '@/lib/db/queries';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AuthLive } from '@/lib/effect/auth-layers';
import { TeamNotFoundError, UnauthenticatedError, ValidationError } from '@/lib/effect/errors';
import { runOrThrow } from '@/lib/effect/run';

export type ActionState = {
  error?: string;
  success?: string;
  // Actions that redirect return void/undefined; a looser type would break every useActionState caller.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};

type ValidatedActionFunction<S extends z.ZodTypeAny, T> = (
  data: z.infer<S>,
  formData: FormData
) => Promise<T>;

/** Parses form data with `schema`; fails with the first issue as a `ValidationError`. */
export const parseFormEffect = <S extends z.ZodTypeAny>(schema: S, formData: FormData) =>
  Effect.suspend(() => {
    const result = schema.safeParse(Object.fromEntries(formData));
    return result.success
      ? Effect.succeed(result.data as z.infer<S>)
      : Effect.fail(new ValidationError({ message: 'Invalid form data', issue: result.error.errors[0] }));
  });

/** The signed-in user, or `UnauthenticatedError`. */
export const requireUserEffect = getUserEffect.pipe(
  Effect.flatMap((user) =>
    user ? Effect.succeed(user) : Effect.fail(new UnauthenticatedError({ message: 'User is not authenticated' }))
  )
);

/** The signed-in user's team, or `TeamNotFoundError`. */
export const requireTeamEffect = getTeamForUserEffect.pipe(
  Effect.flatMap((team) =>
    team ? Effect.succeed(team) : Effect.fail(new TeamNotFoundError({ message: 'Team not found' }))
  )
);

const translateValidationError = (issue: z.ZodIssue) =>
  Effect.promise(() => getTranslations('Validation')).pipe(
    Effect.map((t) => {
      if (issue.code === 'too_small' && typeof issue.minimum === 'number') {
        return t('tooShort', { count: issue.minimum });
      }
      if (issue.code === 'too_big' && typeof issue.maximum === 'number') {
        return t('tooLong', { count: issue.maximum });
      }
      if (issue.code === 'invalid_string' && issue.validation === 'email') {
        return t('email');
      }
      return t('invalid');
    })
  );

/** Turns a `ValidationError` into the form's `{ error }` state. */
const validationState = (error: ValidationError) =>
  translateValidationError(error.issue).pipe(Effect.map((message) => ({ state: { error: message } })));

export function validatedAction<S extends z.ZodTypeAny, T>(
  schema: S,
  action: ValidatedActionFunction<S, T>
) {
  return async (prevState: ActionState, formData: FormData) => {
    const outcome = await runOrThrow(
      parseFormEffect(schema, formData).pipe(
        Effect.map((data) => ({ data })),
        Effect.catchTag('ValidationError', validationState)
      )
    );
    if ('state' in outcome) return outcome.state;

    return action(outcome.data, formData);
  };
}

type ValidatedActionWithUserFunction<S extends z.ZodTypeAny, T> = (
  data: z.infer<S>,
  formData: FormData,
  user: User
) => Promise<T>;

export function validatedActionWithUser<S extends z.ZodTypeAny, T>(
  schema: S,
  action: ValidatedActionWithUserFunction<S, T>
) {
  return async (prevState: ActionState, formData: FormData) => {
    const outcome = await runOrThrow(
      Effect.gen(function* () {
        const user = yield* requireUserEffect;
        const data = yield* parseFormEffect(schema, formData);
        return { data, user };
      }).pipe(
        Effect.catchTag('ValidationError', validationState),
        Effect.provide(AuthLive)
      )
    );
    if ('state' in outcome) return outcome.state;

    return action(outcome.data, formData, outcome.user);
  };
}

type ActionWithTeamFunction<T> = (
  formData: FormData,
  team: TeamDataWithMembers
) => Promise<T>;

export function withTeam<T>(action: ActionWithTeamFunction<T>) {
  return async (formData: FormData): Promise<T> => {
    const outcome = await runOrThrow(
      Effect.gen(function* () {
        yield* requireUserEffect;
        return { team: yield* requireTeamEffect };
      }).pipe(
        Effect.catchTag('UnauthenticatedError', () => Effect.succeed({ signIn: true as const })),
        Effect.provide(AuthLive)
      )
    );
    if ('signIn' in outcome) redirect('/sign-in');

    return action(formData, outcome.team);
  };
}
