import type { GameAction } from '@tabletop/common'
import {
    AuctionKind,
    SkipReason,
    isAwardShare,
    isBuildTrack,
    isBuildWesternBuild,
    isChooseGrowth,
    isDelegateBuild,
    isDrawCard,
    isFinalPayoff,
    isOfferShare,
    isPassBid,
    isPayDividends,
    isPlaceBid,
    isPlayCard,
    isRollGrowth,
    isSkipAction,
    type CardKind,
    type PrairieMap,
    type RailroadId,
    type ShareSale
} from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'
import { CARD_LOOK } from './cards.js'
import { railroadDefinition } from './railroads.js'

// A description reads as text with players, railroads, cards and dice spliced in.
export type DescriptionSegment =
    | string
    | { playerId: string }
    | { railroadId: RailroadId }
    | { card: CardKind; drawn: boolean }
    | { dice: readonly [number, number] }
export type Description = DescriptionSegment[]

const SKIPPED: Record<SkipReason, string> = {
    [SkipReason.NoRailroadCanBuild]: 'found no railroad able to build',
    [SkipReason.NothingToOffer]: 'had no share to offer',
    [SkipReason.NoUnsoldShare]: 'found no unsold share to offer'
}

// One segment reads "A–B"; two that meet read as the path through them, "A–B–C".
export function buildPath(map: PrairieMap, linkIds: readonly string[]): string {
    const name = (cityId: string) => map.city(cityId).name
    const [first, second] = linkIds.map((linkId) => map.link(linkId).ends)
    if (!second) {
        return first.map(name).join('–')
    }
    const shared = first.find((cityId) => second.includes(cityId))
    if (!shared) {
        return [first, second].map((ends) => ends.map(name).join('–')).join(' and ')
    }
    const start = first.find((cityId) => cityId !== shared) ?? shared
    const end = second.find((cityId) => cityId !== shared) ?? shared
    return [start, shared, end].map(name).join('–')
}

function perShareRates(
    rates: readonly { railroadId: RailroadId; perShare: number }[]
): Description {
    return rates.flatMap((rate, index) => [
        ...(index > 0 ? [', '] : []),
        { railroadId: rate.railroadId },
        ` $${rate.perShare}`
    ])
}

function grewText(map: PrairieMap, dice: readonly [number, number], cityId?: string): string {
    if (cityId) {
        return `${map.city(cityId).name} grew`
    }
    const row = map.growthRow(dice[0] * 10 + dice[1])
    return `${map.city(row.primaryId).name} and ${map.city(row.secondaryId).name} have grown`
}

// Dividends and the final payoff are the table's, so their lines name no player.
export function namesActor(action: GameAction): boolean {
    return action.playerId !== undefined && !isPayDividends(action) && !isFinalPayoff(action)
}

// An action as one line: the player who acted, then what they did. Every line follows this one
// rule wherever it is shown, so a player reads the same inside a turn as anywhere else; only the
// table's dividends and final payoff name no one.
export function actionLine(map: PrairieMap, action: GameAction): Description {
    const actor: Description =
        action.playerId !== undefined && namesActor(action)
            ? [{ playerId: action.playerId }, ' ']
            : []
    return [...actor, ...describeAction(map, action)]
}

