import type { TakGameSession } from '$lib/model/session.svelte.js'
import type { ViewOptions } from './looks.js'
import { prepareView } from './viewImages.js'

// A change of view loads and decodes the images the new view draws from before it switches, so
// the board never shows without them; pressing the button starts the loading.
export type ViewChange = 'topDownView' | 'diagonal' | 'shapedPieces' | 'onPoints' | 1 | -1

function viewAfter(session: TakGameSession, change: ViewChange): ViewOptions {
    // Straight down and corner on each switch the other off (TakGameSession.toggle).
    const flat = change === 'topDownView' ? !session.topDownView : session.topDownView
    const diagonal = change === 'diagonal' ? !session.diagonal : session.diagonal
    return {
        flat: change === 'diagonal' && diagonal ? false : flat,
        square: change === 'shapedPieces' ? !session.squarePieces : session.squarePieces,
        turns: typeof change === 'number' ? (session.turns + change + 4) % 4 : session.turns,
        diagonal: change === 'topDownView' && flat ? false : diagonal,
        points: change === 'onPoints' ? !session.onPoints : session.onPoints
    }
}

export function prepareViewChange(session: TakGameSession, change: ViewChange): Promise<void> {
    return prepareView(session.gameState.board.size, viewAfter(session, change))
}

export async function changeView(session: TakGameSession, change: ViewChange): Promise<void> {
    await prepareViewChange(session, change)
    if (typeof change === 'number') session.turnBoard(change)
    else session.toggle(change)
}
