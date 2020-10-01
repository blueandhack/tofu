import { composeMongoose } from 'graphql-compose-mongoose'
// import { composeWithRelay } from 'graphql-compose-relay'
const customizationOptions = {}

export const CreateBaseComposer = QueryModel => {
  const ModelTC = composeMongoose(QueryModel, customizationOptions)

  return ModelTC
}
