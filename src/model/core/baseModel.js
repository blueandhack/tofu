import { Schema } from 'mongoose'

const baseSchema = {
  deleted: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Number,
    validate: timestamp => (timestamp + '').length === 13,
    default: () => new Date().getTime(),
    index: true
  },
  updatedAt: {
    type: Number,
    validate: timestamp => (timestamp + '').length === 13,
    default: () => new Date().getTime(),
    index: true
  }
}

export const CreateSchema = customizedSchema => {
  const finalSchema = Object.assign({}, customizedSchema, baseSchema)
  return new Schema(finalSchema)
}

export const CreateBaseQuery = (QueryModel, extraQuery = {}) => {
  const baseQuery = {
    create: async createObject => {
      let result
      const newCreateObject = new QueryModel(createObject)
      try {
        result = await newCreateObject.save()
      } catch (error) {
        console.error(error)
        return error
      }
      return result
    },
    update: async (query, docs, options) => {
      let result
      if (!Object.prototype.hasOwnProperty.call(docs, '$set')) {
        docs.$set = {}
      }
      if (!options) {
        options = {}
      }
      if (!Object.prototype.hasOwnProperty.call(options, 'new')) {
        options.new = true
      }
      docs.$set.updatedAt = new Date().getTime()
      try {
        result = await QueryModel.findOneAndUpdate(query, docs, options)
          .lean()
          .exec()
      } catch (error) {
        return error
      }
      return result
    },
    updateAll: async (query, docs, options) => {
      let result
      if (!Object.prototype.hasOwnProperty.call(docs, '$set')) {
        docs.$set = {}
      }
      if (!options) {
        options = {}
      }
      if (!Object.prototype.hasOwnProperty.call(options, 'new')) {
        options.new = true
      }
      docs.$set.updatedAt = new Date().getTime()
      try {
        result = await QueryModel.updateMany(query, docs, options)
          .lean()
          .exec()
      } catch (error) {
        return error
      }
      return result
    },
    find: async query => {
      let result
      try {
        result = await QueryModel.findOne(query)
          .lean()
          .exec()
      } catch (error) {
        return error
      }
      return result
    },
    findAll: async query => {
      let result
      try {
        result = await QueryModel.find(query)
          .lean()
          .exec()
      } catch (error) {
        return error
      }
      return result
    },
    aggregate: async (match, unwind, project, group, sort, skip, limit) => {
      let result
      if (!Object.prototype.hasOwnProperty.call(match, '$match')) {
        match.$match = {}
      }
      if (!Object.prototype.hasOwnProperty.call(unwind, '$unwind')) {
        unwind.$unwind = {}
      }
      if (!Object.prototype.hasOwnProperty.call(project, '$project')) {
        project.$project = {}
      }
      if (!Object.prototype.hasOwnProperty.call(group, '$group')) {
        group.$group = {}
      }
      if (!Object.prototype.hasOwnProperty.call(sort, '$sort')) {
        sort.$sort = {
          ranking: -1
        }
      }
      if (!Object.prototype.hasOwnProperty.call(skip, '$skip')) {
        skip.$skip = 0
      }
      if (!Object.prototype.hasOwnProperty.call(limit, '$limit')) {
        limit.$limit = 1000
      }
      try {
        result = await QueryModel.aggregate([
          match,
          unwind,
          project,
          group,
          sort,
          skip,
          limit
        ]).exec()
      } catch (error) {
        console.error(error)
        return error
      }
      return result
    }
  }
  const finalQuery = Object.assign({}, baseQuery, extraQuery)
  return finalQuery
}
