import { createHash, randomBytes } from 'node:crypto'
import type { Types } from 'mongoose'
import { type Session, SessionModel } from '../models/session.ts'

export const SESSION_LIFETIME_MS = 60 * 24 * 60 * 60 * 1000
/** Two tabs may refresh with the same cookie at once; that is not theft. */
const REUSE_GRACE_MS = 10_000

// Tokens are 256 random bits, so a fast hash is enough to store them safely.
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

const random = (bytes: number) => randomBytes(bytes).toString('base64url')

const newToken = (sessionId: string) => `${sessionId}.${random(32)}`

const sessionIdOf = (token: string) => token.split('.')[0] ?? ''

const expiry = () => new Date(Date.now() + SESSION_LIFETIME_MS)

export const createSession = async (userId: Types.ObjectId) => {
  const _id = random(18)
  const token = newToken(_id)
  await SessionModel.create({
    _id,
    userId,
    tokenHash: hashToken(token),
    rotatedAt: new Date(),
    expiresAt: expiry()
  })
  return token
}

/**
 * Exchanges a refresh token for a new one. Each token works once: presenting
 * an old one means it was copied, so the whole session is revoked.
 *
 * `token` is null when a parallel request has just rotated this session, in
 * which case the browser already holds the newer cookie.
 */
export const rotateSession = async (
  oldToken: string
): Promise<{ userId: Types.ObjectId; token: string | null } | null> => {
  const _id = sessionIdOf(oldToken)
  const tokenHash = hashToken(oldToken)
  const token = newToken(_id)
  const rotated = await SessionModel.findOneAndUpdate(
    { _id, tokenHash, expiresAt: { $gt: new Date() } },
    {
      tokenHash: hashToken(token),
      previousTokenHash: tokenHash,
      rotatedAt: new Date(),
      expiresAt: expiry()
    }
  )
    .lean<Session>()
    .exec()
  if (rotated) return { userId: rotated.userId, token }

  const session = await SessionModel.findById(_id).lean<Session>().exec()
  if (!session || session.expiresAt.getTime() <= Date.now()) return null
  const justRotated =
    session.previousTokenHash === tokenHash &&
    Date.now() - session.rotatedAt.getTime() < REUSE_GRACE_MS
  if (justRotated) return { userId: session.userId, token: null }
  await SessionModel.deleteOne({ _id })
  return null
}

export const revokeSession = (token: string) =>
  SessionModel.deleteOne({ _id: sessionIdOf(token) })

export const revokeAllSessions = (userIds: Types.ObjectId[]) =>
  SessionModel.deleteMany({ userId: { $in: userIds } })
