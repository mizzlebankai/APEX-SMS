import { createClient } from '@supabase/supabase-js'
import express from 'express'
import { createUserSupabaseClient, requireAuthentication } from './auth.js'

const router = express.Router()
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const roleKeyPattern = /^[a-z][a-z0-9_]{0,63}$/
const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/

function createAdminClient() {
  const url = process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) return null

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
}

function sendSupabaseFailure(response, error, operation) {
  console.error(`${operation} failed:`, error.message)
  return response.status(503).json({
    error: {
      code: 'SCHOOL_SETUP_SERVICE_UNAVAILABLE',
      message: 'School setup and member management are temporarily unavailable. Please retry.',
    },
  })
}

async function findProfileByEmail(adminClient, email) {
  return adminClient
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle()
}

function getInviteRedirectTo() {
  if (!process.env.SUPABASE_SITE_URL) return null

  try {
    const inviteUrl = new URL('/', process.env.SUPABASE_SITE_URL)
    if (!['http:', 'https:'].includes(inviteUrl.protocol)) return null
    inviteUrl.searchParams.set('auth', 'invite')
    return inviteUrl.toString()
  } catch {
    return null
  }
}

async function inviteByEmail(adminClient, email) {
  return adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo: getInviteRedirectTo(),
  })
}

