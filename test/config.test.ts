import assert from 'node:assert/strict'
import { it } from 'node:test'
import { loadConfig } from '../src/config.ts'

const MONGODB_URI = 'mongodb://localhost/tofu'

it('refuses to start in production without a strong secret', () => {
  assert.throws(() => loadConfig({ MONGODB_URI }), /JWT_SECRET/)
  assert.throws(
    () => loadConfig({ MONGODB_URI, JWT_SECRET: 'TofuSecretKey' }),
    /JWT_SECRET/
  )
  assert.equal(
    loadConfig({ MONGODB_URI, JWT_SECRET: 'x'.repeat(32) }).env,
    'production'
  )
})

it('names the setting that is wrong', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'development' }), /MONGODB_URI/)
})

it('treats empty values as unset and parses origins', () => {
  const config = loadConfig({
    NODE_ENV: 'development',
    MONGODB_URI,
    JWT_SECRET: '',
    CORS_ORIGINS: 'http://a.test, http://b.test'
  })
  assert.deepEqual(config.corsOrigins, ['http://a.test', 'http://b.test'])
  assert.equal(config.port, 2019)
})
