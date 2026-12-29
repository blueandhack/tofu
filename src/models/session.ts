import { type InferSchemaType, Schema, model } from 'mongoose'

const sessionSchema = new Schema({
  // Random and secret: only someone who held a real token knows it
  _id: { type: String, required: true },
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  tokenHash: { type: String, required: true },
  previousTokenHash: String,
  rotatedAt: { type: Date, required: true },
  // MongoDB removes the document once this passes
  expiresAt: { type: Date, required: true, expires: 0 }
})

export type Session = InferSchemaType<typeof sessionSchema>
export const SessionModel = model('Session', sessionSchema)
