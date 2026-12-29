import type { AddressInfo } from 'node:net'
import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { pino } from 'pino'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'

export const ORIGIN = 'http://localhost:2021'

interface Result {
  data?: Record<string, unknown> | null
  errors?: { message: string; extensions: { code: string } }[]
}

export const startApp = async (env: Record<string, string> = {}) => {
  const mongo = await MongoMemoryServer.create()
  const config = loadConfig({
    NODE_ENV: 'test',
    MONGODB_URI: mongo.getUri('tofu'),
    CORS_ORIGINS: ORIGIN,
    LOG_LEVEL: 'silent',
    ...env
  })
  await mongoose.connect(config.mongodbUri)
  await Promise.all(Object.values(mongoose.models).map(model => model.init()))
  const { httpServer, apollo } = await createApp(
    config,
    pino({ level: 'silent' })
  )
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve))
  const { port } = httpServer.address() as AddressInfo
  const url = `http://127.0.0.1:${port}`

  /** Behaves like one browser: keeps its cookie and access token. */
  const createClient = () => {
    const client = {
      cookie: '',
      token: '',
      lastResponse: undefined as Response | undefined,
      async send(query: string, variables: Record<string, unknown> = {}) {
        const response = await fetch(`${url}/graphql`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(client.cookie && { cookie: client.cookie }),
            ...(client.token && { authorization: `Bearer ${client.token}` })
          },
          body: JSON.stringify({ query, variables })
        })
        client.lastResponse = response
        const cookie = response.headers.getSetCookie()[0]?.split(';')[0]
        if (cookie) client.cookie = cookie.endsWith('=') ? '' : cookie
        return (await response.json()) as Result
      },
      async code(query: string, variables?: Record<string, unknown>) {
        return (await client.send(query, variables)).errors?.[0]?.extensions
          .code
      },
      signUp: (email: string, password = 'password123') =>
        client.send(SIGN_UP, { email, password }),
      async logIn(email: string, password = 'password123') {
        const result = await client.send(LOG_IN, { email, password })
        const payload = result.data?.tokenCreate as
          { token: string; user: { _id: string } } | undefined
        if (payload) client.token = payload.token
        return { result, userId: payload?.user._id ?? '' }
      }
    }
    return client
  }

  return {
    url,
    createClient,
    stop: async () => {
      await apollo.stop()
      await mongoose.disconnect()
      await mongo.stop()
    }
  }
}

export const SIGN_UP = `mutation ($email: String!, $password: String!) {
  userCreateOne(email: $email, password: $password) { _id email role createdAt }
}`
export const LOG_IN = `mutation ($email: String!, $password: String!) {
  tokenCreate(email: $email, password: $password) { token user { _id email } }
}`
export const REFRESH = `mutation { tokenRefresh { token user { email } } }`
export const LOG_OUT = `mutation { tokenRevoke }`
export const ME = `{ userCurrent { _id email } }`
export const DELETE = `mutation ($ids: [ID!]!) { userDelete(deleteObjects: $ids) }`
