import { createHash } from 'node:crypto'
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2'
import { verify as bcryptVerify } from '@node-rs/bcrypt'

// argon2id with OWASP's recommended minimum cost. Runs off the main thread.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 }

export const hashPassword = (password: string) => argon2Hash(password, options)

/** Tofu 0.x stored bcrypt(md5(password)). */
export const isLegacyHash = (hash: string) => hash.startsWith('$2')

export const verifyPassword = (password: string, hash: string) =>
  isLegacyHash(hash)
    ? bcryptVerify(createHash('md5').update(password).digest('hex'), hash)
    : argon2Verify(hash, password)

let dummyHash: Promise<string> | undefined

/** Costs the same as a real check, so timing doesn't reveal unknown emails. */
export const verifyAgainstNothing = async (password: string) => {
  dummyHash ??= hashPassword('no such user')
  await verifyPassword(password, await dummyHash)
}
