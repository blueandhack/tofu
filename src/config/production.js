const path = require('path')
const fileStreamRotators = require('file-stream-rotator')

const logDir = path.resolve(__dirname, '../../../logs')
const NODE_ENV = process.env.NODE_ENV

let accessLogStream
if (NODE_ENV === 'production') {
  accessLogStream = fileStreamRotators.getStream({
    date_format: 'YYYYMMDD',
    filename: path.join(logDir, 'access-%DATE%.log'),
    frequency: 'daily',
    verbose: true
  })
} else {
  accessLogStream = process.stdout
}

let mongodbHost = '127.0.0.1'
if (process.env.MONGODB_HOST) {
  // connecting database
  mongodbHost = process.env.MONGODB_HOST
}

let mongodbUsername = 'dbUser'
if (process.env.MONGODB_USERNAME) {
  mongodbUsername = process.env.MONGODB_USERNAME
}

let mongodbDBName = 'dbName'
if (process.env.MONGODB_DB_NAME) {
  mongodbDBName = process.env.MONGODB_DB_NAME
}

let mongodbPassword = 'dbPassword'
if (process.env.MONGODB_PASSWORD) {
  mongodbPassword = process.env.MONGODB_PASSWORD
}

let mongodbPort = 27017
if (process.env.MONGODB_PORT) {
  mongodbPort = process.env.MONGODB_PORT
}

const config = {
  logType: 'common',
  accessLogStream: accessLogStream,
  mongodb: {
    host: mongodbHost,
    port: mongodbPort,
    db: mongodbDBName,
    user: mongodbUsername,
    password: mongodbPassword,
    options: {
      useNewUrlParser: true,
      poolSize: 16,
      authSource: 'admin'
    }
  },
  status: {
    // basic status
    // '200': 'Everything is OK',
    // '400': 'Bad Request',
    // '500': 'Internal Server Error',
    // first - 1 show 2 no show
    // second - 01 category
    // third - 001 error message
    base: {
      '001': { code: 200001, message: 'Everything is OK' },
      '002': { code: 100002, message: 'Bad Request' },
      '003': { code: 100003, message: 'Internal Server Error' },
      '004': { code: 100004, message: 'Not Found, Bad Request' }
    },
    token: {
      '001': { code: 104001, message: 'token is expired' }
    }
  },
  token: {
    // unit: days
    expires: 30,
    refresh: 60
  },
  jwt: {
    secret: 'TofuSecretKey',
    refreshTokenSecret: 'TofuSecretKey'
  }
}

config.mongodb.url =
  'mongodb://' +
  config.mongodb.user +
  ':' +
  config.mongodb.password +
  '@' +
  config.mongodb.host +
  ':' +
  config.mongodb.port +
  '/' +
  config.mongodb.db +
  '?authSource=' +
  config.mongodb.options.authSource

export default config
