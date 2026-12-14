import { LOOK_SHEET } from './pieceLooks.js'

// The looks' sheet, fetched and decoded before any piece shows it. A piece drawn while its image
// was still on the way once stayed blank on a phone until something redrew it, so pieces join the
// board only once the sheet is ready, and adding them is the redraw.

let ready = $state(false)
let asked: HTMLImageElement | undefined

export function lookSheetReady(): boolean {
    return ready
}

export function loadLookSheet() {
    if (asked !== undefined || typeof Image === 'undefined') return
    asked = new Image()
    asked.src = LOOK_SHEET.url
    // A sheet that cannot be decoded ahead is drawn anyway, as the browser manages.
    asked.decode().then(
        () => (ready = true),
        () => (ready = true)
    )
}
