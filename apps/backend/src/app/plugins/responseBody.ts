import fp from 'fastify-plugin'
import compress from '@fastify/compress'

const ESCAPED_LESS_THAN = '\\u003c'

/**
 * Escapes `<` in text responses so JSON can't close an HTML script tag, then compresses
 * responses for clients that accept it. Compression runs as a route-level onSend hook, which
 * Fastify runs after every application-level one, so it always sees the escaped text.
 */
export default fp(async (fastify) => {
    fastify.addHook('onSend', async (_request, _reply, payload) => {
        if (typeof payload !== 'string' && !(payload instanceof String)) return payload
        return payload.replace(/</g, ESCAPED_LESS_THAN)
    })
    await fastify.register(compress)
})
