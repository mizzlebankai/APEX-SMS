import express from 'express'
import { requireAuthentication } from './auth.js'
import schoolMembersRouter from './schoolMembers.js'

const app = express()

app.disable('x-powered-by')
app.use(express.json())

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', service: 'sms-api' })
})

app.get('/api/me', requireAuthentication, (request, response) => {
  const { id, email } = request.authenticatedUser
  response.json({ user: { id, email } })
})

app.use('/api', schoolMembersRouter)

export default app
