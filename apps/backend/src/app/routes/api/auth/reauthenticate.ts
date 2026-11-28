import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { passwordAuthenticationBudget } from '../../../lib/operationBudget.js'
import {
    ReauthenticationFailedError,
    reauthenticatedResponse
} from '../../../lib/reauthentication.js'

type PasswordReauthenticationRequest = Static<typeof PasswordReauthenticationRequest>
const PasswordReauthenticationRequest = Type.Object(
    { password: Type.String() },
    { additionalProperties: false }
)

export default async function (fastify: FastifyInstance) {
    const consumePasswordAttempt = passwordAuthenticationBudget(fastify)

    fastify.post<{ Body: PasswordReauthenticationRequest }>(
        '/reauthenticate',
        {
            config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
            schema: { body: PasswordReauthenticationRequest },
            onRequest: fastify.auth([fastify.verifyUser], { relation: 'and' })
        },
        async function (request, reply) {
            const user = request.user
            if (!user) {
                throw new ReauthenticationFailedError()
            }
            await consumePasswordAttempt(request, reply, { accountId: user.id })
            const login = await fastify.userService.findPasswordLoginById(user.id)
            if (!(await login.verifyPassword(request.body.password))) {
                throw new ReauthenticationFailedError()
            }
            return reauthenticatedResponse(fastify, request)
        }
    )
}
