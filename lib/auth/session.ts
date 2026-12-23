import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { InvalidSessionError } from '@/lib/effect/errors';
import { SESSION_DURATION_MS } from '@/lib/auth/constants';

const key = new TextEncoder().encode(process.env.AUTH_SECRET);
export type SessionData = {
  identity: 'people-role';
  user: { id: number };
  expires: string;
};

export async function signToken(payload: SessionData) {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1 day from now')
    .sign(key);
}

export async function verifyToken(input: string): Promise<SessionData> {
  const { payload } = await jwtVerify(input, key, {
    algorithms: ['HS256'],
  });
  if (
    payload.identity !== 'people-role' ||
    typeof payload.user !== 'object' ||
    payload.user === null ||
    !('id' in payload.user) ||
    typeof payload.user.id !== 'number' ||
    !Number.isSafeInteger(payload.user.id) ||
    payload.user.id <= 0 ||
    typeof payload.expires !== 'string'
  ) {
    throw new InvalidSessionError({ message: 'Invalid session payload' });
  }
  return { identity: 'people-role', user: { id: payload.user.id }, expires: payload.expires };
}

export async function getSession() {
  const session = (await cookies()).get('session')?.value;
  if (!session) return null;
  return await verifyToken(session);
}

export async function setSession(user: { id: number }) {
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const session: SessionData = {
    identity: 'people-role',
    user: { id: user.id },
    expires: expiresAt.toISOString(),
  };
  const encryptedSession = await signToken(session);
  (await cookies()).set('session', encryptedSession, {
    expires: expiresAt,
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
  });
}
