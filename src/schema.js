import { schemaComposer } from 'graphql-compose'
import { UserQueryFields, UserMutationFields } from './resolvers/user'

// User
schemaComposer.Query.addFields(UserQueryFields)
schemaComposer.Mutation.addFields(UserMutationFields)

const graphqlSchema = schemaComposer.buildSchema()
export default graphqlSchema
