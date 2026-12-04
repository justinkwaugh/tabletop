import { BOARD_IMAGES, type BoardImage } from './boardImages.js'
import { LOOK_SHEETS } from './lookSheets.js'
import { SHADOW_SHEETS } from './shadowSheets.js'
import { lookSheetName, shadowSheetName, type Stance, type ViewOptions } from './looks.js'

// The board drawn for a game's size and view: corner on, square, or straight down, its grain along
// the screen or, turned a quarter, up it. Played on the points, a board a square smaller with a
// wider rim (`-points`).
export function boardImageOf(size: number, options: ViewOptions): BoardImage {
    const kind = options.flat ? 'flat' : options.diagonal ? 'tilted45' : 'tilted'
    const points = options.points ? '-points' : ''
    const name = `${kind}-${size}${points}-${options.turns % 2 === 1 ? 'vertical' : 'level'}`
    const image = BOARD_IMAGES[name]
    if (image === undefined) throw Error(`No board image ${name}`)
    return image
}

const STANCES: Stance[] = ['flat', 'wall', 'capstone']

// Every image a view of the board draws from: the board, and the looks and shadows of every kind
// of piece that may stand on it.
export function viewImageUrls(size: number, options: ViewOptions): string[] {
    const shown = { ...options, diagonal: options.diagonal === true && !options.flat }
    const urls = new Set([boardImageOf(size, shown).url])
    for (const stance of STANCES) {
        for (const color of ['white', 'black'] as const) {
            const look = LOOK_SHEETS[lookSheetName(color, stance, shown)]
            if (look) urls.add(look.url)
        }
        const shadow = SHADOW_SHEETS[shadowSheetName(stance, shown)]
        if (shadow) urls.add(shadow.url)
    }
    return [...urls]
}

const decoded = new Map<string, Promise<void>>()

function decode(url: string): Promise<void> {
    let ready = decoded.get(url)
    if (ready === undefined) {
        const image = new Image()
        image.src = url
        ready = image.decode().catch(() => undefined)
        decoded.set(url, ready)
    }
    return ready
}

// Loads and decodes a view's images before it shows, so the first time a player switches to it
// the board does not show without them for a moment. Gives up waiting after `wait` ms.
export function prepareView(size: number, options: ViewOptions, wait = 1500): Promise<void> {
    const all = Promise.all(viewImageUrls(size, options).map(decode)).then(() => undefined)
    return Promise.race([all, new Promise<void>((resolve) => setTimeout(resolve, wait))])
}
