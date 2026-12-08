import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import type { ReplayEdit, User } from '@tabletop/common'

type ParamsType = Static<typeof ParamsType>
const ParamsType = Type.Object({ gameId: Type.String() })

type DismissRequest = Static<typeof DismissRequest>
const DismissRequest = Type.Object(
    {
        actionId: Type.String(),
        expectedRevision: Type.Integer({ minimum: 0 }),
        trimBeforeIndex: Type.Optional(Type.Integer({ minimum: 0 }))
    },
    { additionalProperties: false }
)

type ClearRequest = Static<typeof ClearRequest>
const ClearRequest = Type.Object(
    { expectedRevision: Type.Integer({ minimum: 0 }) },
    { additionalProperties: false }
)

export default async function (fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleUser], {
        relation: 'and'
    })
    const edited = async (
        request: { user?: User; params: ParamsType },
        expectedRevision: number,
        edit: ReplayEdit
    ) => {
        if (!request.user) {
            throw Error('No user found for editing a replay queue')
        }
        const { replayUpdate, conflict } = await fastify.gameService.editPlayerReplay({
            user: request.user,
            gameId: request.params.gameId,
            expectedRevision,
            edit
        })
        return {
            status: 'ok',
            payload: conflict ? { replayUpdate, conflict } : { replayUpdate }
        }
    }

    fastify.post<{ Params: ParamsType; Body: DismissRequest }>(
        '/:gameId/replay/dismiss',
        { schema: { params: ParamsType, body: DismissRequest }, onRequest },
        async function (request) {
            const { expectedRevision, ...dismissal } = request.body
            return edited(request, expectedRevision, { kind: 'dismiss', ...dismissal })
        }
    )

    fastify.post<{ Params: ParamsType; Body: ClearRequest }>(
        '/:gameId/replay/clear',
        { schema: { params: ParamsType, body: ClearRequest }, onRequest },
        async function (request) {
            return edited(request, request.body.expectedRevision, { kind: 'clear' })
        }
    )
}
