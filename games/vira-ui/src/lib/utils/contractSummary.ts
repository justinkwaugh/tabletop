import {
    Contract,
    Contracts,
    Deck,
    definitionOf,
    Exposure,
    gaskMisarDefinition,
    HandSize,
    MachineState,
    PlayerCount,
    ThiefPenaltyPinnar,
    StockUse,
    SuitCategory,
    suitCategory,
    suitOf,
    trumpsAllowed,
    UpgradeType,
    type ContractDefinition,
    type HydratedViraGameState,
    type MisarContractDefinition,
    type PoolRates
} from '@tabletop/vira'
import { capitalized } from './cardFaces.js'
import { categoryName, contractName, pinnarText } from './contractText.js'

// A contract's terms for its popup, the bid list and the contracts reference: short labelled lines.
export type TermLine = {
    label: string
    text: string
    // Set out under the text, a line each: what it is, then what it means.
    items?: readonly { name: string; text: string }[]
}
export type ContractTerms = { title: string; lines: TermLine[] }

const OpponentsStay = 'The opponents don’t exchange.'
const OnlyOpponents = 'Only the opponents exchange.'
const ExchangeAnyNumber = 'exchange any number of cards, once or twice (omköp).'
const TurnAgainOnce = 'You may turn again once.'

function cardsText(count: number): string {
    return count === 1 ? '1 card' : `${count} cards`
}

// "Won +1, lost −1, codille −2 betar"; a win after omköp takes 0.
export function poolRatesText({ won, lost, codille }: PoolRates): string {
    const minus = (count: number) => (count === 0 ? '0' : `−${count}`)
    return `Won ${won === 0 ? '0' : `+${won}`}, lost ${minus(lost)}, codille ${minus(codille)} betar`
}

// "No trick, with 12 cards at no trumps".
function misarGoal({ cards }: MisarContractDefinition): string {
    return `No trick, with ${cards} cards at no trumps`
}

function tricksGoal(tricks: number): string {
    return tricks === HandSize ? `All ${tricks} tricks` : `${tricks} tricks or more`
}

function goalOf(definition: ContractDefinition): string {
    return definition.kind === 'misar' ? misarGoal(definition) : tricksGoal(definition.tricks)
}

function openHand(definition: MisarContractDefinition): string | undefined {
    if (definition.exposure === Exposure.Closed) {
        return undefined
    }
    if (definition.stock === StockUse.WholeStock) {
        return 'Laid face up before the first lead.'
    }
    return `Laid face up ${definition.exposure === Exposure.Ouverte ? 'after' : 'before'} the opponents exchange.`
}

const StockSize = Deck.length - PlayerCount * HandSize

// Down from the cards kept and the whole stock to the cards the contract is played with.
function discardAfterStock({ keep = HandSize }: ContractDefinition, playedWith: number): number {
    return keep + StockSize - playedWith
}

function takeStockText(keep: number | undefined): string {
    if (keep === undefined) {
        return 'Take the whole stock'
    }
    return keep === 0
        ? 'Swap your whole hand for the stock'
        : `Keep ${cardsText(keep)}, swap the rest for the whole stock`
}

function misarCards(definition: MisarContractDefinition): string {
    if (definition.stock === StockUse.WholeStock) {
        return `${takeStockText(definition.keep)}, then discard ${discardAfterStock(definition, definition.cards)}. ${OpponentsStay}`
    }
    const over = HandSize - definition.cards
    if (definition.buy !== undefined) {
        return `Exchange exactly ${cardsText(definition.buy)}, once or twice (omköp), then discard ${over} more.`
    }
    return `${over > 0 ? `Discard ${cardsText(over)}. ` : ''}${OnlyOpponents}`
}

function turnUpText(turned: number): string {
    return turned === 1
        ? 'Turn up the stock’s top card: its suit is trumps.'
        : `Turn up the stock’s top ${turned} cards and choose trumps from their suits.`
}

function takeTurnedText(turned: number): string {
    return `exchange ${cardsText(turned)} or more, taking the turned ${turned === 1 ? 'card' : 'cards'} first.`
}

// What the declarer does with the cards before play.
function cardsOf(definition: ContractDefinition): string {
    if (definition.kind === 'misar') {
        return misarCards(definition)
    }
    switch (definition.stock) {
        case StockUse.WholeStock: {
            const { keep } = definition
            const taken = takeStockText(keep)
            if (keep === undefined) {
                return `${taken}, discard ${discardAfterStock(definition, HandSize)}, then name trumps. ${OpponentsStay}`
            }
            return keep === 0
                ? `${taken}, then name trumps. ${OpponentsStay}`
                : `${taken}, name trumps, then discard down to ${HandSize}. ${OpponentsStay}`
        }
        case StockUse.Turn: {
            const turned = definition.turned ?? 1
            return `${turnUpText(turned)} Then ${takeTurnedText(turned)} ${TurnAgainOnce}`
        }
        case StockUse.Purchase:
            return `Name trumps, then ${ExchangeAnyNumber}`
        case StockUse.OpponentsOnly:
            return `Name trumps. ${OnlyOpponents}`
    }
}

