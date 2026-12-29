import { GraphQLError } from 'graphql'

type Code =
  | 'BAD_USER_INPUT'
  | 'EMAIL_TAKEN'
  | 'FORBIDDEN'
  | 'INVALID_CREDENTIALS'
  | 'RATE_LIMITED'
  | 'UNAUTHENTICATED'

/** An error whose message is safe and useful to show to the client. */
export const userError = (code: Code, message: string) =>
  new GraphQLError(message, { extensions: { code } })
