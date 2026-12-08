import { FastifyInstance } from 'fastify'
import { setTimeout as delay } from 'node:timers/promises'
import { EnvService } from '@tabletop/backend-services'
import { GameClientCapability } from '@tabletop/common'
import { publishedUiSupports } from '../../../lib/publishedUi.js'
import { Type, type Static } from 'typebox'
import { countTiming, measure } from '@tabletop/backend-services/diagnostics'

type ParamsType = Static<typeof ParamsType>
const ParamsType = Type.Object({
    gameId: Type.String()
})

type QueryType = Static<typeof QueryType>
const QueryType = Type.Object({
    view: Type.Optional(Type.Literal('host')),
    includeActions: Type.Optional(Type.Boolean())
})

export default async function (fastify: FastifyInstance) {
    fastify.get<{ Params: ParamsType; Querystring: QueryType }>(
        '/get/:gameId',
        {
            config: { requestTiming: true },
            schema: { params: ParamsType, querystring: QueryType },
            onRequest: fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleUser], {
                relation: 'and'
            })
        },
        async function (request, reply) {
            if (!request.user) {
                throw Error('No user found for token request')
            }

            const { gameId } = request.params
            const hostView = request.query.view === 'host'
            const includeActions = request.query.includeActions !== false
            if (hostView && !fastify.gameService.canAccessHostView(request.user)) {
                await reply.code(403).send()
                return
            }

            const user = request.user
            const publishedUiSupportsReplay = (titleId: string) =>
                publishedUiSupports(fastify, titleId, GameClientCapability.Replay)
            const gameEtag = await measure('game.load.etag', () =>
                fastify.gameService.getGameEtagForUser({
                    gameId,
                    hostView,
                    publishedUiSupportsReplay,
                    user
                })
            )

            if (gameEtag === undefined) {
                await reply.code(404).send()
                return
            }

            const historyDelay = Number(process.env.LOCAL_GAME_HISTORY_DELAY_MS ?? 0)
            if (includeActions && EnvService.isLocal() && historyDelay > 0) {
                await delay(historyDelay)
            }

            const responseEtag = `W/"${gameEtag}${includeActions ? ':full' : ':state-only'}"`
            const validator = request.headers['if-none-match']
            const validatorMatches = validator === responseEtag
            const validatorStatus =
                validator === undefined ? 'missing' : validatorMatches ? 'matched' : 'mismatched'
            countTiming(`game.load.validator.${validatorStatus}`)
            void reply.header('ETag', responseEtag)
            void reply.header('Cache-Control', 'private, no-cache')
            if (validatorMatches) {
                await reply.code(304).send()
                return
            }

            const representation = await measure('game.load.representation', () =>
                fastify.gameService.getGameForUser({
                    gameId,
                    hostView,
                    user,
                    includeActions,
                    publishedUiSupportsReplay
                })
            )

            if (representation === undefined) {
                await reply.code(404).send()
                return
            }

            return {
                status: 'ok',
                payload: representation
            }
        }
    )
}
