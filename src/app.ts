import { createServer } from 'node:http'
import { ApolloServer } from '@apollo/server'
import { unwrapResolverError } from '@apollo/server/errors'
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled'
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer'
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default'
import { expressMiddleware } from '@as-integrations/express5'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { GraphQLError } from 'graphql'
import helmet from 'helmet'
import mongoose from 'mongoose'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import type { Config } from './config.ts'
import { type Context, createContext } from './graphql/context.ts'
import { resolvers } from './graphql/resolvers.ts'
import { typeDefs } from './graphql/schema.ts'
import { createRateLimits } from './rateLimits.ts'

/** Everything except connecting to MongoDB and listening. */
export const createApp = async (config: Config, logger: Logger) => {
  const production = config.env === 'production'
  const app = express()
  const httpServer = createServer(app)
  const rateLimits = createRateLimits()

  const apollo = new ApolloServer<Context>({
    typeDefs,
    resolvers,
    logger,
    introspection: !production,
    includeStacktraceInErrorResponses: false,
    // main.ts owns the shutdown sequence
    stopOnTerminationSignals: false,
    formatError: (formatted, error) => {
      // Errors we raise on purpose are GraphQLErrors. Anything else is a bug
      // or an outage: log it in full, and don't leak details to the client.
      const original = unwrapResolverError(error)
      if (original instanceof GraphQLError) return formatted
      logger.error({ err: original, path: formatted.path }, 'Unexpected error')
      return {
        ...formatted,
        message: 'Internal server error',
        extensions: { code: 'INTERNAL_SERVER_ERROR' }
      }
    },
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      production
        ? ApolloServerPluginLandingPageDisabled()
        : ApolloServerPluginLandingPageLocalDefault()
    ]
  })
  await apollo.start()

  app.set('trust proxy', config.trustProxy)
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: req => req.url === '/healthz' },
      // Headers carry credentials, so log only what is useful
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode })
      }
    })
  )
  // Apollo's development landing page loads scripts that the CSP would block
  app.use(helmet({ contentSecurityPolicy: production }))

  app.get('/', (_req, res) => {
    res.json({ name: 'tofu', graphql: '/graphql' })
  })
  app.get('/healthz', (_req, res) => {
    const connected =
      mongoose.connection.readyState === mongoose.ConnectionStates.connected
    res.status(connected ? 200 : 503).json({ ok: connected })
  })
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nDisallow: /')
  })
  app.use(
    '/graphql',
    cors({ origin: config.corsOrigins, credentials: true, maxAge: 86400 }),
    express.json({ limit: '100kb' }),
    cookieParser(),
    expressMiddleware(apollo, {
      context: ({ req, res }) => createContext(req, res, config, rateLimits)
    })
  )

  app.use((_req, res) => {
    res.status(404).json({ message: 'Not found' })
  })
  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error)
      return
    }
    // Body parser errors (malformed JSON, too large) carry a 4xx status
    const status = (error as { status?: number }).status ?? 500
    if (status >= 500) logger.error({ err: error as Error }, 'Request failed')
    res.status(status).json({
      message: status >= 500 ? 'Internal server error' : 'Bad request'
    })
  }
  app.use(onError)

  return { httpServer, apollo }
}
