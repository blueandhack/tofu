import development from './development'
import production from './production'

const NODE_ENV = process.env.NODE_ENV

const setConfig = NODE_ENV => {
  if (NODE_ENV === 'development') {
    return development
  } else if (NODE_ENV === 'production') {
    return production
  } else {
    console.error("'NODE_ENV' environment variable not set")
    process.exit(1)
  }
}

export default setConfig(NODE_ENV)
