import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { SessionModel } from '../src/models/session.ts'
import { UserModel } from '../src/models/user.ts'
import {
  DELETE,
  LOG_IN,
  LOG_OUT,
  ME,
  ORIGIN,
  REFRESH,
  SIGN_UP,
  startApp
} from './helpers.ts'

let app: Awaited<ReturnType<typeof startApp>>
before(async () => {
  app = await startApp()
})
after(() => app.stop())
beforeEach(async () => {
  await UserModel.deleteMany()
  await SessionModel.deleteMany()
})

const signedIn = async (email: string) => {
  const client = app.createClient()
  await client.signUp(email)
  const { userId } = await client.logIn(email)
  return { client, userId }
}

describe('accounts', () => {
  it('signs up, logs in and reads the current user', async () => {
    const client = app.createClient()
    const created = await client.signUp('  Ann@Example.com ')
    const user = created.data?.userCreateOne as Record<string, unknown>
    assert.equal(user.email, 'ann@example.com')
    assert.equal(user.role, 'user')
    assert.ok(Math.abs(Number(user.createdAt) - Date.now()) < 5000)

    await client.logIn('ANN@example.com')
    const me = await client.send(ME)
    assert.deepEqual(me.data?.userCurrent, {
      _id: user._id,
      email: 'ann@example.com'
    })
  })

  it('rejects invalid and duplicate sign-ups', async () => {
    const client = app.createClient()
    const bad = { email: 'nope', password: 'password123' }
    const short = { email: 'a@example.com', password: 'short' }
    assert.equal(await client.code(SIGN_UP, bad), 'BAD_USER_INPUT')
    assert.equal(await client.code(SIGN_UP, short), 'BAD_USER_INPUT')

    const ok = { email: 'a@example.com', password: 'password123' }
    const codes = await Promise.all([
      client.code(SIGN_UP, ok),
      client.code(SIGN_UP, ok)
    ])
    assert.deepEqual(codes.sort(), ['EMAIL_TAKEN', undefined])
  })

  it('gives the same error for a wrong password and an unknown email', async () => {
    const client = app.createClient()
    await client.signUp('a@example.com')
    const wrong = await client.logIn('a@example.com', 'wrong-password')
    const unknown = await client.logIn('b@example.com', 'wrong-password')
    assert.equal(
      wrong.result.errors?.[0]?.extensions.code,
      'INVALID_CREDENTIALS'
    )
    assert.deepEqual(
      wrong.result.errors?.[0]?.message,
      unknown.result.errors?.[0]?.message
    )
  })

  it('accepts password hashes from tofu 0.x and upgrades them', async () => {
    // Written by the original code for the password "hunter22"
    await UserModel.collection.insertOne({
      email: 'old@example.com',
      password: '$2b$10$/0VF/bIYK3P940xVr4CiNum/wMs8KO3Mz6Z5of0m9qHCbGaWH75W6',
      deleted: false,
      createdAt: 1598918400000,
      updatedAt: 1598918400000
    })
    const client = app.createClient()
    assert.equal((await client.logIn('old@example.com', 'wrong')).userId, '')
    assert.ok((await client.logIn('old@example.com', 'hunter22')).userId)
    const stored = await UserModel.findOne({ email: 'old@example.com' })
    assert.match(stored?.password ?? '', /^\$argon2id\$/)
    assert.ok((await client.logIn('old@example.com', 'hunter22')).userId)
  })
})

describe('permissions', () => {
  it('refuses anonymous and forged requests', async () => {
    const { userId } = await signedIn('victim@example.com')
    const client = app.createClient()
    const byId = `{ userById(_id: "${userId}") { email } }`
    for (const token of [
      '',
      'garbage',
      'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.'
    ]) {
      client.token = token
      assert.equal(await client.code(ME), 'UNAUTHENTICATED')
      assert.equal(await client.code(byId), 'UNAUTHENTICATED')
      assert.equal(
        await client.code('{ userMany { email } }'),
        'UNAUTHENTICATED'
      )
      assert.equal(
        await client.code(DELETE, { ids: [userId] }),
        'UNAUTHENTICATED'
      )
    }
    assert.equal((await UserModel.findById(userId))?.deleted, false)
  })

  it('never exposes the password field', async () => {
    const { client } = await signedIn('a@example.com')
    assert.equal(
      await client.code('{ userCurrent { password } }'),
      'GRAPHQL_VALIDATION_FAILED'
    )
  })

  it('limits normal users to their own account', async () => {
    const a = await signedIn('a@example.com')
    const b = await signedIn('b@example.com')
    const ids = [a.userId, b.userId]
    assert.equal(await a.client.code(DELETE, { ids }), 'FORBIDDEN')
    assert.equal(await a.client.code('{ userMany { email } }'), 'FORBIDDEN')
    assert.equal(
      await a.client.code(`{ userById(_id: "${b.userId}") { email } }`),
      'FORBIDDEN'
    )
    assert.equal(await UserModel.countDocuments({ deleted: false }), 2)
  })

  it('locks a deleted user out immediately', async () => {
    const { client, userId } = await signedIn('a@example.com')
    const deleted = await client.send(DELETE, { ids: [userId] })
    assert.equal(deleted.data?.userDelete, true)
    assert.equal(await client.code(ME), 'UNAUTHENTICATED')
    assert.equal((await client.send(REFRESH)).data?.tokenRefresh, null)
    assert.equal((await client.logIn('a@example.com')).userId, '')
  })

  it('lets admins page through users', async () => {
    const { client, userId } = await signedIn('admin@example.com')
    await UserModel.updateOne({ _id: userId }, { role: 'admin' })
    await client.signUp('b@example.com')
    await client.signUp('c@example.com')
    const page = async (after?: string) => {
      const query = `query ($after: ID) { userMany(limit: 2, after: $after) { _id email } }`
      const result = await client.send(query, { after })
      return result.data?.userMany as { _id: string; email: string }[]
    }
    const first = await page()
    const second = await page(first[1]?._id)
    assert.deepEqual(
      [...first, ...second].map(user => user.email),
      ['admin@example.com', 'b@example.com', 'c@example.com']
    )
    assert.equal(
      await client.code('{ userMany(limit: 1000) { email } }'),
      'BAD_USER_INPUT'
    )
  })
})

