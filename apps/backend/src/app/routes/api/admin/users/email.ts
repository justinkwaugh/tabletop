import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { ADMINISTRATOR_MESSAGE_MAX_LENGTH } from '@tabletop/common'

type AccountParams = Static<typeof AccountParams>
const AccountParams = Type.Object({ userId: Type.String() }, { additionalProperties: false })

type MessageRequest = Static<typeof MessageRequest>
const MessageRequest = Type.Object(
    {
        message: Type.String({
            minLength: 1,
            maxLength: ADMINISTRATOR_MESSAGE_MAX_LENGTH,
            pattern: '\\S'
        }),
        gameId: Type.Optional(Type.String({ minLength: 1 }))
    },
    { additionalProperties: false }
)

export default async function (fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleAdmin], {
        relation: 'and'
    })

    fastify.post<{ Params: AccountParams; Body: MessageRequest }>(
        '/:userId/email',
        { schema: { params: AccountParams, body: MessageRequest }, onRequest },
        async function (request) {
            const { userId } = request.params
            const { message, gameId } = request.body
            await fastify.administratorMessages.send({
                userId,
                message,
                ...(gameId ? { gameId } : {})
            })
            request.log.info(
                { adminId: request.user?.id, userId, gameId },
                'Administrator emailed an account'
            )
            return { status: 'ok' }
        }
    )
}
