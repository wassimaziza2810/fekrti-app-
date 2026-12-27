// multer for ID documents: in memory (the controller checks the real type, strips metadata, then stores privately).
import multer from 'multer'
import { ApiError } from './index.js'

const parse = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 3, fields: 10, fieldSize: 2000 } }).fields([
  { name: 'cinFront', maxCount: 1 },
  { name: 'cinBack', maxCount: 1 },
  { name: 'passport', maxCount: 1 },
])

export function identityUpload(req, res, next) {
  parse(req, res, (err) => {
    if (!err) return next()
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'FILE_TOO_LARGE', { [err.field]: 'fileSize' }))
    next(new ApiError(400, 'VALIDATION_ERROR', err.field ? { [err.field]: 'file' } : undefined))
  })
}

// Proof of a bank transfer (settlement of a refund or a revenue share): one image or PDF, 5 MB.
const settlement = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10, fieldSize: 2000 } }).single('proof')

export function settlementUpload(req, res, next) {
  settlement(req, res, (err) => {
    if (!err) return next()
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'FILE_TOO_LARGE', { proof: 'fileSize' }))
    next(new ApiError(400, 'VALIDATION_ERROR', { proof: 'file' }))
  })
}

// One private document per request (project proof, monthly revenue declaration): image or PDF, 5 MB.
const singleDoc = (field) => multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10, fieldSize: 2000 } }).single(field)

/** Field "proof" + text fields (kind). */
export function proofUpload(req, res, next) {
  singleDoc('proof')(req, res, (err) => {
    if (!err) return next()
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'FILE_TOO_LARGE', { proof: 'fileSize' }))
    next(new ApiError(400, 'VALIDATION_ERROR', { proof: 'file' }))
  })
}

/** Field "document" + text fields (month, revenue). */
export function revenueUpload(req, res, next) {
  singleDoc('document')(req, res, (err) => {
    if (!err) return next()
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'FILE_TOO_LARGE', { document: 'fileSize' }))
    next(new ApiError(400, 'VALIDATION_ERROR', { document: 'file' }))
  })
}
