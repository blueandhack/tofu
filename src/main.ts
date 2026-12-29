import mongoose from 'mongoose'
import { pino } from 'pino'
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const config = loadConfig()
const logger = pino({
  level: config.logLevel,
  ...(config.env === 'development' && { transport: { target: 'pino-pretty' } })
})

// Fail a query straight away while disconnected instead of queueing it
mongoose.set('bufferCommands', false)
await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 })
await Promise.all(Object.values(mongoose.models).map(model => model.init()))

const { httpServer, apollo } = await createApp(config, logger)
httpServer.on('error', error => {
  logger.fatal(error)
  process.exit(1)
})
httpServer.listen(config.port, () => {
  logger.info(`Ready at http://localhost:${config.port}/graphql`)
})

let stopping = false
const stop = async (signal: string) => {
  if (stopping) return
  stopping = true
  logger.info(`${signal} received, shutting down`)
  // Finishes requests in progress, then closes the HTTP server
  await apollo.stop()
  await mongoose.disconnect()
}
process.on('SIGINT', signal => void stop(signal))
process.on('SIGTERM', signal => void stop(signal))
