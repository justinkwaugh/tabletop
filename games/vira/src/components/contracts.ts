import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { Suit, SuitCategory, Suits, inTrumpOrder, partnerSuit } from './cards.js'

// In the order of the Stockholm table.
export enum Contract {
    Begar = 'begar',
    Turne6 = 'turne6',
    SevenSpel = 'sevenSpel',
    Vingel6 = 'vingel6',
    Gask0 = 'gask0',
    Gok = 'gok',
    Turne7 = 'turne7',
    KopMisar1 = 'kopMisar1',
    Gask1 = 'gask1',
    EightSpel = 'eightSpel',
    Vingel7 = 'vingel7',
    Turne8 = 'turne8',
    KopMisar2 = 'kopMisar2',
    Gask2 = 'gask2',
    Solo6 = 'solo6',
    Vingel8 = 'vingel8',
    KopMisar3 = 'kopMisar3',
    Gask3 = 'gask3',
    NineSpel = 'nineSpel',
    KopMisar4 = 'kopMisar4',
    Gask4 = 'gask4',
    Tringel9 = 'tringel9',
    KopMisar5 = 'kopMisar5',
    Gask6 = 'gask6',
    Solo7 = 'solo7',
    KopMisar6 = 'kopMisar6',
    Gask5 = 'gask5',
    Solo8 = 'solo8',
    Vira = 'vira',
    SoloPetiteMisar = 'soloPetiteMisar',
    Solo9 = 'solo9',
    SoloGrandeMisar = 'soloGrandeMisar',
    Solo10 = 'solo10',
    SoloPetiteMisarOuverte = 'soloPetiteMisarOuverte',
    SoloPetiteMisarOuverteRoyale = 'soloPetiteMisarOuverteRoyale',
    Solo11 = 'solo11',
    SoloGrandeMisarOuverte = 'soloGrandeMisarOuverte',
    SoloGrandeMisarOuverteRoyale = 'soloGrandeMisarOuverteRoyale',
    Solo12 = 'solo12',
    SoloVira = 'soloVira'
}

export const ContractSchema = Type.Enum(Contract)

// How the stock is used.
export enum StockUse {
    // Begär, the spel and köpmisär: the declarer exchanges part of the stock, the opponents the
    // rest.
    Purchase = 'purchase',
    // Turné, vingel and tringel: the declarer turns cards up for trumps, then exchanges like a
    // purchase.
    Turn = 'turn',
    // Vira, gask and gök: the declarer takes the whole stock.
    WholeStock = 'wholeStock',
    // Solo: only the opponents exchange.
    OpponentsOnly = 'opponentsOnly'
}

// When a misär declarer's hand is laid face up.
export enum Exposure {
    Closed = 'closed',
    // After the opponents' exchange, before the first lead.
    Ouverte = 'ouverte',
    // Before the opponents' exchange.
    Royale = 'royale'
}

// A won contract may be upgraded to a higher one of its type (Gallardo).
export enum UpgradeType {
    Solo = 'solo',
    KopMisar = 'kopMisar',
    Gask = 'gask'
}

// Betar to or from the pool.
export type PoolRates = {
    readonly won: number
    readonly lost: number
    readonly codille: number
}

type BaseDefinition = {
    readonly contract: Contract
    // Rank in the Stockholm bid table, 1 lowest to 40 highest.
    readonly rank: number
    readonly stock: StockUse
    readonly pool: PoolRates
    // After omköp, the second exchange; only contracts with a partial exchange have it.
    readonly secondExchangePool?: PoolRates
    readonly upgrade?: UpgradeType
    // Gask: the cards of their hand the declarer keeps before taking the whole stock.
    readonly keep?: number
}

// Gask 0 to 4 bid plain may be played as a misär instead.
export type GaskMisar = {
    readonly cards: 11 | 12 | 13
    readonly exposure: Exposure
}

export type SuitContractDefinition = BaseDefinition & {
    readonly kind: 'suit'
    readonly tricks: number
    // Turné, vingel, tringel: the cards turned up for trumps. They are not bid in colour.
    readonly turned?: 1 | 2 | 3
    readonly pinnar: Readonly<Record<SuitCategory, number>>
    readonly misar?: GaskMisar
}

