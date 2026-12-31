import { Exposure, StockUse } from '../components/contracts.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export function afterAuction(state: HydratedViraGameState): MachineState {
    state.closeAuction()
    return state.mayUpgrade() ? MachineState.Upgrading : afterContract(state)
}

// Once the contract is settled, upgraded or not.
export function afterContract(state: HydratedViraGameState): MachineState {
    const definition = state.definition()
    switch (definition.stock) {
        case StockUse.WholeStock:
            return state.choosesCardsToKeep() ? MachineState.Discarding : MachineState.TakingStock
        case StockUse.Turn:
            return MachineState.Turning
    }
    if (definition.kind === 'suit') {
        return MachineState.NamingTrump
    }
    // Köpmisär buys before anything else.
    if (definition.stock === StockUse.Purchase) {
        return MachineState.Exchanging
    }
    return state.discardsDue() > 0 ? MachineState.Discarding : beforeDeciding(state)
}

export function afterTakingStock(state: HydratedViraGameState): MachineState {
    return state.isGask() ? MachineState.NamingTrump : MachineState.Discarding
}

// Once trumps are named, or a gask misär declared.
export function afterTrump(state: HydratedViraGameState): MachineState {
    switch (state.definition().stock) {
        case StockUse.Purchase:
        case StockUse.Turn:
            return MachineState.Exchanging
        case StockUse.WholeStock:
            return state.discardsDue() > 0 ? MachineState.Discarding : beforeDeciding(state)
        case StockUse.OpponentsOnly:
            return beforeDeciding(state)
    }
}

// Gask takes the stock once the cards to keep are chosen; vira names trumps after discarding; a
// petite misär goes on towards the declarer's decision; a köpmisär, whose declarer has decided to
// play, to the opponents' exchange (Pagat).
export function afterDiscard(state: HydratedViraGameState): MachineState {
    switch (state.definition().stock) {
        case StockUse.WholeStock:
            if (state.stockCount > 0) {
                return MachineState.TakingStock
            }
            return state.hasChosenGoal() ? beforeDeciding(state) : MachineState.NamingTrump
        case StockUse.Purchase:
            return toOpponentsExchange(state)
        default:
            return beforeDeciding(state)
    }
}

// The declarer plays: a köpmisär first discards down to its playing hand.
export function afterStanding(state: HydratedViraGameState): MachineState {
    return state.discardsDue() > 0 ? MachineState.Discarding : toOpponentsExchange(state)
}

// Pagat: an ouverte royale hand is laid face up before the opponents exchange, so before the
// declarer decides whether to play.
function beforeDeciding(state: HydratedViraGameState): MachineState {
    return state.exposure() === Exposure.Royale ? MachineState.ShowingHand : MachineState.Deciding
}

export function toOpponentsExchange(state: HydratedViraGameState): MachineState {
    return state.nextExchangerId() === undefined
        ? afterOpponentsExchange(state)
        : MachineState.OpponentsExchanging
}

// Pagat: an ouverte hand is laid face up after the opponents' exchange, before the first lead.
function afterOpponentsExchange(state: HydratedViraGameState): MachineState {
    return state.exposure() === Exposure.Ouverte ? MachineState.ShowingHand : toPlay(state)
}

export function afterShowingHand(state: HydratedViraGameState): MachineState {
    return state.exposure() === Exposure.Royale ? MachineState.Deciding : toPlay(state)
}

function toPlay(state: HydratedViraGameState): MachineState {
    state.startPlay()
    return MachineState.Playing
}
