import {
    BidColour,
    Contract,
    Contracts,
    offeredBids,
    sameBid,
    SuitCategory,
    StockUse,
    type BidOptions,
    type ContractBid,
    type ContractDefinition,
    type PoolRates
} from '@tabletop/vira'
import { betarText, bidText, categoryName, contractName, pinnarText } from './contractText.js'

// The bid table's columns: a suit bid is made plain, in colour or in Preference, and pays the pinnar
// of the trumps named, Common, Second Preference or Preference.
export const ColourColumns: readonly { colour: BidColour; category: SuitCategory }[] = [
    { colour: BidColour.Plain, category: SuitCategory.Common },
    { colour: BidColour.Colour, category: SuitCategory.SecondPreference },
    { colour: BidColour.Preference, category: SuitCategory.Preference }
]

// A suit bid's cell pays the pinnar of its column. A turné, vingel or tringel is one bid across the
// three columns, paying the pinnar of the trumps turned (`turnedPinnar`, Common to Preference).
export type BidCell = {
    bid: ContractBid
    pinnar: number
    category?: SuitCategory
    turnedPinnar?: readonly number[]
    // Gask 0 to 4 bid plain may be played as a misär, at the same pinnar.
    orMisar?: true
}

export type BidRow = {
    contract: Contract
    // The contract's place in the Stockholm table, which orders every bid.
    rank: number
    name: string
    pool: PoolRates
    cells: BidCell[]
}

// `title` heads the group, `name` where room is short; `rowTitle` stands beside a single contract.
export type BidGroup = {
    kind: BidGroupKind
    name: string
    title: string
    rowTitle: string
    rows: BidRow[]
}

function rowOf(definition: ContractDefinition): BidRow {
    const { contract, rank } = definition
    if (definition.kind === 'misar') {
        return {
            contract,
            rank,
            name: contractName(contract),
            pool: definition.pool,
            cells: [{ bid: { contract }, pinnar: definition.pinnar }]
        }
    }
    if (definition.turned !== undefined) {
        return {
            contract,
            rank,
            name: contractName(contract),
            pool: definition.pool,
            cells: [
                {
                    bid: { contract },
                    pinnar: definition.pinnar[SuitCategory.Common],
                    turnedPinnar: ColourColumns.map(({ category }) => definition.pinnar[category])
                }
            ]
        }
    }
    return {
        contract,
        rank,
        name: contractName(contract),
        pool: definition.pool,
        cells: ColourColumns.map(({ colour, category }) => ({
            bid: { contract, colour },
            pinnar: definition.pinnar[category],
            category,
            ...(definition.misar !== undefined && colour === BidColour.Plain
                ? { orMisar: true as const }
                : {})
        }))
    }
}

export enum BidGroupKind {
    WithStock = 'withStock',
    Turned = 'turned',
    KopMisar = 'kopMisar',
    Gask = 'gask',
    Solo = 'solo',
    SoloMisar = 'soloMisar'
}

function groupOf(definition: ContractDefinition): BidGroupKind {
    switch (definition.stock) {
        case StockUse.Turn:
            return BidGroupKind.Turned
        case StockUse.WholeStock:
            return BidGroupKind.Gask
    }
    if (definition.kind === 'misar') {
        return definition.stock === StockUse.Purchase
            ? BidGroupKind.KopMisar
            : BidGroupKind.SoloMisar
    }
    return definition.stock === StockUse.OpponentsOnly ? BidGroupKind.Solo : BidGroupKind.WithStock
}

// Gallardo's names for the groups, in the order of his table: "Positive buy contracts" over the
// group, "Positive buy contract" beside one of them. Positive contracts are for tricks, negative
// ones for none.
const GroupNames: readonly [BidGroupKind, string][] = [
    [BidGroupKind.WithStock, 'Positive buy'],
    [BidGroupKind.Turned, 'Gambling'],
    [BidGroupKind.KopMisar, 'Negative buy'],
    [BidGroupKind.Gask, 'Gask'],
    [BidGroupKind.Solo, 'Positive solo'],
    [BidGroupKind.SoloMisar, 'Negative solo']
]

// The columns a row's cells span: a turned contract's one cell spans all three.
export function spanOf(row: BidRow): number {
    return row.cells.reduce((count, cell) => count + (cell.turnedPinnar?.length ?? 1), 0)
}