export type MisarContractDefinition = BaseDefinition & {
    readonly kind: 'misar'
    // The cards the declarer plays with.
    readonly cards: 11 | 12 | 13
    readonly exposure: Exposure
    readonly pinnar: number
    // Köpmisär: the exact number of cards the declarer exchanges.
    readonly buy?: number
}

export type ContractDefinition = SuitContractDefinition | MisarContractDefinition

const SimpleGame: PoolRates = { won: 1, lost: 1, codille: 2 }
const SecondExchange: PoolRates = { won: 0, lost: 3, codille: 5 }

function rates(won: number, lost: number, codille: number): PoolRates {
    return { won, lost, codille }
}

function pinnar(common: number, second: number, preference: number) {
    return {
        [SuitCategory.Common]: common,
        [SuitCategory.SecondPreference]: second,
        [SuitCategory.Preference]: preference
    }
}

function purchase(contract: Contract, rank: number, tricks: number, rates: number[]) {
    const [common = 0, second = 0, preference = 0] = rates
    return {
        contract,
        rank,
        kind: 'suit',
        stock: StockUse.Purchase,
        tricks,
        pool: SimpleGame,
        secondExchangePool: SecondExchange,
        pinnar: pinnar(common, second, preference)
    } as const satisfies SuitContractDefinition
}

// Turné, vingel and tringel, with their own pool columns where the table gives them.
function turned(
    contract: Contract,
    rank: number,
    cards: 1 | 2 | 3,
    tricks: number,
    pinnarRates: number[],
    pool: PoolRates = SimpleGame,
    secondExchangePool: PoolRates = SecondExchange
) {
    const [common = 0, second = 0, preference = 0] = pinnarRates
    return {
        contract,
        rank,
        kind: 'suit',
        stock: StockUse.Turn,
        tricks,
        turned: cards,
        pool,
        secondExchangePool,
        pinnar: pinnar(common, second, preference)
    } as const satisfies SuitContractDefinition
}

function solo(contract: Contract, rank: number, tricks: number, rates: number[]) {
    const [common = 0, second = 0, preference = 0] = rates
    return {
        contract,
        rank,
        kind: 'suit',
        stock: StockUse.OpponentsOnly,
        tricks,
        pool: SimpleGame,
        upgrade: UpgradeType.Solo,
        pinnar: pinnar(common, second, preference)
    } as const satisfies SuitContractDefinition
}

// Köpmisär: the declarer buys exactly `buy` cards and plays a closed misär.
function kopMisar(contract: Contract, rank: number, buy: number, cards: 11 | 12, rate: number) {
    return {
        contract,
        rank,
        kind: 'misar',
        stock: StockUse.Purchase,
        buy,
        cards,
        exposure: Exposure.Closed,
        pool: SimpleGame,
        secondExchangePool: SecondExchange,
        upgrade: UpgradeType.KopMisar,
        pinnar: rate
    } as const satisfies MisarContractDefinition
}

function soloMisar(
    contract: Contract,
    rank: number,
    cards: 12 | 13,
    exposure: Exposure,
    rate: number
) {
    return {
        contract,
        rank,
        kind: 'misar',
        stock: StockUse.OpponentsOnly,
        cards,
        exposure,
        pool: SimpleGame,
        pinnar: rate
    } as const satisfies MisarContractDefinition
}

function gask(
    contract: Contract,
    rank: number,
    keep: number,
    tricks: number,
    rates: number[],
    misar?: GaskMisar
) {
    const [common = 0, second = 0, preference = 0] = rates
    return {
        contract,
        rank,
        kind: 'suit',
        stock: StockUse.WholeStock,
        keep,
        tricks,
        pool: SimpleGame,
        upgrade: UpgradeType.Gask,
        pinnar: pinnar(common, second, preference),
        ...(misar === undefined ? {} : { misar })
    } as const satisfies SuitContractDefinition
}

function gaskMisar(cards: 11 | 12 | 13, exposure: Exposure): GaskMisar {
    return { cards, exposure }
}