// A gask 0 to 4 bid plain has a second goal to choose from.
function orMisar(definition: ContractDefinition): string | undefined {
    if (definition.kind === 'misar' || definition.misar === undefined) {
        return undefined
    }
    const misar = gaskMisarDefinition(definition)
    const open = misar.exposure === Exposure.Ouverte ? ', laid face up before the first lead' : ''
    return `If bid plain, you may go for no trick instead of naming trumps, with ${misar.cards} cards${open}.`
}

const UpgradeNames: Readonly<Record<UpgradeType, string>> = {
    [UpgradeType.Solo]: 'solo',
    [UpgradeType.KopMisar]: 'köpmisär',
    [UpgradeType.Gask]: 'gask'
}

// The highest solo and gask have only their own bids in colour and in Preference above them; the
// highest köpmisär has nothing.
function upgradeOf(definition: ContractDefinition): string | undefined {
    const { upgrade, rank } = definition
    if (upgrade === undefined) {
        return undefined
    }
    if (Contracts.some((other) => other.upgrade === upgrade && other.rank > rank)) {
        return `Once you win the auction, you may raise it to a higher ${UpgradeNames[upgrade]}.`
    }
    return definition.kind === 'suit'
        ? 'Once you win the auction, you may raise a plain bid to color or Preference, or a bid in color to Preference.'
        : undefined
}

function pinnarOf(definition: ContractDefinition): string {
    if (definition.kind === 'misar') {
        return definition.pinnar === 0
            ? 'None: only the pool pays.'
            : `${definition.pinnar} per opponent.`
    }
    const rates = [SuitCategory.Common, SuitCategory.SecondPreference, SuitCategory.Preference]
        .map((category) => `${definition.pinnar[category]} in ${categoryName(category)}`)
        .join(', ')
    const misar =
        definition.misar === undefined
            ? ''
            : `, ${gaskMisarDefinition(definition).pinnar} as a misär`
    return `${rates}${misar}, per opponent.`
}

function afterSecond(definition: ContractDefinition): string {
    return definition.stock === StockUse.Turn ? 'After a second turn' : 'After a second exchange'
}

function poolOf(definition: ContractDefinition): string {
    const second = definition.secondExchangePool
    return `${poolRatesText(definition.pool)}.${second ? ` ${afterSecond(definition)}: ${poolRatesText(second).toLowerCase()}.` : ''}`
}

function linesOf(lines: Record<string, string | undefined>): TermLine[] {
    return Object.entries(lines).flatMap(([label, text]) =>
        text === undefined ? [] : [{ label, text }]
    )
}

export function contractTerms(contract: Contract): ContractTerms {
    const definition = definitionOf(contract)
    return {
        title: contractName(contract),
        lines: linesOf({
            Goal: `${goalOf(definition)}.`,
            Cards: cardsOf(definition),
            'Or misär': orMisar(definition),
            'Your hand': definition.kind === 'misar' ? openHand(definition) : undefined,
            Upgrade: upgradeOf(definition),
            Passing:
                contract === Contract.Gok
                    ? `Pass it without the low guards it calls for and, if it is won, you pay your partner ${pinnarText(ThiefPenaltyPinnar)}, unless they did the same.`
                    : undefined,
            Pinnar: pinnarOf(definition),
            Pool: poolOf(definition)
        })
    }
}

function categoriesOpen(
    state: HydratedViraGameState,
    definition: ContractDefinition
): SuitCategory[] {
    const preference = suitOf(state.preferenceCard)
    if (state.trump !== undefined) {
        return [suitCategory(state.trump, preference)]
    }
    if (definition.kind === 'suit' && definition.turned !== undefined) {
        return state.turned.length > 0
            ? state.trumpChoices().map((suit) => suitCategory(suit, preference))
            : [SuitCategory.Common, SuitCategory.SecondPreference, SuitCategory.Preference]
    }
    const colour = state.bid?.colour
    return colour === undefined
        ? []
        : trumpsAllowed(colour, preference).map((suit) => suitCategory(suit, preference))
}

// The pinnar as they stand: one rate once trumps are named, else those still open.
function pinnarNow(state: HydratedViraGameState, definition: ContractDefinition): string {
    if (definition.kind === 'misar') {
        return pinnarOf(definition)
    }
    const rates = [...new Set(categoriesOpen(state, definition))]
        .map((category) => `${definition.pinnar[category]} in ${categoryName(category)}`)
        .join(', ')
    const misar = state.mayDeclareMisar()
        ? `, ${gaskMisarDefinition(definition).pinnar} as a misär`
        : ''
    return `${rates}${misar}, per opponent.`
}

// Whether the declarer has exchanged a second time, or is turning again, so the pool's rates are
// those after omköp.
export function isAfterOmkop(state: HydratedViraGameState): boolean {
    return (
        state.declarerExchanges === 2 ||
        (state.declarerExchanges === 1 &&
            state.definition().stock === StockUse.Turn &&
            (state.turned.length > 0 || state.machineState === MachineState.Turning))
    )
}

