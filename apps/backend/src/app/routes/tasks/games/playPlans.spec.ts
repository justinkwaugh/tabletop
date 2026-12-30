import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import playPlansRoute from './playPlans.js'

vi.hoisted(() => vi.stubEnv('GCLOUD_PROJECT', 'demo-tabletop'))

const servers: ReturnType<typeof Fastify>[] = []
afterEach(async () => {
    vi.unstubAllEnvs()
    await Promise.all(servers.splice(0).map((server) => server.close()))
})

describe('the task that plays plans', () => {
    it('checks its payload, and fails for the queue to run it again', async () => {
        const server = Fastify()
        servers.push(server)
        const playDuePlans = vi.fn(async () => undefined)
        Reflect.set(server, 'gameService', { playDuePlans })
        await server.register(playPlansRoute)
        const post = async (payload: object) =>
            (await server.inject({ method: 'POST', url: '/playPlans', payload })).statusCode

        expect(await post({ gameId: 'g' })).toBe(400)
        expect(playDuePlans).not.toHaveBeenCalled()

        const task = { gameId: 'g', dueAt: 1_000 }
        playDuePlans.mockRejectedValueOnce(new Error('no storage'))
        expect(await post(task)).toBe(500)
        expect(await post(task)).toBe(200)
        expect(playDuePlans).toHaveBeenLastCalledWith(task)
    })
})
