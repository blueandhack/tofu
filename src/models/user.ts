import { type InferSchemaType, type Types, Schema, model } from 'mongoose'

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    deleted: { type: Boolean, default: false },
    // Millisecond timestamps, as in documents written by earlier versions
    createdAt: Number,
    updatedAt: Number
  },
  { timestamps: { currentTime: () => Date.now() } }
)

export type User = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId }
export const UserModel = model('User', userSchema)

export const findActiveUser = (id: string | Types.ObjectId) =>
  UserModel.findOne({ _id: id, deleted: { $ne: true } })
    .lean<User>()
    .exec()