// The Stockholm Vira Society's table (Pagat), for the contracts offered so far. Turné 8, vingel 8
// and tringel 9 won after a second turn take 1 bet, as in Gallardo's (Sydgöken) table; Pagat's copy
// of the Stockholm table has 0 for turné 8 and vingel 8 (a ruling, confirmed 2026-12-22).
export const Contracts: readonly ContractDefinition[] = [
    purchase(Contract.Begar, 1, 6, [0, 0, 1]),
    turned(Contract.Turne6, 2, 1, 6, [0, 0, 1]),
    purchase(Contract.SevenSpel, 3, 7, [0, 0, 1]),
    turned(Contract.Vingel6, 4, 2, 6, [0, 1, 1], rates(1, 2, 4), rates(0, 6, 10)),
    gask(Contract.Gask0, 5, 0, 7, [0, 0, 1], gaskMisar(11, Exposure.Closed)),
    {
        contract: Contract.Gok,
        rank: 6,
        kind: 'misar',
        stock: StockUse.WholeStock,
        cards: 13,
        exposure: Exposure.Ouverte,
        pool: rates(1, 2, 4),
        pinnar: 0
    },
    turned(Contract.Turne7, 7, 1, 7, [0, 1, 1]),
    kopMisar(Contract.KopMisar1, 8, 1, 11, 0),
    gask(Contract.Gask1, 9, 1, 8, [0, 0, 1], gaskMisar(12, Exposure.Closed)),
    purchase(Contract.EightSpel, 10, 8, [0, 1, 1]),
    turned(Contract.Vingel7, 11, 2, 7, [1, 1, 3], rates(1, 2, 4), rates(0, 6, 10)),
    turned(Contract.Turne8, 12, 1, 8, [1, 1, 3], rates(2, 1, 2), rates(1, 3, 5)),
    kopMisar(Contract.KopMisar2, 13, 2, 12, 0),
    gask(Contract.Gask2, 14, 2, 9, [0, 1, 1], gaskMisar(13, Exposure.Closed)),
    solo(Contract.Solo6, 15, 6, [0, 1, 1]),
    turned(Contract.Vingel8, 16, 2, 8, [1, 3, 5], rates(2, 2, 4), rates(1, 6, 10)),
    kopMisar(Contract.KopMisar3, 17, 3, 12, 0),
    gask(Contract.Gask3, 18, 3, 10, [0, 1, 2], gaskMisar(12, Exposure.Ouverte)),
    purchase(Contract.NineSpel, 19, 9, [1, 1, 3]),
    kopMisar(Contract.KopMisar4, 20, 4, 12, 1),
    gask(Contract.Gask4, 21, 4, 11, [1, 1, 3], gaskMisar(13, Exposure.Ouverte)),
    turned(Contract.Tringel9, 22, 3, 9, [3, 5, 11], rates(3, 3, 6), rates(1, 9, 15)),
    kopMisar(Contract.KopMisar5, 23, 5, 12, 1),
    gask(Contract.Gask6, 24, 6, 12, [1, 2, 4]),
    solo(Contract.Solo7, 25, 7, [0, 1, 2]),
    kopMisar(Contract.KopMisar6, 26, 6, 12, 1),
    gask(Contract.Gask5, 27, 5, 12, [1, 3, 5]),
    solo(Contract.Solo8, 28, 8, [1, 2, 4]),
    {
        contract: Contract.Vira,
        rank: 29,
        kind: 'suit',
        stock: StockUse.WholeStock,
        tricks: 13,
        pool: SimpleGame,
        pinnar: pinnar(2, 4, 8)
    },
    soloMisar(Contract.SoloPetiteMisar, 30, 12, Exposure.Closed, 2),
    solo(Contract.Solo9, 31, 9, [2, 4, 8]),
    soloMisar(Contract.SoloGrandeMisar, 32, 13, Exposure.Closed, 4),
    solo(Contract.Solo10, 33, 10, [4, 8, 16]),
    soloMisar(Contract.SoloPetiteMisarOuverte, 34, 12, Exposure.Ouverte, 8),
    soloMisar(Contract.SoloPetiteMisarOuverteRoyale, 35, 12, Exposure.Royale, 16),
    solo(Contract.Solo11, 36, 11, [8, 16, 32]),
    soloMisar(Contract.SoloGrandeMisarOuverte, 37, 13, Exposure.Ouverte, 24),
    soloMisar(Contract.SoloGrandeMisarOuverteRoyale, 38, 13, Exposure.Royale, 32),
    solo(Contract.Solo12, 39, 12, [16, 32, 64]),
    solo(Contract.SoloVira, 40, 13, [32, 64, 128])
]

