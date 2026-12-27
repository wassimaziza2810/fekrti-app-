import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { sequelize } from './models/index.js'
import routes from './routes/index.js'
import { errorHandler, notFound } from './middlewares/index.js'
import { startJobs } from './jobs.js'
import { loadSettings } from './services/settings.js'

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing in server/.env')

export const app = express()
// Behind Railway (or any reverse proxy) the client IP is in X-Forwarded-For: trust one hop so rate limits use it.
// Set TRUST_PROXY=1 on Railway; leave it unset locally.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1)
app.use(helmet())
// Only these exact origins may call the API from a browser (comma-separated, no trailing slash).
const ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)
app.use(cors({ origin: ORIGINS }))
app.use(express.json({ limit: '1mb' })) // the launch logo arrives as a small data URL and is stored as a public file
// The API root is often opened by mistake instead of the website: say where to go.
app.get(['/', '/api'], (_req, res) => res.json({ name: 'Fekrti API', health: '/api/health', website: 'http://127.0.0.1:5500 (Live Server) or http://localhost:5173 (npm run dev)' }))
app.use('/api', routes)
app.use(notFound)
app.use(errorHandler)

const port = Number(process.env.PORT) || 5000
await sequelize.authenticate()
// §9: the admin's prices, caps, commissions and delays replace the compiled defaults for everything decided next.
await loadSettings().catch((err) => console.error('settings: could not load app_settings, using defaults', err.message))
// Schema = src/migrations (npm run migrate). Never sync().
app.listen(port, () => console.log(`Fekrti API on http://localhost:${port}/api`))
startJobs()
