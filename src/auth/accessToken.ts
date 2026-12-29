import { SignJWT, jwtVerify } from 'jose'

const ISSUER = 'tofu'
const LIFETIME = '15m'

export const signAccessToken = (userId: string, secret: Uint8Array) =>
  new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(LIFETIME)
    .sign(secret)

/** Returns the user id, or null if the header is missing or invalid. */
export const readAccessToken = async (
  authorization: string | undefined,
  secret: Uint8Array
): Promise<string | null> => {
  const token = authorization?.match(/^Bearer (.+)$/i)?.[1]
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      algorithms: ['HS256']
    })
    return payload.sub ?? null
  } catch {
    return null
  }
}
