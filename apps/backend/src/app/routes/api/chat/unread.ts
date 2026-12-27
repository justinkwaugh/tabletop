import { FastifyInstance } from 'fastify'

export default async function (fastify: FastifyInstance) {
    fastify.get(
        '/unread',
        {
            onRequest: fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleUser], {
                relation: 'and'
            })
        },
        async function (request) {
            if (!request.user) {
                throw Error('No user found for unread chat request')
            }
            return {
                status: 'ok',
                payload: await fastify.chatService.getUnreadChatSummary(request.user)
            }
        }
    )
}
