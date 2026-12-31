import type { TitleResolver } from '../../lib/titleDefinition.js'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { Type, type Static } from 'typebox'
import { GameClientCapability, MAX_PLAN_LENGTH } from '@tabletop/common'
import { publishedUiSupports } from '../../lib/publishedUi.js'

const MAX_KEPT_ACTIONS = 400

const idsUpTo = (maxItems: number) => Type.Array(Type.String({ maxLength: 64 }), { maxItems })

type UndoRequest = Static<typeof UndoRequest>
const UndoRequest = Type.Object({
    gameId: Type.String(),
    actionId: Type.String(),
    undoneStepIds: Type.Optional(idsUpTo(MAX_PLAN_LENGTH)),
    asAdmin: Type.Optional(Type.Boolean())
})

type KeepingUndoRequest = Static<typeof KeepingUndoRequest>
const KeepingUndoRequest = Type.Object({
    ...UndoRequest.properties,
    keptActionIds: idsUpTo(MAX_KEPT_ACTIONS)
})

export default async function (title: TitleResolver, fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyUser], { relation: 'and' })

    const undo = async (
        request: FastifyRequest,
        body: UndoRequest & Partial<KeepingUndoRequest>
    ) => {
        const definition = title(request)
        if (!request.user) {
            throw Error('No user found for create request')
        }
        const { gameId, actionId, undoneStepIds, keptActionIds, asAdmin } = body
        const representation = await fastify.gameService.undoAction({
            user: request.user,
            definition,
            gameId,
            actionId,
            undoneStepIds,
            keptActionIds,
            asAdmin,
            capturesReplay: await publishedUiSupports(
                fastify,
                definition.info.id,
                GameClientCapability.Replay
            )
        })

        return {
            status: 'ok',
            payload: representation
        }
    }

    fastify.post<{ Body: UndoRequest }>(
        '/undo',
        { config: { requestTiming: true }, schema: { body: UndoRequest }, onRequest },
        async (request) => undo(request, request.body)
    )

    // Apart from the other, for a server from before it would undo what has to stay as well.
    fastify.post<{ Body: KeepingUndoRequest }>(
        '/undo/keeping',
        { config: { requestTiming: true }, schema: { body: KeepingUndoRequest }, onRequest },
        async (request) => undo(request, request.body)
    )
}
