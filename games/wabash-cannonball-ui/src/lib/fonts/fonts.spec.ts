import { describe, expect, it } from 'vitest'
import { appCss } from '$lib/testing/paletteSource.js'
import gameTable from '$lib/components/GameTable.svelte?raw'
import { DisplayFamily, FiguresFamily, FontFaces, TextFamily } from './fonts.js'

// Every font file in this folder, by name, as the URL the table loads it from and as its bytes.
const urls = import.meta.glob<string>('./*.{woff2,woff,ttf,otf}', {
    eager: true,
    import: 'default'
})
const inline = import.meta.glob<string>('./*.{woff2,woff,ttf,otf}', {
    query: '?inline',
    eager: true,
    import: 'default'
})
const licences = import.meta.glob<string>('./*.txt', {
    query: '?raw',
    eager: true,
    import: 'default'
})

const fonts = Object.keys(urls)

// A face's licence is its family's OFL text: `OldStandard-Bold-Latin.woff2` is under
// `OldStandard-OFL.txt`.
function licenceOf(font: string): string {
    return `${font.replace(/-.*$|\.\w+$/, '')}-OFL.txt`
}

// The first four bytes of an inlined file, which name its format.
function signature(dataUrl: string): string {
    return atob(dataUrl.slice(dataUrl.indexOf(',') + 1, dataUrl.indexOf(',') + 9)).slice(0, 4)
}

describe('fonts', () => {
    it('every font file has its OFL text beside it', () => {
        expect(fonts.length).toBeGreaterThan(0)
        for (const font of fonts) {
            const licence = licences[licenceOf(font)]
            expect(licence, `${font} has no ${licenceOf(font)}`).toBeDefined()
            expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1')
        }
    })

    it('every file is a face the table loads through CustomFont', () => {
        expect(FontFaces.map((face) => face.url).sort()).toEqual(Object.values(urls).sort())
        expect(gameTable).toMatch(
            /\{#each FontFaces as face \(face\.url\)\}\s*<CustomFont\s[^>]*url=\{face\.url\}/
        )
    })

    it('loads Playfair Display at 400 and 700, Old Standard TT at 400, 400 italic and 700, and Roboto Condensed at 700', () => {
        const covers = (weight: string, value: number) => {
            const [low, high = low] = weight.split(' ').map(Number)
            return low <= value && value <= high
        }
        const has = (family: string, weight: number, style: string) =>
            FontFaces.some(
                (face) =>
                    face.family === family && face.style === style && covers(face.weight, weight)
            )
        expect(has(DisplayFamily, 400, 'normal')).toBe(true)
        expect(has(DisplayFamily, 700, 'normal')).toBe(true)
        expect(has(TextFamily, 400, 'normal')).toBe(true)
        expect(has(TextFamily, 400, 'italic')).toBe(true)
        expect(has(TextFamily, 700, 'normal')).toBe(true)
        expect(has(FiguresFamily, 700, 'normal')).toBe(true)
    })

    it('the palette’s font stacks name the three families', () => {
        expect(appCss).toContain(`--wc-font-display: '${DisplayFamily}', Georgia, serif;`)
        expect(appCss).toContain(`--wc-font-text: '${TextFamily}', Georgia, serif;`)
        expect(appCss).toContain(`--wc-font-figures: '${FiguresFamily}', Arial, sans-serif;`)
    })

    it('a family whose licence reserves its name ships whole, under that name', () => {
        // A reserved name is declared in the copyright notice, above the licence's own text.
        const reserved = Object.entries(licences).filter(([, text]) =>
            /Reserved Font Name/.test(text.split('This Font Software is licensed')[0])
        )
        expect(reserved.map(([name]) => name)).toEqual(['./PlayfairDisplay-OFL.txt'])
        expect(fonts.filter((name) => name.startsWith('./PlayfairDisplay'))).toEqual([
            './PlayfairDisplay.woff2'
        ])
    })

    it('every font ships as WOFF2, the web’s compressed form', () => {
        expect(fonts.filter((name) => !name.endsWith('.woff2'))).toEqual([])
        for (const font of fonts) expect(signature(inline[font])).toBe('wOF2')
    })
})
