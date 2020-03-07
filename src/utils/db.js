import Config from '../config'
const MONGODB_URL = Config.mongodb.url
const MONGODB_OPTIONS = Config.mongodb.options
const Mongoose = require('mongoose')

Mongoose.set('useCreateIndex', true)
Mongoose.set('useFindAndModify', false)
Mongoose.set('useUnifiedTopology', true)

let _db
let newPromise
const resolves = []

module.exports = {
  connectDatabase: cb => {
    return Mongoose.connect(MONGODB_URL, MONGODB_OPTIONS, err => {
      if (err) {
        console.log(err)
        process.exit(1)
      }
      console.log('assign db connections ...')
      _db = Mongoose.connection
      if (cb) {
        cb()
      }
      resolves.forEach(resolve => {
        resolve(_db)
      })
    })
  },
  getDatabase: () => {
    return _db
  },
  waitingForDatabase: () => {
    newPromise = new Promise((resolve, reject) => {
      if (_db) {
        return resolve(_db)
      } else {
        resolves.push(resolve)
      }
    })
    return newPromise
  }
}
