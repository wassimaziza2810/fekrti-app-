import jwt from 'jsonwebtoken'
import { validationResult } from 'express-validator'
import User from '../models/User.js'
import { tokenIssuedBefore } from '../services/resetRules.js'
import { canAdmin } from '../services/adminRoles.js'

export class ApiError extends Error {
  constructor(status, code, fields) {
    super(code)
    Object.assign(this, { status, code, fields })
  }
}

export async function requireAuth(req, _res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return next(new ApiError(401, 'UNAUTHORIZED'))
  let sub
  let iat
  try {
    ;({ sub, iat } = jwt.verify(token, process.env.JWT_SECRET))
  } catch (err) {
    return next(new ApiError(401, err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'))
  }
  // DB errors must stay 500s: turning them into 401 would log every user out during an outage.
  try {
    req.user = await User.findByPk(sub)
  } catch (err) {
    return next(err)
  }
  if (!req.user || req.user.deletedAt) return next(new ApiError(401, 'INVALID_TOKEN')) // deleted accounts lose every session
  if (tokenIssuedBefore(iat, req.user.passwordChangedAt)) return next(new ApiError(401, 'INVALID_TOKEN')) // password reset closes old sessions
  next()
}

/** Public routes that personalise when a token is sent (liked, myRating, own projects). */
export const optionalAuth = (req, res, next) => (req.headers.authorization ? requireAuth(req, res, next) : next())

/** Actions that need an admin-verified account (interest, messages, ratings, investments). */
export const requireVerified = (req, _res, next) => (req.user?.isVerified ? next() : next(new ApiError(403, 'NOT_VERIFIED')))

export const requireRole = (...roles) => (req, _res, next) => (roles.includes(req.user.role) ? next() : next(new ApiError(403, 'FORBIDDEN')))

/** Admin role check (Phase 3): verifier or principal, per action (see services/adminRoles.js). */
export const requireAdmin = (action) => (req, _res, next) => (req.user?.role === 'admin' && canAdmin(req.user.adminRole, action) ? next() : next(new ApiError(403, 'FORBIDDEN')))

export function validate(req, _res, next) {
  const result = validationResult(req)
  if (result.isEmpty()) return next()
  // fields: { email: 'isEmail', ... } — the client maps each to a translated message.
  next(new ApiError(422, 'VALIDATION_ERROR', Object.fromEntries(result.array().map((e) => [e.path, e.msg]))))
}

export function notFound(_req, _res, next) {
  next(new ApiError(404, 'NOT_FOUND'))
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err.name === 'SequelizeUniqueConstraintError') err = new ApiError(409, err.fields?.email || err.errors?.some((e) => e.path === 'email') ? 'EMAIL_TAKEN' : 'CONFLICT')
  if (err.type === 'entity.parse.failed') err = new ApiError(400, 'VALIDATION_ERROR') // malformed JSON body
  if (!(err instanceof ApiError)) {
    console.error(err)
    err = new ApiError(500, 'SERVER_ERROR')
  }
  res.status(err.status).json({ code: err.code, ...(err.fields && { fields: err.fields }) })
}

export const asyncH = (fn) => (req, res, next) => fn(req, res, next).catch(next)
