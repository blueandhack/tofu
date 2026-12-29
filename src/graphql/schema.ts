export const typeDefs = /* GraphQL */ `
  enum Role {
    user
    admin
  }

  type User {
    _id: ID!
    email: String!
    role: Role!
    "Milliseconds since the Unix epoch"
    createdAt: Float
    "Milliseconds since the Unix epoch"
    updatedAt: Float
  }

  type AuthPayload {
    "Send as 'Authorization: Bearer <token>'. Valid for 15 minutes."
    token: String!
    user: User!
  }

  type Query {
    "The signed-in user"
    userCurrent: User!
    "Your own account, or any account if you are an admin"
    userById(_id: ID!): User
    "Admins only. Pass the last _id of a page as 'after' to get the next one."
    userMany(limit: Int = 20, after: ID): [User!]!
  }

  type Mutation {
    userCreateOne(email: String!, password: String!): User!
    "Your own account, or any accounts if you are an admin"
    userDelete(deleteObjects: [ID!]!): Boolean!
    "Signs in and sets the refresh cookie"
    tokenCreate(email: String!, password: String!): AuthPayload!
    "Uses the refresh cookie. Null when there is no valid session."
    tokenRefresh: AuthPayload
    "Signs out"
    tokenRevoke: Boolean!
  }
`
