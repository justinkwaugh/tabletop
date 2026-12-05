import { createHash } from 'node:crypto'
import {
    assertExists,
    LOBBY_PAGE_PATHS,
    LOBBY_PAGE_SIZE,
    LobbyPageQuery,
    lobbyQueryFilter,
    type LobbyScope,
    type PagedLobbyList
} from '@tabletop/common'
import type { ActivityRevision, LobbyRead } from '@tabletop/backend-services'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import Type, { type Static } from 'typebox'

const ETAG_FORMAT = 'lobby1'

const SiteParams = Type.Object({}, { additionalProperties: false })
const SeriesParams = Type.Object({ seriesId: Type.String({ minLength: 1, maxLength: 128 }) })
type LobbyParams = { seriesId?: Static<typeof SeriesParams>['seriesId'] }

type LobbyResponse = 'summary' | PagedLobbyList

const REVISION_PARTS: Record<LobbyResponse, (revision: ActivityRevision) => number[]> = {
    summary: ({ open, inProgressSet, finished }) => [open, inProgressSet, finished],
    inProgress: ({ inProgress }) => [inProgress],
    finished: ({ finished }) => [finished]
}

export default async function (fastify: FastifyInstance) {
    const onRequest = fastify.auth([fastify.verifyActiveUser, fastify.verifyRoleUser], {
        relation: 'and'
    })

    // The revision and time difference version are read before any list, so a change racing this
    // request can only pair newer content with an older tag, which the next request replaces.
    async function respond(
        request: FastifyRequest,
        reply: FastifyReply,
        scope: LobbyScope,
        response: LobbyResponse,
        produce: (read: LobbyRead) => Promise<unknown>
    ) {
        assertExists(request.user)
        const titleIds = fastify.gameService.getLobbyTitleIds(scope, request.user.roles)
        if (titleIds.length === 0) return reply.code(404).send()

        const [revision, offsets] = await Promise.all([
            fastify.gameService.getLobbyRevision(scope),
            response === 'finished' ? 'none' : fastify.timeDifferences.version()
        ])
        const etag = `W/"${[
            ETAG_FORMAT,
            response,
            titlesDigest(titleIds),
            revision.build,
            ...REVISION_PARTS[response](revision),
            offsets
        ].join(':')}"`
        void reply.header('ETag', etag)
        void reply.header('Cache-Control', 'private, no-cache')
        if (request.headers['if-none-match'] === etag) return reply.code(304).send()

        return { status: 'ok', payload: await produce({ scope, titleIds, build: revision.build }) }
    }

    async function summary(request: FastifyRequest<{ Params: LobbyParams }>, reply: FastifyReply) {
        const scope = lobbyScope(request.params)
        return respond(request, reply, scope, 'summary', async (read) => {
            const summary = await fastify.gameService.getLobbySummary(read)
            const timeOffsets = await fastify.timeDifferences.offsetsFor(summary.open)
            return { summary, timeOffsets }
        })
    }

    function page(list: PagedLobbyList) {
        return async (
            request: FastifyRequest<{ Params: LobbyParams; Querystring: LobbyPageQuery }>,
            reply: FastifyReply
        ) => {
            const scope = lobbyScope(request.params)
            return respond(request, reply, scope, list, async (read) => {
                const { after, limit = LOBBY_PAGE_SIZE } = request.query
                const page = await fastify.gameService.getLobbyPage(read, {
                    list,
                    filter: lobbyQueryFilter(request.query),
                    ...(after ? { after } : {}),
                    limit
                })
                if (list === 'finished') return { page }
                const timeOffsets = await fastify.timeDifferences.offsetsFor(page.games)
                return { page, timeOffsets }
            })
        }
    }

    for (const [prefix, params] of [
        ['/lobby/site', SiteParams],
        ['/lobby/series/:seriesId', SeriesParams]
    ] as const) {
        fastify.get<{ Params: LobbyParams }>(
            `${prefix}/summary`,
            { onRequest, schema: { params } },
            summary
        )
        for (const list of ['inProgress', 'finished'] as const) {
            fastify.get<{ Params: LobbyParams; Querystring: LobbyPageQuery }>(
                `${prefix}/${LOBBY_PAGE_PATHS[list]}`,
                { onRequest, schema: { params, querystring: LobbyPageQuery } },
                page(list)
            )
        }
    }
}

function lobbyScope({ seriesId }: LobbyParams): LobbyScope {
    return seriesId === undefined ? { kind: 'site' } : { kind: 'series', seriesId }
}

function titlesDigest(titleIds: readonly string[]): string {
    return createHash('sha256')
        .update([...titleIds].sort().join(','))
        .digest('base64url')
        .slice(0, 16)
}
