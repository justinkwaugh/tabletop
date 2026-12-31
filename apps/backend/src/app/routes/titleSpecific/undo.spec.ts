import fastifyAuth from '@fastify/auth'
import { Role, UserStatus, type User } from '@tabletop/common'
import Fastify from 'fastify'
import { afterEach, expect, it, vi } from 'vitest'
import undoRoutes from './undo.js'
import { routeTestDefinition } from './tests/routeTestDefinition.js'

vi.mock('../../lib/publishedUi.js', () => ({ publishedUiSupports: async () => true }))

const user: User = { id: 'user-1', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
const definition = routeTestDefinition('undo-test', 'Tests the routes of an Undo.')
const undone = { gameId: 'game-1', actionId: 'a1' }

const servers: ReturnType<typeof Fastify>[] = []
afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()))
})

async function setup() {
    const server = Fastify()
    servers.push(server)
    await server.register(fastifyAuth)
    Reflect.set(server, 'verifyUser', async (request: { user?: User }) => {
        request.user = user
    })
    const undoAction = vi.fn(async () => ({}))
    Reflect.set(server, 'gameService', { undoAction })
    await server.register(undoRoutes.bind(undefined, () => definition))
    const post = (url: string, payload: object) => server.inject({ method: 'POST', url, payload })
    return { undoAction, post }
}

it('takes back an Action, and planned ones with it', async () => {
    const { undoAction, post } = await setup()
    const response = await post('/undo', { ...undone, undoneStepIds: ['s1'] })
    expect(response.json()).toEqual({ status: 'ok', payload: {} })
    expect(undoAction).toHaveBeenCalledWith({
        ...undone,
        user,
        definition,
        undoneStepIds: ['s1'],
        capturesReplay: true
    })
})

it('says when an administrator acts as one', async () => {
    const { undoAction, post } = await setup()
    await post('/undo', { ...undone, asAdmin: true })
    expect(undoAction).toHaveBeenCalledWith(expect.objectContaining({ asAdmin: true }))
})

it('keeps Actions on a path of its own, which a server from before it does not know', async () => {
    const { undoAction, post } = await setup()
    await post('/undo/keeping', { ...undone, keptActionIds: ['a2'] })
    expect(undoAction).toHaveBeenCalledWith(
        expect.objectContaining({ ...undone, keptActionIds: ['a2'] })
    )
})

it('refuses to keep nothing in particular, too much or too long a name', async () => {
    const { undoAction, post } = await setup()
    const kept = [
        undefined,
        Array.from({ length: 401 }, (_, index) => `a${index}`),
        ['a'.repeat(65)]
    ]
    for (const keptActionIds of kept) {
        const { statusCode } = await post('/undo/keeping', { ...undone, keptActionIds })
        expect(statusCode).toBe(400)
    }
    expect(undoAction).not.toHaveBeenCalled()
})
