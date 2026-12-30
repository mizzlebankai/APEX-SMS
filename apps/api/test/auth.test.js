import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import app from '../src/app.js'

let server
let baseUrl

before(async () => {
  server = app.listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

test('health endpoint is available without an account', async () => {
  const response = await fetch(`${baseUrl}/api/health`)

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'sms-api',
  })
})

test('protected user endpoint rejects requests without a bearer token', async () => {
  const response = await fetch(`${baseUrl}/api/me`)

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), {
    error: {
      code: 'UNAUTHENTICATED',
      message: 'A valid bearer token is required.',
    },
  })
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
})

test('school member management rejects requests without a bearer token', async () => {
  const response = await fetch(
    `${baseUrl}/api/schools/11111111-1111-4111-8111-111111111111/members`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'teacher@example.test',
        roleKey: 'teacher',
        invite: false,
      }),
    },
  )

  assert.equal(response.status, 401)
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED')
})

test('portal invitations reject requests without a bearer token', async () => {
  const response = await fetch(
    `${baseUrl}/api/schools/11111111-1111-4111-8111-111111111111/portal-invitations`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'parent@example.test',
        linkType: 'guardian',
        targetId: '22222222-2222-4222-8222-222222222222',
      }),
    },
  )

  assert.equal(response.status, 401)
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED')
})

test('school provisioning rejects requests without a bearer token', async () => {
  const response = await fetch(`${baseUrl}/api/platform/schools`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Example School',
      slug: 'example-school',
      initialAdminEmail: 'admin@example.test',
      inviteIfNew: false,
    }),
  })

  assert.equal(response.status, 401)
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED')
})

test(
  'protected user endpoint reports missing Supabase configuration',
  { skip: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) },
  async () => {
    const response = await fetch(`${baseUrl}/api/me`, {
      headers: { authorization: 'Bearer test-token' },
    })

    assert.equal(response.status, 503)
    assert.deepEqual(await response.json(), {
      error: {
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Supabase Auth is not configured on this server.',
      },
    })
  },
)
