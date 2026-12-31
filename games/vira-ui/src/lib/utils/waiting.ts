import { MachineState, type HydratedViraGameState } from '@tabletop/vira'
import { bidText, playedText } from './contractText.js'

export type WaitingTable = Pick<
    HydratedViraGameState,
    | 'machineState'
    | 'auction'
    | 'bid'
    | 'trump'
    | 'gaskMisar'
    | 'stockCount'
    | 'discardsDue'
    | 'choosesCardsToKeep'
    | 'keeps'
    | 'mayDeclareMisar'
    | 'mayDeclarerExchange'
    | 'mayTurnAgain'
>

function cardsText(count: number): string {
    return count === 1 ? '1 card' : `${count} cards`
}

// What a waiting player is told: whose decision it is and what it is. `name` is the acting player.
export function waitingText(table: WaitingTable, name: string): string {
    const contract = table.bid
        ? playedText(table.bid, table.trump, table.gaskMisar)
        : 'the contract'
    switch (table.machineState) {
        case MachineState.Bidding:
            return table.auction.high
                ? `Waiting for ${name} to bid over ${bidText(table.auction.high.bid)}, or pass`
                : `Waiting for ${name} to open the bidding`
        case MachineState.Upgrading:
            return `Waiting for ${name} to keep ${table.bid ? bidText(table.bid) : 'the contract'} or upgrade it`
        case MachineState.NamingTrump:
            return `Waiting for ${name} to name trumps${table.mayDeclareMisar() ? ' or play misär' : ''} for ${table.bid ? bidText(table.bid) : 'the contract'}`
        case MachineState.Exchanging:
            return `Waiting for ${name} to exchange with the stock (${cardsText(table.stockCount)})`
        case MachineState.Discarding:
            return table.choosesCardsToKeep()
                ? `Waiting for ${name} to keep ${cardsText(table.keeps())} and take the stock`
                : `Waiting for ${name} to discard ${cardsText(table.discardsDue())}`
        case MachineState.Deciding:
            return table.mayDeclarerExchange()
                ? `Waiting for ${name} to play ${contract}, surrender, or exchange again`
                : table.mayTurnAgain()
                  ? `Waiting for ${name} to play ${contract}, surrender, or turn again`
                  : `Waiting for ${name} to play ${contract} or surrender`
        case MachineState.OpponentsExchanging:
            return `Waiting for ${name} to buy from the stock (${cardsText(table.stockCount)} left)`
        case MachineState.Playing:
            return `Waiting for ${name} to play a card`
        default:
            return `Waiting for ${name}`
    }
}
