import fastifyAuth from '@fastify/auth'
import { Role, type User, UserStatus } from '@tabletop/common'
import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import emailRoute from './email.js'

const admin: User = {
    id: 'admin-1',
    status: UserStatus.Active,
    roles: [Role.User, Role.Admin],
    externalIds: []
}

const servers = new Set<ReturnType<typeof Fastify>>()
afterEach(async () => {
    await Promise.all([...servers].map((server) => server.close()))
    servers.clear()
})

async function createServer(isAdmin = true) {
    const server = Fastify()
    servers.add(server)
    await server.register(fastifyAuth)
    Reflect.set(server, 'verifyActiveUser', async (request: { user?: User }) => {
        request.user = admin
    })
    Reflect.set(server, 'verifyRoleAdmin', async () => {
        if (!isAdmin) throw new Error('User does not have admin role')
    })
    const administratorMessages = { send: vi.fn(async () => undefined) }
    Reflect.set(server, 'administratorMessages', administratorMessages)
    await server.register(emailRoute)
    return { server, administratorMessages }
}

const emailRequest = (payload: object) => ({
    method: 'POST' as const,
    url: '/user-2/email',
    payload
})

describe('admin account email route', () => {
    it("sends the administrator's message, about a game when one is chosen", async () => {
        const { server, administratorMessages } = await createServer()
        const response = await server.inject(
            emailRequest({ message: 'Can you still play?', gameId: 'game-1' })
        )
        expect(response.statusCode).toBe(200)
        expect(administratorMessages.send).toHaveBeenCalledExactlyOnceWith({
            userId: 'user-2',
            message: 'Can you still play?',
            gameId: 'game-1'
        })
    })

    it('sends a message about no game', async () => {
        const { server, administratorMessages } = await createServer()
        await server.inject(emailRequest({ message: 'Hello' }))
        expect(administratorMessages.send).toHaveBeenCalledExactlyOnceWith({
            userId: 'user-2',
            message: 'Hello'
        })
    })

    it('refuses a blank message', async () => {
        const { server, administratorMessages } = await createServer()
        const response = await server.inject(emailRequest({ message: ' \n ' }))
        expect(response.statusCode).toBe(400)
        expect(administratorMessages.send).not.toHaveBeenCalled()
    })

    it('is for administrators only', async () => {
        const { server, administratorMessages } = await createServer(false)
        const response = await server.inject(emailRequest({ message: 'Hello' }))
        expect(response.statusCode).toBe(401)
        expect(administratorMessages.send).not.toHaveBeenCalled()
    })
})