// Once the declarer has played or surrendered, and in köpmisär discarded for play.
function isDeclarerDone(state: HydratedViraGameState): boolean {
    switch (state.machineState) {
        case MachineState.OpponentsExchanging:
        case MachineState.Playing:
        case MachineState.EndingHand:
        case MachineState.EndOfGame:
            return true
        case MachineState.ShowingHand:
            return state.exposure() !== Exposure.Royale
        default:
            return false
    }
}

// Whether omköp or a second turn may still come.
function mayExchangeTwice(state: HydratedViraGameState): boolean {
    return state.machineState === MachineState.Deciding
        ? state.mayDeclarerExchange() || state.mayTurnAgain()
        : state.declarerExchanges === 0 && !isDeclarerDone(state)
}

// A bid in Preference, or cards of one suit turned up, leave the declarer no trumps to name.
function isToNameTrumps(state: HydratedViraGameState): boolean {
    return !state.hasChosenGoal() && state.soleTrump() === undefined
}

function sentence(steps: readonly (string | undefined)[]): string | undefined {
    const text = steps.filter((step) => step !== undefined).join(', then ')
    return text === '' ? undefined : `${capitalized(text)}.`
}

function joined(sentences: readonly (string | undefined)[]): string | undefined {
    const text = sentences.filter((part) => part !== undefined).join(' ')
    return text === '' ? undefined : text
}

function purchaseLeft(
    state: HydratedViraGameState,
    definition: ContractDefinition
): string | undefined {
    if (state.declarerExchanges === 0) {
        if (definition.kind === 'misar') {
            return misarCards(definition)
        }
        return isToNameTrumps(state)
            ? `Name trumps, then ${ExchangeAnyNumber}`
            : capitalized(ExchangeAnyNumber)
    }
    const due = state.discardsDue()
    const count =
        definition.kind === 'misar' && definition.buy !== undefined
            ? ` exactly ${cardsText(definition.buy)}`
            : ''
    return joined([
        mayExchangeTwice(state) ? `You may exchange${count} once more (omköp).` : undefined,
        due > 0 ? `Discard ${cardsText(due)} before play.` : undefined
    ])
}

function turnLeft(state: HydratedViraGameState, turned: number): string | undefined {
    const again = mayExchangeTwice(state) ? TurnAgainOnce : undefined
    const take = takeTurnedText(turned)
    if (state.turned.length > 0) {
        return joined([
            isToNameTrumps(state)
                ? `Name trumps from the suits turned up, then ${take}`
                : capitalized(take),
            again
        ])
    }
    return joined([
        state.trump === undefined ? `${turnUpText(turned)} Then ${take}` : undefined,
        again
    ])
}

// What the declarer has still to do with the cards before play; nothing once they are done.
function cardsLeft(
    state: HydratedViraGameState,
    definition: ContractDefinition
): string | undefined {
    if (isDeclarerDone(state)) {
        return undefined
    }
    switch (definition.stock) {
        case StockUse.Purchase:
            return purchaseLeft(state, definition)
        case StockUse.Turn:
            return turnLeft(state, definition.kind === 'suit' ? (definition.turned ?? 1) : 1)
    }
    const isStockToTake = definition.stock === StockUse.WholeStock && state.stockCount > 0
    if (isStockToTake) {
        return cardsOf(definition)
    }
    const due = state.discardsDue()
    const discard = due > 0 ? `discard ${cardsText(due)}` : undefined
    const name = isToNameTrumps(state) ? 'name trumps' : undefined
    // Vira discards before naming trumps, gask after.
    const steps = state.isGask() ? [name, discard] : [discard, name]
    return joined([
        sentence(steps),
        definition.stock === StockUse.WholeStock ? OpponentsStay : OnlyOpponents
    ])
}

function poolNow(state: HydratedViraGameState, definition: ContractDefinition): string {
    const second = isAfterOmkop(state) ? definition.secondExchangePool : undefined
    if (second) {
        return `${poolRatesText(second)}, after a second ${definition.stock === StockUse.Turn ? 'turn' : 'exchange'}.`
    }
    return mayExchangeTwice(state) ? poolOf(definition) : `${poolRatesText(definition.pool)}.`
}

// The contract being played, for the header: its terms with only what still applies to this hand,
// and what a second exchange or turn has already cost.
export function handTerms(state: HydratedViraGameState): ContractTerms | undefined {
    const { bid } = state
    if (bid === undefined) {
        return undefined
    }
    const definition = state.definition()
    return {
        title: contractName(bid.contract),
        lines: linesOf({
            Goal: `${goalOf(definition)}.`,
            Cards: cardsLeft(state, definition),
            'Or misär': state.mayDeclareMisar() ? orMisar(definition) : undefined,
            'Your hand': definition.kind === 'misar' ? openHand(definition) : undefined,
            Pinnar: pinnarNow(state, definition),
            Pool: poolNow(state, definition),
            Paid:
                state.omkopPinnar > 0
                    ? `${pinnarText(state.omkopPinnar)} to each opponent already.`
                    : undefined
        })
    }
}
