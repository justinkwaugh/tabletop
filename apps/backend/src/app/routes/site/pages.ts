import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
    isPublicTitle,
    SITEMAP_PATH,
    sitemapXml,
    TITLE_PAGE_PREFIX,
    titlePageHtml,
    titlePagePath,
    type FrontendShell
} from '@tabletop/backend-services'

export const SITE_PAGE_PREFIXES = [TITLE_PAGE_PREFIX, SITEMAP_PATH]

export interface SitePagesOptions {
    frontendShell: FrontendShell
    frontendHost: string
    frontendVersion: () => Promise<string>
    backendRevision: string
}

// The response body plugin escapes `<` in text replies for JSON, so markup goes out as bytes.
function sendMarkup(reply: FastifyReply, contentType: string, markup: string) {
    return reply.type(contentType).send(Buffer.from(markup))
}

export default async function (
    fastify: FastifyInstance,
    { frontendShell, frontendHost, frontendVersion, backendRevision }: SitePagesOptions
) {
    async function publicTitles() {
        const manifest = await fastify.libraryService.getServedManifest()
        const catalog = await fastify.catalogService.getCatalog(manifest)
        return { manifest, titles: catalog.filter(isPublicTitle) }
    }

    fastify.get(
        titlePagePath(':titleId'),
        async (request: FastifyRequest<{ Params: { titleId: string } }>, reply: FastifyReply) => {
            const version = await frontendVersion()
            const { manifest, titles } = await publicTitles()
            const title = titles.find((entry) => entry.id === request.params.titleId)
            const publication = title && manifest.games.find((game) => game.gameId === title.id)

            const etag = `W/"${[
                backendRevision,
                version,
                ...(publication ? [publication.gameId, publication.uiVersion] : [])
            ].join(':')}"`
            void reply.header('ETag', etag)
            void reply.header('Cache-Control', 'private, no-cache')
            if (request.headers['if-none-match'] === etag) return reply.code(304).send()

            const shell = await frontendShell.html(version)
            const page = title ? titlePageHtml(shell, title, frontendHost) : shell
            return sendMarkup(reply, 'text/html; charset=utf-8', page)
        }
    )

    fastify.get(SITEMAP_PATH, async (_request, reply) => {
        const { titles } = await publicTitles()
        void reply.header('Cache-Control', 'no-cache')
        return sendMarkup(reply, 'application/xml; charset=utf-8', sitemapXml(titles, frontendHost))
    })
}
