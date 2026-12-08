import fastifyAuth from '@fastify/auth'
import { Role, type User, UserStatus } from '@tabletop/common'
import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import replayRoutes from './replay.js'

const user: User = { id: 'user-1', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
const replayUpdate = { kind: 'cleared', playerId: 'p1', revision: 5 }

async function createServer({ conflict = false } = {}) {
    const server = Fastify()
    await server.register(fastifyAuth)
    Reflect.set(server, 'verifyActiveUser', async (request: { user?: User }) => {
        request.user = user
    })
    Reflect.set(server, 'verifyRoleUser', async () => undefined)
    const editPlayerReplay = vi.fn(async () => ({ replayUpdate, conflict }))
    Reflect.set(server, 'gameService', { editPlayerReplay })
    await server.register(replayRoutes)
    return { server, editPlayerReplay }
}

describe('replay queue routes', () => {
    const servers = new Set<ReturnType<typeof Fastify>>()

    afterEach(async () => {
        await Promise.all([...servers].map((server) => server.close()))
        servers.clear()
    })

    it('dismisses one step for the signed-in user', async () => {
        const { server, editPlayerReplay } = await createServer()
        servers.add(server)

        const response = await server.inject({
            method: 'POST',
            url: '/game-1/replay/dismiss',
            payload: { actionId: 'a1', expectedRevision: 4, trimBeforeIndex: 2 }
        })

        expect(response.json()).toEqual({ status: 'ok', payload: { replayUpdate } })
        expect(editPlayerReplay).toHaveBeenCalledWith({
            user,
            gameId: 'game-1',
            expectedRevision: 4,
            edit: { kind: 'dismiss', actionId: 'a1', trimBeforeIndex: 2 }
        })
    })

    it('clears the queue and reports a conflict', async () => {
        const { server, editPlayerReplay } = await createServer({ conflict: true })
        servers.add(server)

        const response = await server.inject({
            method: 'POST',
            url: '/game-1/replay/clear',
            payload: { expectedRevision: 4 }
        })

        expect(response.json()).toEqual({
            status: 'ok',
            payload: { replayUpdate, conflict: true }
        })
        expect(editPlayerReplay).toHaveBeenCalledWith({
            user,
            gameId: 'game-1',
            expectedRevision: 4,
            edit: { kind: 'clear' }
        })
    })

    it('refuses an edit that names no revision', async () => {
        const { server, editPlayerReplay } = await createServer()
        servers.add(server)

        const dismissed = await server.inject({
            method: 'POST',
            url: '/game-1/replay/dismiss',
            payload: { actionId: 'a1' }
        })
        const cleared = await server.inject({
            method: 'POST',
            url: '/game-1/replay/clear',
            payload: {}
        })

        expect([dismissed.statusCode, cleared.statusCode]).toEqual([400, 400])
        expect(editPlayerReplay).not.toHaveBeenCalled()
    })
})
