import bcrypt from 'bcrypt'
import { User, UserTC } from '../models/user'
import { formatUserEmail } from '../utils/user'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import Config from '../config'
import { CreateBaseResolver } from './core/baseResolver'

CreateBaseResolver(User, UserTC)

UserTC.addResolver({
  name: 'currentUser',
  type: UserTC,
  kind: 'query',
  args: {},
  resolve: async ({ source, args, context, info }) => {
    const currentUser = context.user
    if (!currentUser) {
      return new Error('please login')
    }
    const user = await User.find({ _id: currentUser.id })
    if (!user) {
      return new Error('please login')
    }
    return user
  }
})

UserTC.addResolver({
  name: 'createUser',
  type: UserTC,
  kind: 'mutation',
  args: {
    email: 'String!',
    password: 'String!'
  },
  resolve: async ({ source, args, context, info }) => {
    const { password } = args
    let { email } = args
    email = formatUserEmail(email)
    const md5Password = crypto
      .createHash('md5')
      .update(password)
      .digest('hex')
    const hashPassword = bcrypt.hashSync(md5Password, 10)
    const newUser = {
      email: email,
      password: hashPassword
    }
    const user = await User.create(newUser)
    return user
  }
})

UserTC.addResolver({
  name: 'createToken',
  type: 'type Token { token: String, refreshToken: String }',
  kind: 'mutation',
  args: {
    email: 'String',
    password: 'String'
  },
  resolve: async ({ source, args, context, info }) => {
    const { password } = args
    let { email } = args
    email = formatUserEmail(email)
    const user = await User.find({
      email: email
    })
    if (!user) {
      throw Error('Email or Password incorrect.')
    }
    // normal check
    const md5Password = crypto
      .createHash('md5')
      .update(password)
      .digest('hex')
    if (!bcrypt.compareSync(md5Password, user.password)) {
      throw Error('Email or Password incorrect.')
    }
    // return JWT
    const token = jwt.sign(
      { id: user._id, email: user.email },
      Config.jwt.secret,
      { expiresIn: Config.token.expires + 'd' }
    )
    const refreshToken = jwt.sign(
      {
        id: user._id,
        email: user.email
      },
      Config.jwt.refreshTokenSecret,
      { expiresIn: Config.token.refresh + 'd' }
    )
    return {
      token: token,
      refreshToken: refreshToken
    }
  }
})

UserTC.addResolver({
  name: 'refreshToken',
  type: 'type Token { token: String, refreshToken: String }',
  kind: 'mutation',
  args: {
    refreshToken: 'String!'
  },
  resolve: async ({ source, args, context, info }) => {
    const { refreshToken } = args
    // verify old token from headers
    try {
      jwt.verify(context.token.split(' ')[1], Config.jwt.secret)
    } catch (err) {
      console.error(err)
      console.log(err.name + ' ' + err.message)
      if (err.name !== 'UnauthorizedError' && err.message !== 'jwt expired') {
        throw new Error('can not refresh token')
      }
    }
    // verify refresh token
    try {
      jwt.verify(refreshToken, Config.jwt.secret)
      const oldPayloads = jwt.decode(context.token.split(' ')[1])
      // return JWT
      const token = jwt.sign(
        { id: oldPayloads.id, email: oldPayloads.email },
        Config.jwt.secret,
        { expiresIn: Config.token.expires + 'd' }
      )
      const newRefreshToken = jwt.sign(
        {
          id: oldPayloads._id,
          email: oldPayloads.email
        },
        Config.jwt.refreshTokenSecret,
        { expiresIn: Config.token.refresh + 'd' }
      )
      return {
        token: token,
        refreshToken: newRefreshToken
      }
    } catch (error) {
      throw new Error('can not refresh token')
    }
  }
})

export const UserQueryFields = {
  userById: UserTC.getResolver('findById'),
  userOne: UserTC.getResolver('findOne'),
  userMany: UserTC.getResolver('findMany'),
  userCurrent: UserTC.getResolver('currentUser')
}

export const UserMutationFields = {
  userCreateOne: UserTC.getResolver('createUser'),
  tokenCreate: UserTC.getResolver('createToken'),
  tokenRefresh: UserTC.getResolver('refreshToken'),
  userDelete: UserTC.getResolver('deleteResolver')
}
