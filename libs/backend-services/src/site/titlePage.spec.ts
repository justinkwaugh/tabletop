import { describe, expect, it } from 'vitest'
import { GameVisibility, type GameCatalogEntry, type GameMetadata } from '@tabletop/common'
import { isPublicTitle, sitemapXml, titlePageHtml } from './titlePage.js'

const HOST = 'https://site.example'
const SHELL = '<html><head><meta charset="utf-8" /></head><body><div>app</div></body></html>'

const METADATA: GameMetadata = {
    name: 'Food Chain Magnate',
    designer: 'Jeroen Doumen, Joris Wiersinga',
    description: 'Build a fast food chain. Hire and train staff.\nThe richest chain wins.',
    year: '2015',
    minPlayers: 2,
    maxPlayers: 6,
    defaultPlayerCount: 4,
    version: '1.0.0',
    beta: false
}

function title(id: string, metadata: GameMetadata = METADATA): GameCatalogEntry {
    return { id, thumbnailUrl: `https://covers.example/${id}.webp`, metadata }
}

describe('titlePageHtml', () => {
    it('names the game in the page head', () => {
        const html = titlePageHtml(SHELL, title('food-chain-magnate'), HOST)

        expect(html).toContain(
            '<title>Food Chain Magnate: Play Online Free | Board Together</title>'
        )
        expect(html).toContain(
            '<meta name="description" content="Play Food Chain Magnate online with friends, free, at your own pace. Build a fast food chain." />'
        )
        expect(html).toContain(
            '<link rel="canonical" href="https://site.example/library/food-chain-magnate" />'
        )
        expect(html).toContain(
            '<meta property="og:image" content="https://covers.example/food-chain-magnate.webp" />'
        )
        expect(html.indexOf('<title>')).toBeLessThan(html.indexOf('</head>'))
    })

    it('adds the game text for crawlers without changing what the app mounts into', () => {
        const html = titlePageHtml(SHELL, title('food-chain-magnate'), HOST)

        expect(html).toContain('<body><div>app</div><noscript><div style="')
        expect(html).toContain('<h1>Food Chain Magnate</h1>')
        expect(html).toContain('<p>2–6 players · 2015</p>')
        expect(html).toContain('<p>Designed by Jeroen Doumen, Joris Wiersinga</p>')
        expect(html).toContain('<p>The richest chain wins.</p>')
        expect(html).toContain('</div></noscript>\n</body>')
    })

    it('makes a cover served by the site an absolute address', () => {
        const local = { ...title('estates'), thumbnailUrl: '/games/estates/ui/1.0.0/cover.jpg' }

        expect(titlePageHtml(SHELL, local, HOST)).toContain(
            'content="https://site.example/games/estates/ui/1.0.0/cover.jpg"'
        )
    })

    it('escapes catalogue text', () => {
        const html = titlePageHtml(
            SHELL,
            title('quotes', { ...METADATA, name: 'Tom & "Jerry" <b>' }),
            HOST
        )

        expect(html).toContain('<h1>Tom &amp; &quot;Jerry&quot; &lt;b&gt;</h1>')
        expect(html).toContain('content="Tom &amp; &quot;Jerry&quot; &lt;b&gt;: Play Online Free')
    })

    it('counts players for fixed and solo player counts', () => {
        expect(titlePageHtml(SHELL, title('duel', { ...METADATA, maxPlayers: 2 }), HOST)).toContain(
            '<p>2 players · 2015</p>'
        )
        expect(
            titlePageHtml(SHELL, title('solo', { ...METADATA, minPlayers: 1, maxPlayers: 1 }), HOST)
        ).toContain('<p>1 player · 2015</p>')
    })

    it('rejects a site page it cannot fill in', () => {
        expect(() => titlePageHtml('<html></html>', title('estates'), HOST)).toThrow('</head>')
    })
})

describe('isPublicTitle', () => {
    it('admits released and public beta titles only', () => {
        expect(isPublicTitle(title('released'))).toBe(true)
        expect(
            isPublicTitle(
                title('public-beta', { ...METADATA, beta: true, visibility: GameVisibility.Public })
            )
        ).toBe(true)
        expect(isPublicTitle(title('beta', { ...METADATA, beta: true }))).toBe(false)
        expect(
            isPublicTitle(title('alpha', { ...METADATA, visibility: GameVisibility.Alpha }))
        ).toBe(false)
    })
})

describe('sitemapXml', () => {
    it('lists the public pages and every given title', () => {
        expect(sitemapXml([title('estates'), title('yinsh')], HOST)).toBe(
            [
                '<?xml version="1.0" encoding="UTF-8"?>',
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
                '<url><loc>https://site.example/</loc></url>',
                '<url><loc>https://site.example/about</loc></url>',
                '<url><loc>https://site.example/pay-it-forward</loc></url>',
                '<url><loc>https://site.example/library/estates</loc></url>',
                '<url><loc>https://site.example/library/yinsh</loc></url>',
                '</urlset>',
                ''
            ].join('\n')
        )
    })
})