describe('sessions', () => {
  /** Moves the last rotation out of the grace period for parallel tabs. */
  const passGracePeriod = () =>
    SessionModel.updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) })

  it('keeps the refresh token in a protected cookie', async () => {
    const { client } = await signedIn('a@example.com')
    const cookie = client.lastResponse?.headers.get('set-cookie') ?? ''
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Strict/)
    const stored = await SessionModel.findOne()
    assert.ok(!client.cookie.includes(stored?.tokenHash ?? ''))
  })

  it('refreshes, rotating the cookie', async () => {
    const { client } = await signedIn('a@example.com')
    const before = client.cookie
    const result = await client.send(REFRESH)
    assert.ok(result.data?.tokenRefresh)
    assert.notEqual(client.cookie, before)
  })

  it('returns null without a session', async () => {
    const result = await app.createClient().send(REFRESH)
    assert.deepEqual(result, { data: { tokenRefresh: null } })
  })

  it('tolerates several tabs refreshing at once', async () => {
    const { client } = await signedIn('a@example.com')
    const tabs = Array.from({ length: 5 }, () =>
      Object.assign(app.createClient(), { cookie: client.cookie })
    )
    const results = await Promise.all(tabs.map(tab => tab.send(REFRESH)))
    assert.ok(results.every(result => result.data?.tokenRefresh))
    const rotated = tabs.filter(tab => tab.cookie !== client.cookie)
    assert.equal(rotated.length, 1)
  })

  it('revokes the session when a used token comes back', async () => {
    const { client: thief } = await signedIn('a@example.com')
    const victim = Object.assign(app.createClient(), { cookie: thief.cookie })
    await thief.send(REFRESH)
    await thief.send(REFRESH)
    await passGracePeriod()
    assert.equal((await victim.send(REFRESH)).data?.tokenRefresh, null)
    assert.equal((await thief.send(REFRESH)).data?.tokenRefresh, null)
  })

  it('rejects expired sessions', async () => {
    const { client } = await signedIn('a@example.com')
    await SessionModel.updateMany({}, { expiresAt: new Date(Date.now() - 1) })
    assert.equal((await client.send(REFRESH)).data?.tokenRefresh, null)
  })

  it('ends the session on the server at logout', async () => {
    const { client } = await signedIn('a@example.com')
    const stolen = Object.assign(app.createClient(), { cookie: client.cookie })
    await client.send(LOG_OUT)
    assert.equal(client.cookie, '')
    assert.equal((await stolen.send(REFRESH)).data?.tokenRefresh, null)
  })
})

describe('http', () => {
  it('allows only configured origins', async () => {
    const preflight = async (origin: string) => {
      const response = await fetch(`${app.url}/graphql`, {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST' }
      })
      return response.headers.get('access-control-allow-origin')
    }
    assert.equal(await preflight(ORIGIN), ORIGIN)
    assert.equal(await preflight('https://evil.example'), null)
  })

  it('answers malformed JSON, unknown paths and health checks', async () => {
    const malformed = await fetch(`${app.url}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{'
    })
    assert.equal(malformed.status, 400)
    assert.equal((await fetch(`${app.url}/nope`)).status, 404)
    assert.equal((await fetch(`${app.url}/healthz`)).status, 200)
  })

  it('hides the details of unexpected errors', async t => {
    t.mock.method(UserModel, 'findOne', () => {
      throw new Error('mongodb://user:secret@host is down')
    })
    const client = app.createClient()
    const result = await client.send(LOG_IN, { email: 'a@b.co', password: 'x' })
    assert.equal(result.errors?.[0]?.message, 'Internal server error')
    assert.ok(!JSON.stringify(result).includes('secret'))
  })
})

// Last, because it uses up this address's allowance
describe('rate limits', () => {
  const email = 'target@example.com'

  it('gains nothing from putting many guesses in one request', async () => {
    const client = app.createClient()
    await client.signUp(email)
    const guess = (alias: string, password: string) =>
      `${alias}: tokenCreate(email: "${email}", password: "${password}") { token }`
    const result = await client.send(
      `mutation { ${guess('a', 'wrong')} ${guess('b', 'password123')} }`
    )
    // The first failure ends the request
    assert.equal(result.data, null)
    assert.equal(result.errors?.length, 1)
  })

  it('stops password guessing', async () => {
    const client = app.createClient()
    await client.signUp(email)
    const codes = []
    for (let i = 0; i < 12; i++) {
      codes.push(await client.code(LOG_IN, { email, password: `guess-${i}` }))
    }
    assert.equal(codes[0], 'INVALID_CREDENTIALS')
    assert.equal(codes.at(-1), 'RATE_LIMITED')
    // Even the right password has to wait
    const correct = { email, password: 'password123' }
    assert.equal(await client.code(LOG_IN, correct), 'RATE_LIMITED')
  })
})

it('creates the indexes it relies on', async () => {
  const indexes = await mongoose.connection.collection('sessions').indexes()
  assert.ok(indexes.some(index => index.expireAfterSeconds === 0))
})
