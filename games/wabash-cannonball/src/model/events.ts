import { CHICAGO } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { generalDividendsDue } from './economy.js'
import type { WabashGameState } from './gameState.js'
import { findRailroad, occupants } from './network.js'

export enum TurnEvent {
    ChicagoDividend = 'ChicagoDividend',
    WabashOpening = 'WabashOpening',
    GeneralDividends = 'GeneralDividends'
}

type EventState = Pick<
    WabashGameState,
    'railroads' | 'developed' | 'industry' | 'decisions' | 'chicagoDividendRailroadId'
>

// The Wabash: it opens right after the first Chicago Dividend.
export function wabashOpeningDue(state: EventState): boolean {
    const wabashClosed = findRailroad(state, RailroadId.Wabash).track.length === 0
    return wabashClosed && occupants(state, CHICAGO).length > 0
}

// Turn: after a Decision, the Chicago Dividend, then the Wabash opening, then General
// Dividends, whose end check closes the turn.
export function nextTurnEvent(state: EventState): TurnEvent | undefined {
    if (state.chicagoDividendRailroadId !== undefined) {
        return TurnEvent.ChicagoDividend
    }
    if (wabashOpeningDue(state)) {
        return TurnEvent.WabashOpening
    }
    if (generalDividendsDue(state.decisions)) {
        return TurnEvent.GeneralDividends
    }
    return undefined
}
