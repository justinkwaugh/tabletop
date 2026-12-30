import type { FastifyInstance } from 'fastify'
import { PlayPlansTask } from '@tabletop/backend-services'

export default async function (fastify: FastifyInstance) {
    fastify.post<{ Body: PlayPlansTask }>(
        '/playPlans',
        { schema: { body: PlayPlansTask } },
        async (request) => {
            await fastify.gameService.playDuePlans(request.body)
            return { status: 'ok' }
        }
    )
}
