import 'server-only';

import { Effect } from 'effect';
import { EmailLive } from '@/lib/effect/layers';
import { runOrThrow } from '@/lib/effect/run';
import { Email, type EmailMessage } from '@/lib/effect/services';

export const sendEmailEffect = (message: EmailMessage) =>
  Effect.flatMap(Email, (email) => email.send(message));

export async function sendEmail(message: EmailMessage): Promise<void> {
  await runOrThrow(sendEmailEffect(message).pipe(Effect.provide(EmailLive)));
}
