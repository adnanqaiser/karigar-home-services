import { SignJWT, jwtVerify } from 'jose';
import { Role } from '@prisma/client';

export interface SessionPayload {
  userId: number;
  name: string;
  email: string;
  role: Role;
}

const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || 'karigar-super-secret-jwt-key-2027'
);

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secretKey);
}

export async function verifySession(token?: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey);
    return {
      userId: Number(payload.userId),
      name: String(payload.name),
      email: String(payload.email),
      role: payload.role as Role,
    };
  } catch {
    return null;
  }
}
