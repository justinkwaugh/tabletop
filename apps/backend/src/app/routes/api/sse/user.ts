import {
    GLOBAL_TOPIC,
    NotificationListener,
    SSEAuthorizationTokenData,
    TokenType,
    userTopic
} from '@tabletop/backend-services'
import { FastifyInstance } from 'fastify'
import { Type, Static } from 'typebox'
import { nanoid } from 'nanoid'

type ParamsType = Static<typeof ParamsType>
const ParamsType = Type.Object({
    token: Type.String()
})

export default async function (fastify: FastifyInstance) {
    fastify.get<{ Params: ParamsType }>(
        '/user/:token',
        { schema: { params: ParamsType } },
        async function (request, reply) {
            const { token } = request.params

            const tokenData = await fastify.tokenService.getData<SSEAuthorizationTokenData>({
                token,
                expectedType: TokenType.SSEAuthorization
            })

            if (!tokenData) {
                await reply.code(401).send()
                return
            }

            const user = await fastify.userService.getUser(tokenData.userId)
            if (!user || user.status !== 'active') {
                await reply.code(401).send()
                return
            }

            let counter = 0

            reply.sse({ id: String(counter++), data: 'hello' })

            const listener: NotificationListener = {
                id: nanoid(),
                onMessage: async ({ message }) => {
                    console.log('message', message)
                    try {
                        reply.sse({ id: String(counter++), data: message })
                    } catch (e) {
                        console.log('Error sending user SSE', e)
                    }
                }
            }

            await fastify.notificationService.addTopicListener({
                listener,
                topic: userTopic(user.id)
            })

            await fastify.notificationService.addTopicListener({ listener, topic: GLOBAL_TOPIC })

            request.raw.on('close', async () => {
                await fastify.notificationService.removeTopicListener({ listenerId: listener.id })
            })

            await fastify.tokenService.invalidateToken(token)
        }
    )
}
