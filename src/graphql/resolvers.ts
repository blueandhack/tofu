import { Types, mongo } from 'mongoose'
import { z } from 'zod'
import { signAccessToken } from '../auth/accessToken.ts'
import {
  hashPassword,
  isLegacyHash,
  verifyAgainstNothing,
  verifyPassword
} from '../auth/password.ts'
import {
  createSession,
  revokeAllSessions,
  revokeSession,
  rotateSession
} from '../auth/session.ts'
import { type User, UserModel, findActiveUser } from '../models/user.ts'
import { consume } from '../rateLimits.ts'
import type { Context } from './context.ts'
import { userError } from './errors.ts'

const MAX_PASSWORD = 128
const MAX_PAGE = 100

const newAccount = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email('Invalid email address')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(MAX_PASSWORD, `Password must be at most ${MAX_PASSWORD} characters`)
})

const objectId = (id: string) => {
  if (!/^[0-9a-f]{24}$/i.test(id)) {
    throw userError('BAD_USER_INPUT', `Invalid id: ${id}`)
  }
  return new Types.ObjectId(id)
}

const requireUser = async ({ userId }: Context) => {
  const user = userId ? await findActiveUser(userId) : null
  if (!user) throw userError('UNAUTHENTICATED', 'Please log in')
  return user
}

const canManage = (user: User, id: Types.ObjectId) =>
  user.role === 'admin' || user._id.equals(id)

const forbidden = () => userError('FORBIDDEN', 'You are not allowed to do that')

const authPayload = async (user: User, { jwtSecret }: Context) => ({
  token: await signAccessToken(user._id.toHexString(), jwtSecret),
  user
})

interface Credentials {
  email: string
  password: string
}

export const resolvers = {
  User: {
    // Accounts created by tofu 0.x have no role stored
    role: (user: User) => user.role ?? 'user'
  },

  Query: {
    userCurrent: (_: unknown, _args: unknown, context: Context) =>
      requireUser(context),

    userById: async (_: unknown, args: { _id: string }, context: Context) => {
      const user = await requireUser(context)
      const id = objectId(args._id)
      if (!canManage(user, id)) throw forbidden()
      return findActiveUser(id)
    },

    userMany: async (
      _: unknown,
      args: { limit: number | null; after?: string | null },
      context: Context
    ) => {
      const user = await requireUser(context)
      if (user.role !== 'admin') throw forbidden()
      const limit = args.limit ?? 20
      if (limit < 1 || limit > MAX_PAGE) {
        throw userError(
          'BAD_USER_INPUT',
          `limit must be between 1 and ${MAX_PAGE}`
        )
      }
      return UserModel.find({
        deleted: { $ne: true },
        ...(args.after && { _id: { $gt: objectId(args.after) } })
      })
        .sort({ _id: 1 })
        .limit(limit)
        .lean<User[]>()
        .exec()
    }
  },

  Mutation: {
    userCreateOne: async (_: unknown, args: Credentials, context: Context) => {
      const input = newAccount.safeParse(args)
      if (!input.success) {
        throw userError(
          'BAD_USER_INPUT',
          input.error.issues.map(issue => issue.message).join('. ')
        )
      }
      const { email, password } = input.data
      await consume(context.rateLimits.passwordWork, context.ip)
      try {
        return await UserModel.create({
          email,
          password: await hashPassword(password)
        })
      } catch (error) {
        if (error instanceof mongo.MongoServerError && error.code === 11000) {
          throw userError('EMAIL_TAKEN', 'This email is already registered')
        }
        throw error
      }
    },

    userDelete: async (
      _: unknown,
      args: { deleteObjects: string[] },
      context: Context
    ) => {
      const user = await requireUser(context)
      const ids = args.deleteObjects.map(objectId)
      if (!ids.every(id => canManage(user, id))) throw forbidden()
      const result = await UserModel.updateMany(
        { _id: { $in: ids }, deleted: { $ne: true } },
        { deleted: true }
      )
      await revokeAllSessions(ids)
      return result.modifiedCount > 0
    },

    tokenCreate: async (_: unknown, args: Credentials, context: Context) => {
      const { password } = args
      const email = args.email.trim().toLowerCase()
      const loginKey = `${context.ip} ${email}`
      await consume(context.rateLimits.passwordWork, context.ip)
      await consume(context.rateLimits.login, loginKey)

      const user = await UserModel.findOne({ email, deleted: { $ne: true } })
        .lean<User>()
        .exec()
      const valid = user
        ? await verifyPassword(password, user.password)
        : await verifyAgainstNothing(password)
      if (!user || !valid) {
        throw userError('INVALID_CREDENTIALS', 'Email or password incorrect')
      }

      await context.rateLimits.login.delete(loginKey)
      if (isLegacyHash(user.password)) {
        await UserModel.updateOne(
          { _id: user._id, password: user.password },
          { password: await hashPassword(password) }
        )
      }
      if (context.refreshToken) await revokeSession(context.refreshToken)
      context.setRefreshToken(await createSession(user._id))
      return authPayload(user, context)
    },

    tokenRefresh: async (_: unknown, _args: unknown, context: Context) => {
      if (!context.refreshToken) return null
      const session = await rotateSession(context.refreshToken)
      const user = session && (await findActiveUser(session.userId))
      if (!user) {
        context.clearRefreshToken()
        return null
      }
      if (session.token) context.setRefreshToken(session.token)
      return authPayload(user, context)
    },

    tokenRevoke: async (_: unknown, _args: unknown, context: Context) => {
      if (context.refreshToken) await revokeSession(context.refreshToken)
      context.clearRefreshToken()
      return true
    }
  }
}
