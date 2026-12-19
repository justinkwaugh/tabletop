import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { GameVisibility, type GameCatalogEntry, type GameMetadata } from '@tabletop/common'
import type { SiteManifest } from '@tabletop/games-config'
import { FrontendShell } from '@tabletop/backend-services'
import ResponseBodyPlugin from '../../plugins/responseBody.js'
import sitePages from './pages.js'

vi.hoisted(() => vi.stubEnv('GCLOUD_PROJECT', 'demo-tabletop'))

const SHELL = '<html><head></head><body><div>app</div></body></html>'

const METADATA: GameMetadata = {
    name: 'Estates',
    designer: 'Designer',
    description: 'A game.',
    year: '2000',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayerCount: 3,
    version: '1.0.0',
    beta: false
}

function entry(id: string, metadata: GameMetadata = METADATA): GameCatalogEntry {
    return { id, thumbnailUrl: `https://covers.example/${id}.webp`, metadata }
}

function publication(gameId: string, uiVersion: string): SiteManifest['games'][number] {
    return { gameId, packageId: gameId, logicVersion: '1.0.0', uiVersion }
}

describe('site pages', () => {
    let root: string
    let frontendVersion: string
    let manifest: SiteManifest
    let catalog: GameCatalogEntry[]
    const servers: ReturnType<typeof Fastify>[] = []

    async function publishFrontend(version: string, html: string) {
        await mkdir(path.join(root, version), { recursive: true })
        await writeFile(path.join(root, version, 'index.html'), html)
    }

    async function createServer(backendRevision = 'backend-1') {
        const server = Fastify()
        servers.push(server)
        Reflect.set(server, 'libraryService', { getServedManifest: async () => manifest })
        Reflect.set(server, 'catalogService', { getCatalog: async () => catalog })
        await server.register(ResponseBodyPlugin)
        await server.register(sitePages, {
            frontendShell: new FrontendShell((version) => path.join(root, version, 'index.html')),
            frontendHost: 'https://site.example',
            frontendVersion: async () => frontendVersion,
            backendRevision
        })
        return server
    }

    beforeEach(async () => {
        root = await mkdtemp(path.join(tmpdir(), 'site-pages-'))
        frontendVersion = '1.0.0'
        await publishFrontend('1.0.0', SHELL)
        catalog = [
            entry('estates'),
            entry('kogge', { ...METADATA, beta: true, visibility: GameVisibility.Beta })
        ]
        manifest = {
            frontend: { version: '1.0.0' },
            games: [publication('estates', '2.0.0'), publication('kogge', '1.0.0')]
        }
    })

    afterEach(async () => {
        await Promise.all(servers.map((server) => server.close()))
        servers.length = 0
        await rm(root, { recursive: true, force: true })
    })

    it('fills in the site page for a public title', async () => {
        const server = await createServer()

        const response = await server.inject({ method: 'GET', url: '/library/estates' })

        expect(response.statusCode).toBe(200)
        expect(response.headers['content-type']).toBe('text/html; charset=utf-8')
        expect(response.headers['cache-control']).toBe('private, no-cache')
        expect(response.body).toContain('<title>Estates: Play Online Free | Board Together</title>')
        expect(response.body).toContain('<h1>Estates</h1>')
        expect(response.body).toContain('<div>app</div>')
    })

    it('sends the plain site page for titles a visitor cannot see or that do not exist', async () => {
        const server = await createServer()

        for (const url of ['/library/kogge', '/library/nothing']) {
            const response = await server.inject({ method: 'GET', url })

            expect(response.statusCode).toBe(200)
            expect(response.body).toBe(SHELL)
        }
    })

    it('answers an unchanged page with 304 and no body', async () => {
        const server = await createServer()
        const first = await server.inject({ method: 'GET', url: '/library/estates' })

        const again = await server.inject({
            method: 'GET',
            url: '/library/estates',
            headers: { 'if-none-match': String(first.headers.etag) }
        })

        expect(again.statusCode).toBe(304)
        expect(again.body).toBe('')
    })

    it('changes the tag when the frontend or the title is released again', async () => {
        const server = await createServer()
        const tag = async () =>
            (await server.inject({ method: 'GET', url: '/library/estates' })).headers.etag
        const original = await tag()

        manifest = { ...manifest, games: [publication('estates', '2.1.0')] }
        const afterTitleRelease = await tag()
        await publishFrontend('1.1.0', SHELL.replace('app', 'newer app'))
        frontendVersion = '1.1.0'
        const afterFrontendRelease = await tag()

        expect(new Set([original, afterTitleRelease, afterFrontendRelease]).size).toBe(3)
        const response = await server.inject({ method: 'GET', url: '/library/estates' })
        expect(response.body).toContain('<div>newer app</div>')
    })

    it('changes the tag when the backend is deployed again', async () => {
        const tag = async (backendRevision: string) =>
            (
                await (
                    await createServer(backendRevision)
                ).inject({ method: 'GET', url: '/library/estates' })
            ).headers.etag

        expect(await tag('backend-2')).not.toBe(await tag('backend-1'))
        expect(await tag('backend-1')).toBe(await tag('backend-1'))
    })

    it('does not name its files when the frontend has no site page', async () => {
        frontendVersion = '9.9.9'
        const server = await createServer()

        const response = await server.inject({ method: 'GET', url: '/library/estates' })

        expect(response.statusCode).toBe(500)
        expect(response.body).toContain('Frontend 9.9.9 has no site page to serve')
        expect(response.body).not.toContain(root)
    })

    it('lists the public titles in the sitemap', async () => {
        const server = await createServer()

        const response = await server.inject({ method: 'GET', url: '/sitemap.xml' })

        expect(response.headers['content-type']).toBe('application/xml; charset=utf-8')
        expect(response.body).toContain('<loc>https://site.example/library/estates</loc>')
        expect(response.body).not.toContain('kogge')
    })
})
