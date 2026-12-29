import type { Request, Response } from 'express'
import { readAccessToken } from '../auth/accessToken.ts'
import { SESSION_LIFETIME_MS } from '../auth/session.ts'
import type { Config } from '../config.ts'
import type { RateLimits } from '../rateLimits.ts'

const COOKIE = 'tofu_refresh'

export interface Context {
  /** From a verified access token; the account may have been deleted since. */
  userId: string | null
  ip: string
  jwtSecret: Uint8Array
  rateLimits: RateLimits
  refreshToken: string | null
  setRefreshToken: (token: string) => void
  clearRefreshToken: () => void
}

export const createContext = async (
  req: Request,
  res: Response,
  config: Config,
  rateLimits: RateLimits
): Promise<Context> => {
  const cookie = {
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: 'strict',
    path: '/graphql'
  } as const
  const cookies = req.cookies as Record<string, string | undefined>
  return {
    userId: await readAccessToken(req.headers.authorization, config.jwtSecret),
    ip: req.ip ?? 'unknown',
    jwtSecret: config.jwtSecret,
    rateLimits,
    refreshToken: cookies[COOKIE] ?? null,
    setRefreshToken: token =>
      res.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_LIFETIME_MS }),
    clearRefreshToken: () => res.clearCookie(COOKIE, cookie)
  }
}
