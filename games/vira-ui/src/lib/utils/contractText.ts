import {
    BidColour,
    Contract,
    definitionOf,
    Outcome,
    sameBid,
    SuitCategory,
    type ContractBid,
    type Settlement,
    type Suit
} from '@tabletop/vira'
import { suitName } from './cardFaces.js'

const ContractNames: Readonly<Record<Contract, string>> = {
    [Contract.Begar]: 'Begär',
    [Contract.Turne6]: 'Turné 6',
    [Contract.SevenSpel]: '7-spel',
    [Contract.Vingel6]: 'Vingel 6',
    [Contract.Gask0]: 'Gask 0',
    [Contract.Gok]: 'Gök',
    [Contract.Turne7]: 'Turné 7',
    [Contract.KopMisar1]: 'Köpmisär 1',
    [Contract.Gask1]: 'Gask 1',
    [Contract.EightSpel]: '8-spel',
    [Contract.Vingel7]: 'Vingel 7',
    [Contract.Turne8]: 'Turné 8',
    [Contract.KopMisar2]: 'Köpmisär 2',
    [Contract.Gask2]: 'Gask 2',
    [Contract.Solo6]: 'Solo 6',
    [Contract.Vingel8]: 'Vingel 8',
    [Contract.KopMisar3]: 'Köpmisär 3',
    [Contract.Gask3]: 'Gask 3',
    [Contract.NineSpel]: '9-spel',
    [Contract.KopMisar4]: 'Köpmisär 4',
    [Contract.Gask4]: 'Gask 4',
    [Contract.Tringel9]: 'Tringel 9',
    [Contract.KopMisar5]: 'Köpmisär 5',
    [Contract.Gask6]: 'Gask 6',
    [Contract.Solo7]: 'Solo 7',
    [Contract.KopMisar6]: 'Köpmisär 6',
    [Contract.Gask5]: 'Gask 5',
    [Contract.Solo8]: 'Solo 8',
    [Contract.Vira]: 'Vira',
    [Contract.SoloPetiteMisar]: 'Solo petite misär',
    [Contract.Solo9]: 'Solo 9',
    [Contract.SoloGrandeMisar]: 'Solo grande misär',
    [Contract.Solo10]: 'Solo 10',
    [Contract.SoloPetiteMisarOuverte]: 'Solo petite misär ouverte',
    [Contract.SoloPetiteMisarOuverteRoyale]: 'Solo petite misär ouverte royale',
    [Contract.Solo11]: 'Solo 11',
    [Contract.SoloGrandeMisarOuverte]: 'Solo grande misär ouverte',
    [Contract.SoloGrandeMisarOuverteRoyale]: 'Solo grande misär ouverte royale',
    [Contract.Solo12]: 'Solo 12',
    [Contract.SoloVira]: 'Solo vira'
}

const ColourNames: Readonly<Record<BidColour, string>> = {
    [BidColour.Plain]: 'plain',
    [BidColour.Colour]: 'in color',
    [BidColour.Preference]: 'in Preference'
}

const CategoryNames: Readonly<Record<SuitCategory, string>> = {
    [SuitCategory.Common]: 'Common',
    [SuitCategory.SecondPreference]: 'Second Preference',
    [SuitCategory.Preference]: 'Preference'
}

export function contractName(contract: Contract): string {
    return ContractNames[contract]
}

export function colourName(colour: BidColour): string {
    return ColourNames[colour]
}

export function categoryName(category: SuitCategory): string {
    return CategoryNames[category]
}

// "8-spel", "8-spel in color", "Solo grande misär". A plain bid is named without its colour.
export function bidText(bid: ContractBid): string {
    const name = contractName(bid.contract)
    return bid.colour === undefined || bid.colour === BidColour.Plain
        ? name
        : `${name} ${colourName(bid.colour)}`
}

// "8-spel in color, hearts trumps"; "Gask 2 as misär" for a gask played as a misär.
export function playedText(bid: ContractBid, trump: Suit | undefined, gaskMisar: boolean): string {
    if (gaskMisar) {
        return `${bidText(bid)} as misär`
    }
    return trump === undefined ? bidText(bid) : `${bidText(bid)}, ${suitName(trump)} trumps`
}