router.post('/platform/schools', requireAuthentication, async (request, response) => {
  const name = typeof request.body?.name === 'string' ? request.body.name.trim() : ''
  const slug = typeof request.body?.slug === 'string'
    ? request.body.slug.trim().toLowerCase()
    : ''
  const initialAdminEmail = typeof request.body?.initialAdminEmail === 'string'
    ? request.body.initialAdminEmail.trim().toLowerCase()
    : ''
  const inviteIfNew = request.body?.inviteIfNew

  if (name.length < 1 || name.length > 160) {
    return response.status(400).json({
      error: { code: 'INVALID_SCHOOL_NAME', message: 'School name must be between 1 and 160 characters.' },
    })
  }
  if (slug.length > 80 || !slugPattern.test(slug)) {
    return response.status(400).json({
      error: {
        code: 'INVALID_SCHOOL_SLUG',
        message: 'School slug must use lowercase letters, numbers, and single hyphens.',
      },
    })
  }
  if (initialAdminEmail.length > 254 || !emailPattern.test(initialAdminEmail)) {
    return response.status(400).json({
      error: { code: 'INVALID_EMAIL', message: 'Enter a valid initial administrator email.' },
    })
  }
  if (typeof inviteIfNew !== 'boolean') {
    return response.status(400).json({
      error: {
        code: 'INVALID_INVITE_OPTION',
        message: 'Choose whether to invite the initial administrator when no account exists.',
      },
    })
  }

  const userClient = createUserSupabaseClient(request.accessToken)
  if (!userClient) {
    return response.status(503).json({
      error: { code: 'AUTH_NOT_CONFIGURED', message: 'Supabase Auth is not configured on this server.' },
    })
  }
  const { data: isPlatformAdmin, error: adminCheckError } =
    await userClient.rpc('is_platform_admin')
  if (adminCheckError) {
    return sendSupabaseFailure(response, adminCheckError, 'Platform administrator check')
  }
  if (!isPlatformAdmin) {
    return response.status(403).json({
      error: { code: 'SCHOOL_PROVISIONING_FORBIDDEN', message: 'Only a platform administrator can create a school.' },
    })
  }

  const adminClient = createAdminClient()
  if (!adminClient) {
    return response.status(503).json({
      error: {
        code: 'INVITATIONS_NOT_CONFIGURED',
        message: 'Add SUPABASE_SERVICE_ROLE_KEY to the API server to resolve or invite the initial administrator.',
      },
    })
  }

  const { data: existingSchool, error: schoolLookupError } = await adminClient
    .from('schools')
    .select('id')
    .eq('slug', slug)
    .maybeSingle()
  if (schoolLookupError) {
    return sendSupabaseFailure(response, schoolLookupError, 'School slug lookup')
  }
  if (existingSchool) {
    return response.status(409).json({
      error: { code: 'SCHOOL_SLUG_IN_USE', message: 'That school slug is already in use.' },
    })
  }

  const { data: existingProfile, error: profileError } =
    await findProfileByEmail(adminClient, initialAdminEmail)
  if (profileError) {
    return sendSupabaseFailure(response, profileError, 'Initial administrator lookup')
  }

  let initialAdminUserId = existingProfile?.id
  let invitationSent = false
  if (!initialAdminUserId && !inviteIfNew) {
    return response.status(404).json({
      error: {
        code: 'INITIAL_ADMIN_ACCOUNT_NOT_FOUND',
        message: 'No account uses this email. Choose email invitation to create the initial administrator account.',
      },
    })
  }
  if (initialAdminUserId) {
    const { data: accountData, error: accountError } =
      await adminClient.auth.admin.getUserById(initialAdminUserId)
    if (accountError) {
      return sendSupabaseFailure(response, accountError, 'Initial administrator verification')
    }
    if (!accountData?.user?.email_confirmed_at) {
      return response.status(409).json({
        error: {
          code: 'INITIAL_ADMIN_EMAIL_UNCONFIRMED',
          message: 'The existing account must confirm its email before becoming the initial administrator.',
        },
      })
    }
  }
  if (!initialAdminUserId) {
    const redirectTo = getInviteRedirectTo()
    if (!redirectTo) {
      return response.status(503).json({
        error: {
          code: 'INVITE_REDIRECT_NOT_CONFIGURED',
          message: 'Set SUPABASE_SITE_URL to a valid HTTP or HTTPS web origin on the API server before sending invitations.',
        },
      })
    }
    const { data: inviteData, error: inviteError } =
      await inviteByEmail(adminClient, initialAdminEmail)
    if (inviteError) {
      return sendSupabaseFailure(response, inviteError, 'Initial administrator invitation')
    }
    initialAdminUserId = inviteData?.user?.id
    invitationSent = true
    if (!initialAdminUserId) {
      return response.status(502).json({
        error: {
          code: 'INITIAL_ADMIN_INVITATION_MISSING',
          message: 'Supabase accepted the invitation but did not return the account ID.',
        },
      })
    }
  }

  const { data: schoolId, error: createError } = await userClient.rpc('create_school', {
    p_name: name,
    p_slug: slug,
    p_initial_admin_user_id: initialAdminUserId,
  })
  if (createError) {
    console.error('School provisioning failed:', createError.message)
    return response.status(invitationSent ? 502 : 400).json({
      error: {
        code: invitationSent ? 'INVITED_SCHOOL_CREATION_FAILED' : 'SCHOOL_CREATION_FAILED',
        message: invitationSent
          ? 'The invitation was sent, but school creation failed. Check the slug and retry or contact support.'
          : createError.message,
      },
    })
  }

  return response.status(201).json({
    school: { id: schoolId, name, slug },
    initialAdminEmail,
    invitationSent,
  })
})

