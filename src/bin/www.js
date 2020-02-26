#!/usr/bin/env node

/**
 * Module dependencies.
 */
require('dotenv').config()
const app = require('../app')
const debug = require('debug')('tofu:server')
const http = require('http')

/**
 * Create HTTP server.
 */
const httpServer = http.createServer(app.app)
app.server.installSubscriptionHandlers(httpServer)

/**
 * Normalize a port into a number, string, or false.
 */
const normalizePort = val => {
  const port = parseInt(val, 10)
  if (isNaN(port)) {
    // named pipe
    return val
  }
  if (port >= 0) {
    // port number
    return port
  }
  return false
}

/**
 * Event listener for HTTP server "error" event.
 */
const onError = error => {
  if (error.syscall !== 'listen') {
    throw error
  }
  const bind = typeof port === 'string' ? 'Pipe ' + port : 'Port ' + port
  // handle specific listen errors with friendly messages
  switch (error.code) {
    case 'EACCES':
      console.error(bind + ' requires elevated privileges')
      process.exit(1)
    case 'EADDRINUSE':
      console.error(bind + ' is already in use')
      process.exit(1)
    default:
      throw error
  }
}

/**
 * Event listener for HTTP server "listening" event.
 */
const onListening = () => {
  const addr = httpServer.address()
  const bind = typeof addr === 'string' ? 'pipe ' + addr : 'port ' + addr.port
  debug('Listening on ' + bind)
}

/**
 * Get port from environment and store in Express.
 */
const port = normalizePort(process.env.PORT || '3000')
app.app.set('port', port)

/**
 * Listen on provided port, on all network interfaces.
 */
httpServer.listen(port, () => {
  console.log(
    `🚀 Server ready at http://localhost:${port}${app.server.graphqlPath}`
  )
  console.log(
    `🚀 Subscriptions ready at ws://localhost:${port}${app.server.subscriptionsPath}`
  )
})
httpServer.on('error', onError)
httpServer.on('listening', onListening)
