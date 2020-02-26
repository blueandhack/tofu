import { composeWithMongoose } from 'graphql-compose-mongoose/node8'
import { composeWithRelay } from 'graphql-compose-relay'
const customizationOptions = {}

export const CreateBaseResolver = (modelObject, QueryModel) => {
  const ModelTC = composeWithRelay(
    composeWithMongoose(QueryModel, customizationOptions)
  )
  ModelTC.addResolver({
    name: 'deleteResolver',
    type: 'Boolean',
    kind: 'mutation',
    args: {
      deleteObjects: ['MongoID!']
    },
    resolve: async ({ source, args, context, info }) => {
      console.log(args)
      const { deleteObjects } = args
      let object
      deleteObjects.map(async e => {
        object = await modelObject.update(
          { _id: e },
          { $set: { deleted: true } }
        )
      })
      return object
    }
  })
  return ModelTC
}

export const requireLoginWrapper = next => async rp => {
  if (rp.context.user && rp.context.user.id) {
    return next(rp)
  } else {
    return new Error('please login')
  }
}
