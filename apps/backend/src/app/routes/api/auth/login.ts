import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { authSession } from '../../../lib/session.js'
import { passwordAuthenticationBudget } from '../../../lib/operationBudget.js'

type LoginRequest = Static<typeof LoginRequest>
const LoginRequest = Type.Object({
    username: Type.String(),
    password: Type.String()
})

export default async function (fastify: FastifyInstance) {
    const consumePasswordAttempt = passwordAuthenticationBudget(fastify)

    fastify.post<{ Body: LoginRequest }>(
        '/login',
        {
            config: { rateLimit: { max: 50, timeWindow: '1 minute' } },
            schema: { body: LoginRequest }
        },
        async function (request, reply) {
            const { username, password } = request.body
            const login = await fastify.userService.findPasswordLogin(username)
            await consumePasswordAttempt(
                request,
                reply,
                login.account ? { accountId: login.account.id } : { unknownLogin: username }
            )
            const user = await login.verifyPassword(password)
            if (!user) {
                await reply.code(401).send()
                return
            }
            await authSession({
                session: request.session,
                user,
                proof: 'authentication-method',
                sessions: fastify.sessionService
            })
            request.log.info({ userId: user.id }, 'Password login succeeded')

            return { status: 'ok', payload: { user } }
        }
    )
}
