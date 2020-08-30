import { composeWithMongoose } from 'graphql-compose-mongoose'
import { composeWithRelay } from 'graphql-compose-relay'
const customizationOptions = {}

export const CreateBaseComposer = QueryModel => {
  const ModelTC = composeWithRelay(
    composeWithMongoose(QueryModel, customizationOptions)
  )
  return ModelTC
}
