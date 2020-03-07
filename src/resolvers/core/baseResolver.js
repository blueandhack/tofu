export const CreateBaseResolver = (modelObject, ModelTC) => {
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
}

export const requireLoginWrapper = next => async rp => {
  if (rp.context.user && rp.context.user.id) {
    return next(rp)
  } else {
    return new Error('please login')
  }
}
