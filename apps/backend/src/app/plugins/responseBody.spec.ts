import Fastify from 'fastify'
import { brotliCompressSync, brotliDecompressSync, gunzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import responseBody from './responseBody.js'

const games = Array.from({ length: 200 }, (_, index) => ({
    id: `game-${index}`,
    name: `Table ${index} </script><script>alert(1)</script>`
}))

describe('response bodies', () => {
    let server: ReturnType<typeof Fastify>

    beforeEach(async () => {
        server = Fastify()
        await server.register(responseBody)
        server.get('/games', async () => ({ status: 'ok', payload: { games } }))
        server.get('/small', async () => ({ status: 'ok', name: '<b>' }))
        server.get('/precompressed', async (_request, reply) =>
            reply
                .header('Content-Encoding', 'br')
                .type('text/javascript')
                .send(brotliCompressSync('x'.repeat(4000)))
        )
        server.get('/events', async (_request, reply) =>
            reply.type('text/event-stream').send(`data: ${'x'.repeat(4000)}\n\n`)
        )
        await server.ready()
    })

    afterEach(async () => {
        await server.close()
    })

    it('compresses large JSON with Brotli and keeps < escaped inside it', async () => {
        const response = await server.inject({
            url: '/games',
            headers: { 'accept-encoding': 'gzip, deflate, br' }
        })
        expect(response.headers['content-encoding']).toBe('br')
        expect(response.headers['vary']).toContain('accept-encoding')
        const text = brotliDecompressSync(response.rawPayload).toString()
        expect(text).not.toContain('<')
        expect(JSON.parse(text).payload.games).toEqual(games)
        expect(response.rawPayload.length).toBeLessThan(Buffer.byteLength(text) / 4)
    })

    it('falls back to gzip for clients without Brotli', async () => {
        const response = await server.inject({
            url: '/games',
            headers: { 'accept-encoding': 'gzip' }
        })
        expect(response.headers['content-encoding']).toBe('gzip')
        expect(JSON.parse(gunzipSync(response.rawPayload).toString()).payload.games).toEqual(games)
    })

    it('sends plain escaped JSON to clients that accept no encoding', async () => {
        const response = await server.inject({ url: '/games' })
        expect(response.headers['content-encoding']).toBeUndefined()
        expect(response.body).not.toContain('<')
        expect(response.json().payload.games).toEqual(games)
    })

    it('leaves small responses uncompressed', async () => {
        const response = await server.inject({
            url: '/small',
            headers: { 'accept-encoding': 'br' }
        })
        expect(response.headers['content-encoding']).toBeUndefined()
        expect(response.body).toBe('{"status":"ok","name":"\\u003cb>"}')
    })

    it('leaves precompressed files and event streams alone', async () => {
        const precompressed = await server.inject({
            url: '/precompressed',
            headers: { 'accept-encoding': 'gzip, br' }
        })
        expect(precompressed.headers['content-encoding']).toBe('br')
        expect(brotliDecompressSync(precompressed.rawPayload).toString()).toBe('x'.repeat(4000))

        const events = await server.inject({ url: '/events', headers: { 'accept-encoding': 'br' } })
        expect(events.headers['content-encoding']).toBeUndefined()
        expect(events.body).toBe(`data: ${'x'.repeat(4000)}\n\n`)
    })
})
