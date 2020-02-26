export class ApolloLoggingExtension {
  constructor(logger) {
    this.logger = logger
  }

  requestDidStart({
    operationName,
    parsedQuery,
    queryString,
    request,
    variables
  }) {
    const query = queryString || parsedQuery
    const { method, redirect, headers, parsedURL, signal } = request
    const rawHeaders = headers.raw()
    for (const key of Object.keys(rawHeaders)) {
      const value = rawHeaders[key]
      rawHeaders[key] = value && value.length > 1 ? value : value[0]
    }
    this.logger.info({
      action: 'request',
      status: 'begin',
      operationName,
      query,
      variables
    })
    this.logger.info({
      action: 'request',
      status: 'data',
      request: { method, redirect, headers: rawHeaders, parsedURL, signal }
    })
    return (...errors) => {
      // console.error(errors)
      if (errors.length) {
        this.logger.error({ action: 'request', status: 'failed', errors }, '\n')
      }
    }
  }

  parsingDidStart({ queryString }) {
    this.logger.debug({ action: 'parse', status: 'begin', queryString })
    return () => {
      this.logger.debug({ action: 'parse', status: 'end', queryString })
    }
  }

  validationDidStart() {
    this.logger.debug({ action: 'validation', status: 'begin' })
    return () => {
      this.logger.debug({ action: 'validation', status: 'end' })
    }
  }

  executionDidStart(/* { executionArgs } */) {
    this.logger.debug({ action: 'execute', status: 'begin' })
    return () => {
      this.logger.debug({ action: 'execute', status: 'end' })
    }
  }

  willSendResponse({ graphqlResponse: response }) {
    const { data } = response
    this.logger.info({ action: 'response', status: 'data', data })
    this.logger.info({ action: 'request', status: 'end', response }, '\n')
    if (response.errors && response.errors.length > 0) {
      this.logger.error(
        { action: 'response', status: 'failed', errors: response.errors },
        '\n'
      )
    }
  }
}