router.post(
  '/schools/:schoolId/members',
  requireAuthentication,
  async (request, response) => {
    const { schoolId } = request.params
    const email = typeof request.body?.email === 'string'
      ? request.body.email.trim().toLowerCase()
      : ''
    const roleKey = typeof request.body?.roleKey === 'string'
      ? request.body.roleKey.trim()
      : ''
    const invite = request.body?.invite

    if (!uuidPattern.test(schoolId)) {
      return response.status(400).json({
        error: { code: 'INVALID_SCHOOL_ID', message: 'A valid school ID is required.' },
      })
    }

    if (email.length > 254 || !emailPattern.test(email)) {
      return response.status(400).json({
        error: { code: 'INVALID_EMAIL', message: 'Enter a valid email address.' },
      })
    }

    if (!roleKeyPattern.test(roleKey)) {
      return response.status(400).json({
        error: { code: 'INVALID_ROLE', message: 'Select a valid school role.' },
      })
    }

    if (typeof invite !== 'boolean') {
      return response.status(400).json({
        error: { code: 'INVALID_INVITE_OPTION', message: 'Choose whether to send an email invitation.' },
      })
    }

    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: {
          code: 'AUTH_NOT_CONFIGURED',
          message: 'Supabase Auth is not configured on this server.',
        },
      })
    }

    const { data: canManageMembers, error: permissionError } = await userClient.rpc(
      'has_school_permission',
      { p_school_id: schoolId, p_permission_key: 'members.manage' },
    )
    if (permissionError) {
      return sendSupabaseFailure(response, permissionError, 'School member permission check')
    }
    if (!canManageMembers) {
      return response.status(403).json({
        error: {
          code: 'MEMBER_MANAGEMENT_FORBIDDEN',
          message: 'You do not have permission to manage this school’s members.',
        },
      })
    }

    const { data: role, error: roleError } = await userClient
      .from('roles')
      .select('key')
      .eq('school_id', schoolId)
      .eq('key', roleKey)
      .maybeSingle()
    if (roleError) {
      return sendSupabaseFailure(response, roleError, 'School role lookup')
    }
    if (!role) {
      return response.status(400).json({
        error: { code: 'SCHOOL_ROLE_NOT_FOUND', message: 'The selected role is not available for this school.' },
      })
    }

    if (roleKey === 'school_admin') {
      const { data: canManageSchool, error: schoolPermissionError } =
        await userClient.rpc('has_school_permission', {
          p_school_id: schoolId,
          p_permission_key: 'school.manage',
        })
      if (schoolPermissionError) {
        return sendSupabaseFailure(response, schoolPermissionError, 'School administrator permission check')
      }
      if (!canManageSchool) {
        return response.status(403).json({
          error: {
            code: 'SCHOOL_ADMIN_ASSIGNMENT_FORBIDDEN',
            message: 'Only a school administrator can assign the school administrator role.',
          },
        })
      }
    }

    const adminClient = createAdminClient()
    if (!adminClient) {
      return response.status(503).json({
        error: {
          code: 'INVITATIONS_NOT_CONFIGURED',
          message: 'Add SUPABASE_SERVICE_ROLE_KEY to the API server to look up or invite school users.',
        },
      })
    }

    const { data: existingProfile, error: profileError } =
      await findProfileByEmail(adminClient, email)
    if (profileError) {
      return sendSupabaseFailure(response, profileError, 'School user lookup')
    }

    let userId = existingProfile?.id
    let invitationSent = false

    if (!userId && !invite) {
      return response.status(404).json({
        error: {
          code: 'ACCOUNT_NOT_FOUND',
          message: 'No existing account uses this email. Choose email invitation to create one.',
        },
      })
    }

    if (userId) {
      const { data: accountData, error: accountError } =
        await adminClient.auth.admin.getUserById(userId)
      if (accountError) {
        return sendSupabaseFailure(response, accountError, 'School user verification')
      }
      if (!accountData?.user?.email_confirmed_at) {
        return response.status(409).json({
          error: {
            code: 'ACCOUNT_EMAIL_UNCONFIRMED',
            message: 'This account must confirm its email before it can be added as an active school member.',
          },
        })
      }
    }

    if (!userId) {
      if (!getInviteRedirectTo()) {
        return response.status(503).json({
          error: {
            code: 'INVITE_REDIRECT_NOT_CONFIGURED',
            message: 'Set SUPABASE_SITE_URL to a valid HTTP or HTTPS web origin on the API server before sending invitations.',
          },
        })
      }
      const { data: inviteData, error: inviteError } =
        await inviteByEmail(adminClient, email)
      if (inviteError) {
        return sendSupabaseFailure(response, inviteError, 'School user invitation')
      }
      userId = inviteData?.user?.id
      invitationSent = true
      if (!userId) {
        return response.status(502).json({
          error: {
            code: 'INVITATION_ACCOUNT_MISSING',
            message: 'Supabase accepted the invitation but did not return the new account ID.',
          },
        })
      }
    }

    const { error: assignmentError } = await userClient.rpc('assign_school_member', {
      p_school_id: schoolId,
      p_user_id: userId,
      p_role_key: roleKey,
      p_status: invitationSent ? 'invited' : 'active',
    })
    if (assignmentError) {
      console.error('School member assignment failed:', assignmentError.message)
      return response.status(invitationSent ? 502 : 400).json({
        error: {
          code: invitationSent ? 'INVITED_MEMBER_ASSIGNMENT_FAILED' : 'MEMBER_ASSIGNMENT_FAILED',
          message: invitationSent
            ? 'The invitation was sent, but school membership could not be assigned. Retry or contact support.'
            : assignmentError.message,
        },
      })
    }

    return response.status(201).json({
      member: {
        userId,
        email,
        roleKey,
        status: invitationSent ? 'invited' : 'active',
      },
      invitationSent,
    })
  },
)

