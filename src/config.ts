import { randomBytes } from 'node:crypto'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().min(0).max(65535).default(2019),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  JWT_SECRET: z.string().min(32).optional(),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform(value =>
      value
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean)
    ),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent'])
    .default('info')
})

export interface Config {
  env: 'development' | 'test' | 'production'
  port: number
  mongodbUri: string
  jwtSecret: Uint8Array
  corsOrigins: string[]
  trustProxy: number
  logLevel: string
}

export const loadConfig = (
  source: Record<string, string | undefined> = process.env
): Config => {
  // `KEY=` in a .env file means "not set"
  const env = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== '')
  )
  const result = schema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`)
  }
  const parsed = result.data
  if (parsed.NODE_ENV === 'production' && !parsed.JWT_SECRET) {
    throw new Error('Invalid configuration: JWT_SECRET is required')
  }
  return {
    env: parsed.NODE_ENV,
    port: parsed.PORT,
    mongodbUri: parsed.MONGODB_URI,
    // Outside production a throwaway secret is fine: after a restart clients
    // get a new access token through their refresh cookie.
    jwtSecret: new TextEncoder().encode(
      parsed.JWT_SECRET ?? randomBytes(48).toString('base64')
    ),
    corsOrigins: parsed.CORS_ORIGINS,
    trustProxy: parsed.TRUST_PROXY,
    logLevel: parsed.LOG_LEVEL
  }
}
