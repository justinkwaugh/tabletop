import { MachineState } from '@tabletop/oath'
import { localGames, rehearsal } from '@tabletop/oath/testing'
import type { PlayedTable } from './sessionHarness.js'

// The chronicle rehearsal's own states, made by the same local steps its spec takes: "The long
// table" played to Dana's win and chronicled, game 2 opened by Continue with Bea joining, Dana's
// first Search, and game 3 continued from the pinned finished game 2. A continued game opens with
// each seat but the Chancellor choosing a board (R-1.9); these tables have them choose, each the
// first board in the box, so they wait on the Chancellor's setup.

type LocalPlay = ReturnType<typeof localGames.playStep>

function tableOfPlay({ game, state, actions }: LocalPlay): PlayedTable {
    return {
        state,
        actions,
        names: Object.fromEntries(game.players.map((player) => [player.id, player.name]))
    }
}

/** R-1.9 — every board chosen, in turn order, each the first in the box. */
function boardsChosen(play: LocalPlay): LocalPlay {
    return localGames.playUntil(play, (state) => state.machineState !== MachineState.ChooseBoard)
}

async function gameTwo(): Promise<LocalPlay> {
    const store: localGames.LocalGameStore = new Map()
    await rehearsal.playGameOne(store)
    return boardsChosen(await rehearsal.continueGameOne(store))
}

/** Game 1 at its result: Dana's win, the chronicle written with the story. */
export async function rehearsalResult(): Promise<PlayedTable> {
    const { finished } = await rehearsal.playGameOne(new Map())
    return tableOfPlay(finished)
}

/** Game 2 as Continue opens it, its boards chosen, waiting on Dana's setup choice. */
export async function rehearsalOpen(): Promise<PlayedTable> {
    return tableOfPlay(await gameTwo())
}

/** Game 2 at Dana's first Search, the drawn card waiting to be placed. */
export async function rehearsalSearch(): Promise<PlayedTable> {
    return tableOfPlay(rehearsal.chancellorSearches(rehearsal.setUp(await gameTwo())))
}

/** Game 3 as Continue opens it from the pinned finished game 2, its boards chosen. */
export async function rehearsalPinnedOpen(): Promise<PlayedTable> {
    return tableOfPlay(boardsChosen(await rehearsal.continuePinned(new Map())))
}
