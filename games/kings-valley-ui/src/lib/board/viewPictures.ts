import type { BoardStyle } from '@tabletop/kings-valley'
import { LOOK_URLS } from './lookUrls.js'
import { LOOK_SHEETS } from './pieceLooks.js'
import { boardShadowLook, boardTopLook, lookSheetOf } from './looks.js'
import type { BoardView } from './view.js'

// The pictures a view of the board is drawn from, which the board waits for before it shows it:
// its top, its shadow and its pieces' sheet.
export function viewPictures(view: BoardView, style: BoardStyle): string[] {
    return [
        LOOK_URLS[boardTopLook(view, style, LOOK_URLS)],
        LOOK_URLS[boardShadowLook(view)],
        LOOK_SHEETS[lookSheetOf(view.pieceSet, view.flat)].url
    ]
}
