import type { TitleResolver } from '../../lib/titleDefinition.js'
import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { GameClientCapability } from '@tabletop/common'
import { publishedUiSupports } from '../../lib/publishedUi.js'

type UndoVotePreviewRequest = Static<typeof UndoVotePreviewRequest>
// A UI Artifact that does not report the viewed Action's id leaves the host only its index. The
// shapes are open, since closing one lets the validator strip the field the other needs.
const UndoVotePreviewRequest = Type.Union([
    Type.Object({ gameId: Type.String(), targetActionId: Type.String() }),
    Type.Object({ gameId: Type.String(), actionIndex: Type.Integer({ minimum: 0 }) })
])

type UndoVoteOpening = Static<typeof UndoVoteOpening>
const UndoVoteOpening = Type.Object(
    {
        gameId: Type.String(),
        targetActionId: Type.String()
    },
    { additionalProperties: false }
)

type CallRequest = Static<typeof CallRequest>
const CallRequest = Type.Object(
    {
        gameId: Type.String(),
        declaredWinnerId: Type.Optional(Type.String())
    },
    { additionalProperties: false }
)

type VoteReference = Static<typeof VoteReference>
const VoteReference = Type.Object(
    {
        gameId: Type.String(),
        voteId: Type.String()
    },
    { additionalProperties: false }
)

export default async function (title: TitleResolver, fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyUser], { relation: 'and' })

    fastify.post<{ Body: UndoVotePreviewRequest }>(
        '/vote/undo/preview',
        { schema: { body: UndoVotePreviewRequest }, onRequest },
        async function (request) {
            const definition = title(request)
            if (!request.user) {
                throw Error('No user found for undo vote preview')
            }
            const { body } = request
            const target =
                'targetActionId' in body
                    ? { targetActionId: body.targetActionId }
                    : { actionIndex: body.actionIndex }
            const preview = await fastify.gameService.previewUndoVote({
                user: request.user,
                definition,
                gameId: body.gameId,
                ...target
            })
            return { status: 'ok', payload: { preview } }
        }
    )

    fastify.post<{ Body: UndoVoteOpening }>(
        '/vote/undo/open',
        { schema: { body: UndoVoteOpening }, onRequest },
        async function (request) {
            const definition = title(request)
            if (!request.user) {
                throw Error('No user found for opening an undo vote')
            }
            const game = await fastify.gameService.openUndoVote({
                user: request.user,
                definition,
                ...request.body
            })
            return { status: 'ok', payload: { game } }
        }
    )

    fastify.post<{ Body: CallRequest }>(
        '/vote/call',
        { schema: { body: CallRequest }, onRequest },
        async function (request) {
            const definition = title(request)
            if (!request.user) {
                throw Error('No user found for calling a game')
            }
            const publishedUiSupportsCalls = await publishedUiSupports(
                fastify,
                definition.info.id,
                GameClientCapability.CalledGames
            )
            const game = await fastify.gameService.requestCall({
                user: request.user,
                definition,
                publishedUiSupportsCalls,
                ...request.body
            })
            return { status: 'ok', payload: { game } }
        }
    )

    fastify.post<{ Body: VoteReference }>(
        '/vote/approve',
        { schema: { body: VoteReference }, onRequest },
        async function (request) {
            const definition = title(request)
            if (!request.user) {
                throw Error('No user found for approving a vote')
            }
            const game = await fastify.gameService.approveVote({
                user: request.user,
                definition,
                capturesReplay: await publishedUiSupports(
                    fastify,
                    definition.info.id,
                    GameClientCapability.Replay
                ),
                ...request.body
            })
            return { status: 'ok', payload: { game } }
        }
    )

    fastify.post<{ Body: VoteReference }>(
        '/vote/decline',
        { schema: { body: VoteReference }, onRequest },
        async function (request) {
            if (!request.user) {
                throw Error('No user found for declining a vote')
            }
            const game = await fastify.gameService.declineVote({
                user: request.user,
                ...request.body
            })
            return { status: 'ok', payload: { game } }
        }
    )

    fastify.post<{ Body: VoteReference }>(
        '/vote/withdraw',
        { schema: { body: VoteReference }, onRequest },
        async function (request) {
            if (!request.user) {
                throw Error('No user found for withdrawing a vote')
            }
            const game = await fastify.gameService.withdrawVote({
                user: request.user,
                ...request.body
            })
            return { status: 'ok', payload: { game } }
        }
    )
}
