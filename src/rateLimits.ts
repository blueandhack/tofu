import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible'
import { userError } from './graphql/errors.ts'

/**
 * Counters live in this process. When running several instances, swap
 * RateLimiterMemory for RateLimiterRedis or RateLimiterMongo.
 */
export const createRateLimits = () => ({
  /** Password guesses against one account from one address */
  login: new RateLimiterMemory({ points: 10, duration: 15 * 60 }),
  /** Every password hash or check from one address */
  passwordWork: new RateLimiterMemory({ points: 60, duration: 60 })
})

export type RateLimits = ReturnType<typeof createRateLimits>

export const consume = async (limiter: RateLimiterMemory, key: string) => {
  try {
    await limiter.consume(key)
  } catch (error) {
    if (!(error instanceof RateLimiterRes)) throw error
    const seconds = Math.ceil(error.msBeforeNext / 1000)
    throw userError(
      'RATE_LIMITED',
      `Too many attempts. Try again in ${seconds} seconds.`
    )
  }
}
