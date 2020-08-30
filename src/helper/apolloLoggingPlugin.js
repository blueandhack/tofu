import winston from 'winston'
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
        filename: '/home/bunbao/logs/graphql-%DATE%.log',
        datePattern: 'YYYY-MM-DD-HH',
        zippedArchive: true,
        maxSize: '20m',
        maxFiles: '7d'
      })
    ]
  })
}

export const apolloLoggingPlugin = {
  requestDidStart(requestContext) {
    const {
      request: { query, variables, operationName }
    } = requestContext
    const operationNameString = operationName || ''
    winstonLogger.info({
      action: 'request',
      status: 'begin',
      operationName: operationNameString,
      query: query,
      variables: variables
    })
    return {
      parsingDidStart(requestContext) {
        // console.log('Parsing started!')
        const {
          request: { query }
        } = requestContext
        winstonLogger.debug({
          action: 'parsing',
          status: 'begin',
          query: query
        })
        return err => {
          if (err) {
            winstonLogger.error({
              action: 'parsing',
              status: 'fail',
              errors: err
            })
          }
        }
      },
      validationDidStart() {
        // This end hook is unique in that it can receive an array of errors,
        // which will contain every validation error that occurred.
        // console.log('Validation started')
        winstonLogger.debug({
          action: 'validation',
          status: 'begin'
        })
        return errs => {
          if (errs) {
            errs.forEach(err => console.error(err))
            winstonLogger.error({
              action: 'validation',
              status: 'fail',
              errors: errs
            })
          }
        }
      },
      executionDidStart() {
        // console.log('Execution started')
        winstonLogger.debug({
          action: 'execution',
          status: 'begin'
        })
        return err => {
          if (err) {
            winstonLogger.error({
              action: 'execution',
              status: 'fail',
              errors: err
            })
          }
        }
      },
      didEncounterErrors() {
        winstonLogger.debug({
          action: 'encounter errors',
          status: 'begin'
        })
        return err => {
          if (err) {
            winstonLogger.error({
              action: 'encounter errors',
              status: 'fail',
              errors: err
            })
          }
        }
      },
      willSendResponse(requestContext) {
        // console.log('Will send response')
        const { response } = requestContext
        // console.log(requestContext)
        if (requestContext.errors && requestContext.errors.length > 0) {
          winstonLogger.error({
            action: 'response',
            status: 'failed',
            errors: requestContext.errors
          })
        }
        winstonLogger.debug({
          action: 'response',
          status: 'data',
          response: response
        })
      }
    }
  }
}
