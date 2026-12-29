import type { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { PlannedStepsRequest } from '@tabletop/common'
import type { TitleResolver } from '../../lib/titleDefinition.js'
import { plannedSteps } from '../../lib/plannedSteps.js'

type PlayPlanRequest = Static<typeof PlayPlanRequest>
const PlayPlanRequest = Type.Object({ gameId: Type.String() }, { additionalProperties: false })

type EditPlanRequest = Static<typeof EditPlanRequest>
const EditPlanRequest = Type.Object(
    {
        gameId: Type.String(),
        expectedRevision: Type.Integer({ minimum: 0 }),
        steps: PlannedStepsRequest
    },
    { additionalProperties: false }
)

export default async function (title: TitleResolver, fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleUser], {
        relation: 'and'
    })

    fastify.post<{ Body: EditPlanRequest }>(
        '/plan',
        { config: { requestTiming: true }, schema: { body: EditPlanRequest }, onRequest },
        async function (request) {
            if (!request.user) throw Error('No user found for editing a plan')
            const { gameId, expectedRevision, steps } = request.body
            const payload = await fastify.gameService.editPlan({
                definition: title(request),
                user: request.user,
                gameId,
                expectedRevision,
                steps: plannedSteps(steps)
            })
            return { status: 'ok', payload }
        }
    )

    fastify.post<{ Body: PlayPlanRequest }>(
        '/plan/play',
        { config: { requestTiming: true }, schema: { body: PlayPlanRequest }, onRequest },
        async function (request) {
            if (!request.user) throw Error('No user found for playing a plan')
            await fastify.gameService.playOwnPlan({
                definition: title(request),
                user: request.user,
                gameId: request.body.gameId
            })
            return { status: 'ok', payload: {} }
        }
    )
}
