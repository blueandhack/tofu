import { model } from 'mongoose'
import { CreateSchema, CreateBaseQuery } from './core/baseModel'
import { CreateBaseComposer } from './core/baseComposer'

export const UserSchema = CreateSchema({
  email: {
    type: String,
    description: "User's email",
    unique: true,
    lowercase: true,
    required: true
  },
  password: {
    type: String,
    required: true
  }
})

export const UserModel = model('User', UserSchema)
export const User = CreateBaseQuery(UserModel)
export const UserTC = CreateBaseComposer(UserModel)