const DefinitionsByContract: ReadonlyMap<Contract, ContractDefinition> = new Map(
    Contracts.map((definition) => [definition.contract, definition])
)

export function definitionOf(contract: Contract): ContractDefinition {
    const definition = DefinitionsByContract.get(contract)
    assertExists(definition, `No contract ${contract}`)
    return definition
}

// A gask played as a misär: no trumps, and the pinnar of the table's first column (Gallardo).
export function gaskMisarDefinition(definition: ContractDefinition): MisarContractDefinition {
    assert(definition.kind === 'suit', `${definition.contract} is not a gask`)
    const misar = definition.misar
    assertExists(misar, `${definition.contract} cannot be played as a misär`)
    return {
        contract: definition.contract,
        rank: definition.rank,
        kind: 'misar',
        stock: definition.stock,
        pool: definition.pool,
        ...(definition.upgrade === undefined ? {} : { upgrade: definition.upgrade }),
        ...(definition.keep === undefined ? {} : { keep: definition.keep }),
        cards: misar.cards,
        exposure: misar.exposure,
        pinnar: definition.pinnar[SuitCategory.Common]
    }
}

// The contract as played: a gask played as a misär takes the misär's definition.
export function playedDefinition(contract: Contract, gaskMisar: boolean): ContractDefinition {
    const definition = definitionOf(contract)
    return gaskMisar ? gaskMisarDefinition(definition) : definition
}

// Pagat: only a gask bid plain may be played as a misär.
export function mayPlayGaskMisar(bid: ContractBid): boolean {
    const definition = definitionOf(bid.contract)
    return (
        definition.kind === 'suit' &&
        definition.misar !== undefined &&
        bid.colour === BidColour.Plain
    )
}

export function isSuitContract(contract: Contract): boolean {
    return definitionOf(contract).kind === 'suit'
}

// A suit contract is bid plain, in colour or in Preference, unless the turned cards decide trumps.
export function takesColour(contract: Contract): boolean {
    const definition = definitionOf(contract)
    return definition.kind === 'suit' && definition.turned === undefined
}

// In the bidding a suit contract is made plain, in colour (Preference or Second Preference trumps)
// or in Preference, each outbidding the one before.
export enum BidColour {
    Plain = 'plain',
    Colour = 'colour',
    Preference = 'preference'
}

export const BidColourSchema = Type.Enum(BidColour)

const BidColours: readonly BidColour[] = [BidColour.Plain, BidColour.Colour, BidColour.Preference]

export type ContractBid = Type.Static<typeof ContractBid>
export const ContractBid = Type.Object({
    contract: ContractSchema,
    // Suit contracts only.
    colour: Type.Optional(BidColourSchema)
})

export function isWellFormedBid(bid: ContractBid): boolean {
    return takesColour(bid.contract) === (bid.colour !== undefined)
}

export function bidValue(bid: ContractBid): number {
    return (
        definitionOf(bid.contract).rank * BidColours.length +
        (bid.colour === undefined ? 0 : BidColours.indexOf(bid.colour))
    )
}

export function sameBid(a: ContractBid, b: ContractBid): boolean {
    return a.contract === b.contract && a.colour === b.colour
}

// Every bid, lowest first.
export const BidLadder: readonly ContractBid[] = Contracts.flatMap((definition) =>
    takesColour(definition.contract)
        ? BidColours.map((colour) => ({ contract: definition.contract, colour }))
        : [{ contract: definition.contract }]
)

// What the game was set up to offer.
export type BidOptions = { readonly tringel: boolean }

// The bids offered in a game set up with `options`, lowest first.
export function offeredBids(options: BidOptions): ContractBid[] {
    return BidLadder.filter((bid) => options.tringel || bid.contract !== Contract.Tringel9)
}

export function trumpsAllowed(colour: BidColour, preference: Suit): Suit[] {
    switch (colour) {
        case BidColour.Plain:
            return inTrumpOrder(Suits, preference)
        case BidColour.Colour:
            return [partnerSuit(preference), preference]
        case BidColour.Preference:
            return [preference]
    }
}
