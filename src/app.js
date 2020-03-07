import schema from './schema'
import winston from 'winston'
import { ApolloLoggingExtension } from './helper/ApolloLoggingExtension'
import { ApolloServer } from 'apollo-server-express'
import jsonWebToken from 'jsonwebtoken'
import jwt from 'express-jwt'
import Config from './config'
const createError = require('http-errors')
const express = require('express')
const path = require('path')
const cookieParser = require('cookie-parser')
const logger = require('morgan')
const favicon = require('serve-favicon')
const cors = require('cors')

const app = express()

const {
  format: { combine, timestamp, prettyPrint }
} = winston
const winstonLogger = winston.createLogger()
const DailyRotateFile = require('winston-daily-rotate-file')
// check evn variable
if (process.env.NODE_ENV === 'development') {
  winstonLogger.configure({
    level: 'error',
    format: combine(timestamp(), prettyPrint()),
    transports: [
      new winston.transports.Console(),
      new DailyRotateFile({
        filename: './logs/graphql-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        zippedArchive: true,
        maxSize: '20m',
        maxFiles: '1d'
      })
    ]
  })
} else {
  winstonLogger.configure({
    level: 'error',
    format: winston.format.json(),
    transports: [
      new winston.transports.Console(),
      new DailyRotateFile({
        filename: './logs/graphql-%DATE%.log',
        datePattern: 'YYYY-MM-DD-HH',
        zippedArchive: true,
        maxSize: '20m',
        maxFiles: '7d'
      })
    ]
  })
}

const whitelist = [
  // Allow domains here
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:2019',
  'http://127.0.0.1:2019',
  'http://localhost:2020',
  'http://127.0.0.1:2020'
]

const corsOptions = {
  origin(origin, callback) {
    const originIsWhitelisted = whitelist.indexOf(origin) !== -1
    callback(null, originIsWhitelisted)
  },
  credentials: true
}

app.set('trust proxy', true)
app.use(favicon(path.join(__dirname, 'public', 'tofu.png')))
app.use(logger(Config.logType, { stream: Config.accessLogStream }))
app.use(
  express.json({
    // Because Stripe needs the raw body, we compute it but only when hitting the Stripe callback URL.
    verify: (req, res, buf) => {
      var url = req.originalUrl
      if (url.startsWith('/webhook')) {
        req.rawBody = buf.toString()
      }
    }
  })
)
app.use(logger('dev'))
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(cookieParser())
app.use(cors(corsOptions))
// using json web token express to resolve user information
app.use(
  jwt({
    secret: Config.jwt.secret,
    credentialsRequired: false,
    getToken: req => {
      if (
        req.headers.authorization &&
        req.headers.authorization.split(' ')[0] === 'Bearer'
      ) {
        // console.log(req.headers.authorization.split(' ')[1])
        return req.headers.authorization.split(' ')[1]
      } else if (req.query && req.query.token) {
        return req.query.token
      }
      return null
    }
  })
)

// handle JWT error and refresh token
app.use((err, req, res, next) => {
  if (err.name === 'UnauthorizedError' && err.message === 'jwt expired') {
    next()
  } else {
    res.status(err.status).send({ message: err.message })
  }
})

// using apollo server express
const server = new ApolloServer({
  schema,
  context: ({ req, connection, payload }) => {
    if (connection) {
      if (
        payload.authorization &&
        payload.authorization.split(' ')[0] === 'Bearer'
      ) {
        try {
          const user = jsonWebToken.verify(
            payload.authorization.split(' ')[1],
            Config.jwt.secret
          )
          connection.context.user = user
        } catch (error) {
          console.error(error)
        }
      }
      return connection.context
    } else {
      return {
        token: req.headers.authorization,
        user: req.user,
        ip: req.ip
      }
    }
  },
  playground: process.env.NODE_ENV === 'development',
  extensions: [() => new ApolloLoggingExtension(winstonLogger)],
  // formatError: error => {
  //   console.error(error)
  //   return error
  // },
  tracing: process.env.NODE_ENV === 'development'
})
server.applyMiddleware({ app })

app.get('/', (req, res, next) => {
  res.write('<!DOCTYPE html>')
  res.write('<html>')
  res.write('<title>Tofu</title>')
  res.write('<body>')
  res.write('<p>Tofu API Stage</p>')
  res.write('</body>')
  res.write('</html>')
  res.end()
})

app.get('/robots.txt', function(req, res) {
  res.type('text/plain')
  res.send('User-agent: *\nDisallow: /')
})

// catch 404 and forward to error handler
app.use((req, res, next) => {
  next(createError(404))
})

const databaseUtil = require('./utils/db')
databaseUtil.connectDatabase(() => {
  console.log('db start!')
})

// error handler
app.use((err, req, res, next) => {
  // set locals, only providing error in development
  res.locals.message = err.message
  res.locals.error = req.app.get('env') === 'development' ? err : {}

  // handle different error during final catch
  console.error(err)
  if (err.name === 'UnauthorizedError') {
    console.log(err.inner.name)
    return res.status(404).json({
      code: Config.status.token['001'].code,
      message: Config.status.token['001'].message,
      result: {}
    })
  }
  // render the error page
  return res.status(404).json({
    code: Config.status.base['004'].code,
    message: Config.status.base['004'].message,
    result: {}
  })
})

module.exports = { app: app, server: server }
