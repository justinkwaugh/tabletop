import type { FastifyInstance } from 'fastify'

export default async function (fastify: FastifyInstance) {
    fastify.get('/catalog', async function (_req, reply) {
        const manifest = await fastify.libraryService.getServedManifest()
        const definitions = new Map(
            manifest.games.map((game) => [
                game.gameId,
                fastify.libraryService.getGeneration(game.gameId)?.definition
            ])
        )
        const catalog = await fastify.catalogService.getCatalog(manifest)
        const payload = catalog.map((entry) => {
            const definition = definitions.get(entry.id)
            return definition
                ? { ...entry, configOptions: definition.info.configurator?.options ?? [] }
                : entry
        })
        const complete =
            payload.length === manifest.games.length &&
            payload.every((entry) => entry.configOptions !== undefined)
        reply.header('Cache-Control', complete ? 'public, max-age=60' : 'no-store')
        return { status: 'ok', payload }
    })
}