router.post(
  '/schools/:schoolId/portal-invitations',
  requireAuthentication,
  async (request, response) => {
    const { schoolId } = request.params
    const email = typeof request.body?.email === 'string'
      ? request.body.email.trim().toLowerCase()
      : ''
    const linkType = request.body?.linkType
    const targetId = request.body?.targetId
    if (!uuidPattern.test(schoolId) || !uuidPattern.test(targetId || '')) {
      return response.status(400).json({
        error: { code: 'INVALID_PORTAL_TARGET', message: 'Valid school and learner or guardian IDs are required.' },
      })
    }
    if (email.length > 254 || !emailPattern.test(email)) {
      return response.status(400).json({
        error: { code: 'INVALID_EMAIL', message: 'Enter a valid portal account email address.' },
      })
    }
    if (linkType !== 'learner' && linkType !== 'guardian') {
      return response.status(400).json({
        error: { code: 'INVALID_PORTAL_LINK_TYPE', message: 'Choose a learner or guardian account.' },
      })
    }

    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: { code: 'AUTH_NOT_CONFIGURED', message: 'Supabase Auth is not configured on this server.' },
      })
    }
    const { data: canManageSchool, error: schoolPermissionError } =
      await userClient.rpc('has_school_permission', {
        p_school_id: schoolId,
        p_permission_key: 'school.manage',
      })
    if (schoolPermissionError) {
      return sendSupabaseFailure(response, schoolPermissionError, 'Portal invitation permission check')
    }
    const { data: canManagePortals, error: portalPermissionError } =
      await userClient.rpc('has_school_permission', {
        p_school_id: schoolId,
        p_permission_key: 'portals.manage',
      })
    if (portalPermissionError) {
      return sendSupabaseFailure(response, portalPermissionError, 'Portal invitation permission check')
    }
    if (!canManageSchool && !canManagePortals) {
      return response.status(403).json({
        error: { code: 'PORTAL_INVITATION_FORBIDDEN', message: 'Portal management permission is required.' },
      })
    }

    const adminClient = createAdminClient()
    if (!adminClient) {
      return response.status(503).json({
        error: {
          code: 'INVITATIONS_NOT_CONFIGURED',
          message: 'Add SUPABASE_SERVICE_ROLE_KEY to the API server to look up or invite portal users.',
        },
      })
    }
    const { data: existingProfile, error: profileError } =
      await findProfileByEmail(adminClient, email)
    if (profileError) {
      return sendSupabaseFailure(response, profileError, 'Portal account lookup')
    }

    let userId = existingProfile?.id
    let invitationSent = false
    if (userId) {
      const { data: accountData, error: accountError } =
        await adminClient.auth.admin.getUserById(userId)
      if (accountError) {
        return sendSupabaseFailure(response, accountError, 'Portal account verification')
      }
      if (!accountData?.user?.email_confirmed_at) {
        return response.status(409).json({
          error: {
            code: 'PORTAL_ACCOUNT_EMAIL_UNCONFIRMED',
            message: 'This account must accept its existing invitation and confirm its email before portal access can be linked.',
          },
        })
      }
    }
    if (!userId) {
      if (!getInviteRedirectTo()) {
        return response.status(503).json({
          error: {
            code: 'INVITE_REDIRECT_NOT_CONFIGURED',
            message: 'Set SUPABASE_SITE_URL to a valid HTTP or HTTPS web origin on the API server before sending invitations.',
          },
        })
      }
      const { data: inviteData, error: inviteError } = await inviteByEmail(adminClient, email)
      if (inviteError) {
        return sendSupabaseFailure(response, inviteError, 'Portal user invitation')
      }
      userId = inviteData?.user?.id
      invitationSent = true
      if (!userId) {
        return response.status(502).json({
          error: {
            code: 'PORTAL_INVITATION_ACCOUNT_MISSING',
            message: 'Supabase accepted the invitation but did not return the account ID.',
          },
        })
      }
    }

    const { error: linkError } = await userClient.rpc('link_portal_user', {
      p_school_id: schoolId,
      p_user_id: userId,
      p_link_type: linkType,
      p_student_id: linkType === 'learner' ? targetId : null,
      p_guardian_id: linkType === 'guardian' ? targetId : null,
    })
    if (linkError) {
      if (invitationSent) {
        console.error('Invited portal account linking failed:', linkError.message)
        return response.status(502).json({
          error: {
            code: 'PORTAL_INVITATION_LINK_FAILED',
            message: 'The invitation was sent, but portal linking failed. Retry linking the invited account.',
          },
        })
      }
      if (linkError.code === '42501') {
        return response.status(403).json({
          error: { code: 'PORTAL_INVITATION_FORBIDDEN', message: linkError.message },
        })
      }
      return response.status(409).json({
        error: { code: 'PORTAL_LINK_FAILED', message: linkError.message },
      })
    }

    return response.status(invitationSent ? 201 : 200).json({
      portalUser: { userId, email, linkType, targetId },
      invitationSent,
    })
  },
)