// What the action did, from its input and metadata only, never from its patches. It reads after
// the acting player's name, which `actionLine` adds.
export function describeAction(map: PrairieMap, action: GameAction): Description {
    if (isPlaceBid(action)) {
        return [`bid $${action.amount}`]
    }
    if (isPassBid(action)) {
        return ['passed']
    }
    if (isPlayCard(action)) {
        return ['played ', { card: action.kind, drawn: false }]
    }
    if (isDrawCard(action)) {
        return action.metadata
            ? ['drew ', { card: action.metadata.kind, drawn: true }]
            : ['drew a card']
    }
    if (isRollGrowth(action)) {
        const roll = action.metadata
        return roll
            ? ['rolled ', { dice: roll.dice }, ` · ${grewText(map, roll.dice, roll.cityId)}`]
            : ['rolled for growth']
    }
    if (isChooseGrowth(action)) {
        return [`chose ${map.city(action.cityId).name} to grow`]
    }
    if (isDelegateBuild(action)) {
        return [
            'chose ',
            { railroadId: action.railroadId },
            ' for ',
            { playerId: action.builderId },
            ' to build'
        ]
    }
    if (isBuildTrack(action)) {
        const cost = action.metadata?.cost
        const price = cost === undefined ? [] : [cost === 0 ? ' · free' : ` · $${cost}`]
        return [
            `built ${buildPath(map, action.linkIds)} for `,
            { railroadId: action.railroadId },
            ...price
        ]
    }
    if (isBuildWesternBuild(action)) {
        const row =
            boardLayout(map).westernBoxes.find((box) => box.id === action.boxId)?.row ??
            action.boxId
        const metadata = action.metadata
        return [
            `made a Western Build in box ${row} for `,
            { railroadId: action.railroadId },
            ...(metadata ? [` · $${metadata.cost}`] : []),
            ...(metadata && metadata.perShare > 0
                ? [` · each share paid $${metadata.perShare}`]
                : [])
        ]
    }
    if (isOfferShare(action)) {
        const minimum = action.metadata ? [` · minimum bid $${action.metadata.minimum}`] : []
        return action.ownShare
            ? ['offered a held share of ', { railroadId: action.railroadId }, ...minimum]
            : ['offered a share of ', { railroadId: action.railroadId }, ...minimum]
    }
    if (isSkipAction(action)) {
        return [SKIPPED[action.reason]]
    }
    if (isAwardShare(action)) {
        const railroadId = action.metadata?.sale.railroadId
        return railroadId
            ? ['opened ', { railroadId }, ' · nobody can afford to bid']
            : ['opened an auction nobody can afford to bid in']
    }
    if (isPayDividends(action)) {
        const metadata = action.metadata
        return metadata
            ? [`Dividend ${metadata.dividendNumber} per share: `, ...perShareRates(metadata.rates)]
            : ['Dividends paid']
    }
    if (isFinalPayoff(action)) {
        const metadata = action.metadata
        return metadata
            ? ['Final payoff per share: ', ...perShareRates(metadata.rates)]
            : ['Final payoff paid']
    }
    return [action.type]
}

export function actionSale(action: GameAction): ShareSale | undefined {
    if (isPlaceBid(action) || isPassBid(action) || isOfferShare(action) || isAwardShare(action)) {
        return action.metadata?.sale
    }
    return undefined
}

export function withdrawnBidders(action: GameAction): string[] {
    if (isPlaceBid(action) || isOfferShare(action)) {
        return action.metadata?.withdrawnPlayerIds ?? []
    }
    return []
}

// The lines an action's outcome adds under it: the bidders who could not afford to go on, a
// sale, and a build's new income.
export function actionResults(action: GameAction): Description[] {
    const results: Description[] = withdrawnBidders(action).map((playerId) => [
        { playerId },
        ' cannot afford to bid'
    ])
    const sale = actionSale(action)
    if (sale) {
        results.push(saleDescription(sale))
    }
    if (isBuildTrack(action) && action.metadata) {
        results.push([{ railroadId: action.railroadId }, ` income $${action.metadata.income}`])
    }
    return results
}

export function saleDescription(sale: ShareSale): Description {
    const railroad = { railroadId: sale.railroadId }
    if (sale.buyerId === undefined) {
        return ['nobody bought the ', railroad, ' share']
    }
    if (sale.price === 0 && sale.kind !== AuctionKind.OfferStock) {
        return [{ playerId: sale.buyerId }, ' took the ', railroad, ' share free']
    }
    return [{ playerId: sale.buyerId }, ' bought the ', railroad, ` share for $${sale.price}`]
}

// "You" is plural in form, so a lone winner who is the viewer takes "win".
export function winVerb(winnerIds: readonly string[], myPlayerId: string | undefined): string {
    if (winnerIds.length > 1) {
        return 'share the win'
    }
    return winnerIds[0] === myPlayerId ? 'win' : 'wins'
}

export type Reader = {
    viewerId: string | undefined
    nameOf: (playerId: string) => string
}

// The viewer reads "You" at the start of a line and "you" after it; others read the name.
export function playerLabel(playerId: string, index: number, reader: Reader): string {
    if (playerId !== reader.viewerId) {
        return reader.nameOf(playerId)
    }
    return index === 0 ? 'You' : 'you'
}

// The description as plain text, as the viewer reads it.
export function descriptionText(description: Description, reader: Reader): string {
    return description
        .map((segment, index) => {
            if (typeof segment === 'string') {
                return segment
            }
            if ('playerId' in segment) {
                return playerLabel(segment.playerId, index, reader)
            }
            if ('railroadId' in segment) {
                return railroadDefinition(segment.railroadId).shortName
            }
            if ('card' in segment) {
                return CARD_LOOK[segment.card].short
            }
            return segment.dice.join(' · ')
        })
        .join('')
}