// The contracts the game offers, grouped as on a printed bid table, each in rank order.
export function bidTable(options: BidOptions): BidGroup[] {
    const offered = new Set(offeredBids(options).map((bid) => bid.contract))
    return GroupNames.map(([kind, name]) => ({
        kind,
        name,
        title: `${name} contracts`,
        rowTitle: `${name} contract`,
        rows: Contracts.filter(
            (definition) => offered.has(definition.contract) && groupOf(definition) === kind
        ).map(rowOf)
    }))
}

// Ray Gallardo's layout of the printed table, for the bid menu on wide screens: each group keeps
// its columns, and a contract starts a new band unless its group lies to the right of the last one
// placed, so the table reads band by band from 1 to 40. The negative solos are tucked under the
// positive buys and the gambling contracts, which end before they start, their heading on the band before the first of them.
export const RankedSlots = [
    BidGroupKind.WithStock,
    BidGroupKind.Turned,
    BidGroupKind.KopMisar,
    BidGroupKind.Gask,
    BidGroupKind.Solo
] as const

export type RankedBand = {
    // The contract in each slot of RankedSlots, if any.
    slots: (BidRow | undefined)[]
    misar?: BidRow
    misarHeading?: true
}

export function rankedBands(groups: readonly BidGroup[]): RankedBand[] {
    const placed = groups
        .flatMap((group) =>
            group.rows.map((row) => ({
                row,
                slot: group.kind === BidGroupKind.SoloMisar ? 0 : RankedSlots.indexOf(group.kind),
                misar: group.kind === BidGroupKind.SoloMisar
            }))
        )
        .sort((a, b) => a.row.rank - b.row.rank)
    const bands: RankedBand[] = []
    let last = Infinity
    for (const { row, slot, misar } of placed) {
        let band = bands.at(-1)
        const taken = band !== undefined && (misar ? band.misar : band.slots[slot]) !== undefined
        if (band === undefined || slot <= last || taken) {
            band = { slots: RankedSlots.map(() => undefined) }
            bands.push(band)
        }
        if (misar) {
            band.misar = row
        } else {
            band.slots[slot] = row
        }
        last = slot
    }
    const before = bands[bands.findIndex((band) => band.misar !== undefined) - 1]
    if (before) {
        before.misarHeading = true
    }
    return bands
}

// The bands a phone shows: those with a bid open to the player, so the table starts near the bids
// they can make. The negative solos' heading stays with them.
export function openBands(
    bands: readonly RankedBand[],
    open: readonly ContractBid[]
): RankedBand[] {
    const isOpen = (row: BidRow | undefined) =>
        row !== undefined && row.cells.some((cell) => open.some((bid) => sameBid(bid, cell.bid)))
    const misarOpen = bands.some((band) => isOpen(band.misar))
    return bands.filter(
        (band) =>
            isOpen(band.misar) ||
            band.slots.some(isOpen) ||
            (band.misarHeading === true && misarOpen)
    )
}

// A contract's name in a phone's narrow column, under its group's heading.
export function shortName({ name }: BidRow): string {
    const short = name.replace('Köpmisär', 'Köpm.').replace(/^Solo (.*) misär/, '$1')
    return short.charAt(0).toUpperCase() + short.slice(1)
}

// A cell's tooltip: what the bid pays. "8-spel in colour: 1 pinne from or to each opponent with
// Second Preference trumps. Pool: won +1 bet, lost −1 bet, codille −2 betar".
export function cellTitle(row: BidRow, cell: BidCell): string {
    const pinnar =
        cell.turnedPinnar === undefined
            ? `${pinnarText(cell.pinnar)} from or to each opponent`
            : `${cell.turnedPinnar.join(', ').replace(/, ([^,]*)$/, ' or $1')} pinnar from or to each opponent`
    const trumps =
        cell.turnedPinnar !== undefined
            ? ' with Common, Second Preference or Preference trumps turned'
            : cell.category === undefined
              ? ''
              : ` with ${categoryName(cell.category)} trumps${cell.orMisar ? ' or as a misär' : ''}`
    const { won, lost, codille } = row.pool
    const pool = `Pool: won +${betarText(won)}, lost −${betarText(lost)}, codille −${betarText(codille)}`
    return `${bidText(cell.bid)}: ${pinnar}${trumps}. ${pool}`
}