router.patch(
  '/schools/:schoolId/members/:userId/status',
  requireAuthentication,
  async (request, response) => {
    const { schoolId, userId } = request.params
    const status = request.body?.status

    if (!uuidPattern.test(schoolId) || !uuidPattern.test(userId)) {
      return response.status(400).json({
        error: { code: 'INVALID_MEMBER', message: 'Valid school and member IDs are required.' },
      })
    }
    if (status !== 'active' && status !== 'suspended') {
      return response.status(400).json({
        error: { code: 'INVALID_MEMBER_STATUS', message: 'Choose active or suspended status.' },
      })
    }

    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: {
          code: 'AUTH_NOT_CONFIGURED',
          message: 'Supabase Auth is not configured on this server.',
        },
      })
    }

    const { error } = await userClient.rpc('set_school_member_status', {
      p_school_id: schoolId,
      p_user_id: userId,
      p_status: status,
    })
    if (error) {
      if (error.code === '42501') {
        return response.status(403).json({
          error: { code: 'MEMBER_MANAGEMENT_FORBIDDEN', message: error.message },
        })
      }
      if (error.code === 'P0002') {
        return response.status(404).json({
          error: { code: 'SCHOOL_MEMBER_NOT_FOUND', message: error.message },
        })
      }
      if (error.code === '23514') {
        return response.status(409).json({
          error: { code: 'LAST_SCHOOL_ADMIN', message: error.message },
        })
      }
      return sendSupabaseFailure(response, error, 'School member status update')
    }

    return response.json({ member: { userId, status } })
  },
)

