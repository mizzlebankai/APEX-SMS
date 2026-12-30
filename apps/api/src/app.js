import express from 'express'
import { requireAuthentication } from './auth.js'
import schoolMembersRouter from './schoolMembers.js'

const app = express()

app.disable('x-powered-by')
app.use((request, response, next) => {
  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  const requestOrigin = request.headers.origin

  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    response.setHeader('access-control-allow-origin', requestOrigin)
    response.setHeader('vary', 'Origin')
  }
  response.setHeader('access-control-allow-headers', 'Authorization, Content-Type')
  response.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS')

  if (request.method === 'OPTIONS') {
    response.status(204).end()
    return
  }
  next()
})
app.use(express.json())

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', service: 'sms-api' })
})

app.use('/api/me', (_request, response, next) => {
  response.set('Cache-Control', 'private, no-store')
  next()
})

app.get('/api/me', requireAuthentication, (request, response) => {
  const { id, email } = request.authenticatedUser
  response.json({ user: { id, email } })
})

app.use('/api', schoolMembersRouter)

export default app