// The same in mid-sentence, where a comma would break it up: "8-spel in color (hearts trumps)".
export function playedInSentence(
    bid: ContractBid,
    trump: Suit | undefined,
    gaskMisar: boolean
): string {
    return gaskMisar || trump === undefined
        ? playedText(bid, trump, gaskMisar)
        : `${bidText(bid)} (${suitName(trump)} trumps)`
}

export function betarText(count: number): string {
    return count === 1 ? '1 bet' : `${count} betar`
}

export function pinnarText(count: number): string {
    return count === 1 ? '1 pinne' : `${count} pinnar`
}

export function tricksText(count: number): string {
    return count === 1 ? '1 trick' : `${count} tricks`
}

// A standing rather than a change: only a debt carries a sign.
export function balanceText(value: number): string {
    return value < 0 ? `−${-value}` : `${value}`
}

export function signed(value: number): string {
    return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'
}

// What a contract asks of the declarer: "take 8 tricks", "take no trick with 12 cards".
export function goalText(contract: Contract): string {
    const definition = definitionOf(contract)
    return definition.kind === 'suit'
        ? `take ${tricksText(definition.tricks)}`
        : `take no trick, playing ${definition.cards} cards`
}

// How a contract was lost: "one trick short", in misär "one trick taken", or "codille".
export function lossText(
    contract: Contract,
    outcome: Outcome,
    gaskMisar: boolean
): string | undefined {
    const misar = gaskMisar || definitionOf(contract).kind === 'misar'
    switch (outcome) {
        case Outcome.Won:
            return undefined
        case Outcome.Simple:
            return misar ? 'one trick taken' : 'one trick short'
        case Outcome.Codille:
            return 'codille'
    }
}

// The outcome on its own, with no contract named: "won", "lost, one trick short", "lost codille".
export function outcomeText(contract: Contract, outcome: Outcome, gaskMisar: boolean): string {
    const loss = lossText(contract, outcome, gaskMisar)
    if (loss === undefined) {
        return 'won'
    }
    return outcome === Outcome.Codille ? `lost ${loss}` : `lost, ${loss}`
}

// What the declarer may choose to upgrade the bid they won. The highest solo and gask have only
// their own bids in color and in Preference above them.
export function upgradeChoiceText(won: ContractBid, upgrades: readonly ContractBid[]): string {
    if (upgrades.some((bid) => bid.contract !== won.contract)) {
        return 'a higher one of its kind'
    }
    const higher = upgrades
        .filter((bid) => !sameBid(bid, won))
        .flatMap((bid) => (bid.colour === undefined ? [] : [colourName(bid.colour)]))
    return `it ${higher.join(' or ')}`
}

// What a settlement moves, from the declarer's side: "takes 1 bet from the pool and 2 pinnar from
// each opponent", or "pays 2 betar into the pool and 8 pinnar to each opponent". Begär in a Common
// suit pays no pinnar, and a win after omköp nothing from the pool.
export function settlementText({ poolBetar, pinnarPerOpponent }: Settlement): string {
    const takes = [
        ...(poolBetar > 0 ? [`${betarText(poolBetar)} from the pool`] : []),
        ...(pinnarPerOpponent > 0 ? [`${pinnarText(pinnarPerOpponent)} from each opponent`] : [])
    ]
    const pays = [
        ...(poolBetar < 0 ? [`${betarText(-poolBetar)} into the pool`] : []),
        ...(pinnarPerOpponent < 0 ? [`${pinnarText(-pinnarPerOpponent)} to each opponent`] : [])
    ]
    const clauses = [
        ...(takes.length > 0 ? [`takes ${takes.join(' and ')}`] : []),
        ...(pays.length > 0 ? [`pays ${pays.join(' and ')}`] : [])
    ]
    return clauses.length > 0 ? clauses.join(' and ') : 'neither pays nor takes anything'
}
