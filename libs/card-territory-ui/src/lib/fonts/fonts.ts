// The lettering of the name banner drawn on a square tile (CardDrawing), nearer the tarot art's
// own hand-drawn capitals than Georgia. SIL Open Font License; see its OFL text. Loaded from
// code rather than a stylesheet, so a title's dev server serves the file from the library and
// no title's stylesheet scoping touches it; its file comes with the tarot's art (TAROT_ART), so
// a title without the tarot ships none.
export const BANNER_FONT = 'Tarot IM Fell English SC'
// The banner's small "of": the art's own two letters, traced from the King of Wands' scan, and a
// space. It comes with the tarot's art as the lettering does.
export const BANNER_OF_FONT = 'Tarot Of'
// The lettering drawn on the tarot art: its face, weight, and the ink it is thickened by, as a
// share of its size, to the art's heavy hand-drawn capitals.
export const BANNER_LETTERING = {
    family: `'${BANNER_FONT}', Georgia, serif`,
    weight: 400,
    ink: 0.03
}

let loaded = false
let arrived = false

export function loadBannerFonts(banner: { fontUrl: string; ofFontUrl: string } | undefined) {
    if (banner === undefined || loaded) return
    if (typeof document === 'undefined' || typeof FontFace === 'undefined') return
    loaded = true
    const faces = [
        [BANNER_FONT, banner.fontUrl],
        [BANNER_OF_FONT, banner.ofFontUrl]
    ].map(([name, url]) => new FontFace(name, `url(${url}) format('woff2')`, { display: 'swap' }))
    for (const face of faces) document.fonts.add(face)
    void Promise.all(faces.map((face) => face.load())).then(() => (arrived = true))
}

// How wide `text` is in `family`, as a share of its size: measured off the page, so a card not
// shown yet measures as well as one that is, and none lays the page out afresh.
let canvas: CanvasRenderingContext2D | null | undefined
export function textWidth(text: string, family: string): number {
    canvas ??= document.createElement('canvas').getContext('2d')
    if (!canvas) return 0
    canvas.font = `100px ${family}`
    return canvas.measureText(text).width / 100
}

// A width of the banner's lettering, `font` pixels tall, kept as a share of its size once the font
// has arrived.
const widths = new Map<string, number>()
export function letteredWidth(key: string, font: number, measure: () => number): number {
    const known = widths.get(key)
    if (known !== undefined) return known * font
    const width = measure()
    if (arrived && width > 0 && font > 0) widths.set(key, width / font)
    return width
}

// Runs `measure` again once the font arrives, if it has yet to.
export function onceLettered(measure: () => void): () => void {
    if (arrived) return () => {}
    let live = true
    void document.fonts?.ready.then(() => {
        if (live) measure()
    })
    return () => {
        live = false
    }
}