router.post(
  '/platform/schools/:schoolId/suspend',
  requireAuthentication,
  async (request, response) => {
    const { schoolId } = request.params
    const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
    if (!uuidPattern.test(schoolId)) {
      return response.status(400).json({
        error: { code: 'INVALID_SCHOOL_ID', message: 'A valid school ID is required.' },
      })
    }
    if (reason.length < 1 || reason.length > 2000) {
      return response.status(400).json({
        error: { code: 'INVALID_REASON', message: 'A termination reason is required.' },
      })
    }
    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: { code: 'AUTH_NOT_CONFIGURED', message: 'Supabase Auth is not configured.' },
      })
    }
    const { error } = await userClient.rpc('suspend_school', {
      p_school_id: schoolId,
      p_reason: reason,
    })
    if (error) {
      if (error.code === '42501') {
        return response.status(403).json({
          error: { code: 'PLATFORM_ADMIN_REQUIRED', message: error.message },
        })
      }
      if (error.code === 'P0002') {
        return response.status(404).json({
          error: { code: 'SCHOOL_NOT_FOUND', message: error.message },
        })
      }
      return sendSupabaseFailure(response, error, 'School suspension')
    }
    return response.json({ status: 'terminated' })
  },
)

router.post(
  '/platform/schools/:schoolId/reactivate',
  requireAuthentication,
  async (request, response) => {
    const { schoolId } = request.params
    const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
    if (!uuidPattern.test(schoolId)) {
      return response.status(400).json({
        error: { code: 'INVALID_SCHOOL_ID', message: 'A valid school ID is required.' },
      })
    }
    if (reason.length < 1 || reason.length > 2000) {
      return response.status(400).json({
        error: { code: 'INVALID_REASON', message: 'A reactivation reason is required.' },
      })
    }
    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: { code: 'AUTH_NOT_CONFIGURED', message: 'Supabase Auth is not configured.' },
      })
    }
    const { error } = await userClient.rpc('reactivate_school', {
      p_school_id: schoolId,
      p_reason: reason,
    })
    if (error) {
      if (error.code === '42501') {
        return response.status(403).json({
          error: { code: 'PLATFORM_ADMIN_REQUIRED', message: error.message },
        })
      }
      if (error.code === 'P0002') {
        return response.status(404).json({
          error: { code: 'SCHOOL_NOT_FOUND', message: error.message },
        })
      }
      return sendSupabaseFailure(response, error, 'School reactivation')
    }
    return response.json({ status: 'active' })
  },
)

router.delete(
  '/platform/schools/:schoolId',
  requireAuthentication,
  async (request, response) => {
    const { schoolId } = request.params
    const confirmationName = typeof request.body?.confirmationName === 'string'
      ? request.body.confirmationName
      : ''
    const reason = typeof request.body?.reason === 'string'
      ? request.body.reason.trim()
      : ''
    if (!uuidPattern.test(schoolId)) {
      return response.status(400).json({
        error: { code: 'INVALID_SCHOOL_ID', message: 'A valid school ID is required.' },
      })
    }
    if (reason.length < 1 || reason.length > 2000) {
      return response.status(400).json({
        error: { code: 'INVALID_REASON', message: 'A permanent deletion reason is required.' },
      })
    }
    const userClient = createUserSupabaseClient(request.accessToken)
    if (!userClient) {
      return response.status(503).json({
        error: { code: 'AUTH_NOT_CONFIGURED', message: 'Supabase Auth is not configured.' },
      })
    }
    const { error } = await userClient.rpc('purge_school', {
      p_school_id: schoolId,
      p_confirmation_name: confirmationName,
      p_reason: reason,
    })
    if (error) {
      if (error.code === '42501') {
        return response.status(403).json({
          error: { code: 'PLATFORM_ADMIN_REQUIRED', message: error.message },
        })
      }
      if (error.code === 'P0002') {
        return response.status(404).json({
          error: { code: 'SCHOOL_NOT_FOUND', message: error.message },
        })
      }
      if (error.code === '22023' || error.code === 'P0001') {
        return response.status(409).json({
          error: { code: 'SCHOOL_PURGE_CONFIRMATION_REQUIRED', message: error.message },
        })
      }
      return sendSupabaseFailure(response, error, 'School permanent purge')
    }
    return response.json({ deleted: true })
  },
)

export default router
