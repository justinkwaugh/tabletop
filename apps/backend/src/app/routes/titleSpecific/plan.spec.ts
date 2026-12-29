import fastifyAuth from '@fastify/auth'
import { ActionSource, MAX_PLAN_LENGTH, Role, UserStatus, type User } from '@tabletop/common'
import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { errorStatusCode } from '../../lib/errorStatusCode.js'
import planRoutes from './plan.js'
import { routeTestDefinition } from './tests/routeTestDefinition.js'

const user: User = { id: 'user-1', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
const definition = routeTestDefinition('plan-test', 'Tests the routes of a plan.')
const step = {
    id: 'a1',
    gameId: 'game-1',
    source: ActionSource.User,
    type: 'pave',
    playerId: 'p1',
    field: 'a'
}

const servers: ReturnType<typeof Fastify>[] = []
afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()))
})

async function setup() {
    const server = Fastify()
    servers.push(server)
    server.setErrorHandler((error, _request, reply) =>
        reply.code(errorStatusCode(error)).send({ message: error.message })
    )
    await server.register(fastifyAuth)
    Reflect.set(server, 'verifyActiveUser', async (request: { user?: User }) => {
        request.user = user
    })
    Reflect.set(server, 'verifyRoleUser', async () => undefined)
    const plan = { playerId: 'p1', revision: 3, steps: [step] }
    const gameService = {
        editPlan: vi.fn(async () => ({ plan, conflict: false })),
        playOwnPlan: vi.fn(async () => undefined)
    }
    Reflect.set(server, 'gameService', gameService)
    await server.register(planRoutes.bind(undefined, () => definition))
    const post = (url: string, payload: object) => server.inject({ method: 'POST', url, payload })
    return { gameService, plan, post }
}

describe('the routes of a plan', () => {
    it('change the plan of the signed-in user, with the fields its title gives an Action', async () => {
        const { gameService, plan, post } = await setup()

        const response = await post('/plan', {
            gameId: 'game-1',
            expectedRevision: 2,
            steps: [{ ...step, createdAt: '2026-01-01T00:00:00.000Z' }]
        })

        expect(response.json()).toEqual({ status: 'ok', payload: { plan, conflict: false } })
        expect(gameService.editPlan).toHaveBeenCalledWith({
            definition,
            user,
            gameId: 'game-1',
            expectedRevision: 2,
            steps: [{ ...step, createdAt: new Date(Date.UTC(2026, 0, 1)) }]
        })
    })

    it('refuse a change that names no revision, is too long or has something else than Actions', async () => {
        const { gameService, post } = await setup()

        const unnamed = await post('/plan', { gameId: 'game-1', steps: [] })
        const other = await post('/plan', { gameId: 'game-1', expectedRevision: 1, steps: [{}] })

        const long = await post('/plan', {
            gameId: 'game-1',
            expectedRevision: 1,
            steps: Array.from({ length: MAX_PLAN_LENGTH + 1 }, () => step)
        })

        expect([unnamed, other, long].map(({ statusCode }) => statusCode)).toEqual([400, 400, 400])
        expect(gameService.editPlan).not.toHaveBeenCalled()
    })

    it('play the plan of the signed-in user', async () => {
        const { gameService, post } = await setup()

        const response = await post('/plan/play', { gameId: 'game-1' })

        expect(response.json()).toEqual({ status: 'ok', payload: {} })
        expect(gameService.playOwnPlan).toHaveBeenCalledWith({ definition, user, gameId: 'game-1' })
    })
})
