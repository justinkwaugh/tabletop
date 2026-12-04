import type { GameAction } from '@tabletop/common'
import {
    HexKind,
    RailroadId,
    isAwardShare,
    isBuildTrack,
    isCapitalize,
    isCompleteExpansion,
    isDevelop,
    isEndExpansion,
    isExpand,
    isOpenWabash,
    isPassBid,
    isPayChicagoDividend,
    isPayGeneralDividends,
    isPlaceBid,
    mapHex,
    railroadDefinition,
    type DevelopmentEffect,
    type ExpansionResult,
    type HexId,
    type ShareSale
} from '@tabletop/wabash-cannonball'
import { END_LABELS } from './gameEnd.js'

export type DescriptionSegment = string | { playerId: string } | { railroadId: RailroadId }
export type Description = DescriptionSegment[]

export function capitalised(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1)
}

// A description under a heading that already names the seat acting: that seat dropped where it
// opens the line, and the words after it capitalised ("Offered a B&O share").
export function withoutActor(description: Description, actor: string): Description {
    const [first, second, ...rest] = description
    if (
        !first ||
        typeof first === 'string' ||
        !('playerId' in first) ||
        first.playerId !== actor ||
        typeof second !== 'string'
    ) {
        return description
    }
    return [capitalised(second.trimStart()), ...rest]
}

const KIND_NAMES: Partial<Record<HexKind, string>> = {
    [HexKind.Farm]: 'farm',
    [HexKind.Timber]: 'timber',
    [HexKind.Mine]: 'mine'
}

// A hex by its city name, or by its kind for open country.
export function hexName(hexId: HexId): string {
    const hex = mapHex(hexId)
    return hex.name ?? KIND_NAMES[hex.kind] ?? hex.kind
}

function saleDescription(sale: ShareSale): Description {
    return sale.price === 0
        ? [
              { playerId: sale.buyerId },
              ' took a ',
              { railroadId: sale.railroadId },
              ' share for nothing'
          ]
        : [
              { playerId: sale.buyerId },
              ' bought a ',
              { railroadId: sale.railroadId },
              ` share for $${sale.price}`
          ]
}

function expansionEnd(result: ExpansionResult): Description {
    return [
        { railroadId: result.railroadId },
        ` built ${result.built.length}`,
        ...(result.enteredChicago ? [' · reached Chicago'] : [])
    ]
}

// One line, built from the action's input and metadata only.
export function describeAction(action: GameAction): Description {
    if (isPlaceBid(action)) {
        return [{ playerId: action.playerId }, ` bid $${action.amount}`]
    }
    if (isPassBid(action)) {
        return [{ playerId: action.playerId }, ' passed']
    }
    if (isAwardShare(action)) {
        return action.metadata ? saleDescription(action.metadata.sale) : ['Share awarded']
    }
    if (isCapitalize(action)) {
        return action.railroadId
            ? [
                  { playerId: action.playerId },
                  ' offered a ',
                  { railroadId: action.railroadId },
                  ' share'
              ]
            : [{ playerId: action.playerId }, ' offered no share']
    }
    if (isDevelop(action)) {
        return [
            { playerId: action.playerId },
            ` developed ${action.hexId ? hexName(action.hexId) : 'nothing'}`
        ]
    }
    if (isExpand(action)) {
        return action.railroadId
            ? [
                  { playerId: action.playerId },
                  ' chose ',
                  { railroadId: action.railroadId },
                  ' to build'
              ]
            : [{ playerId: action.playerId }, ' built nothing']
    }
    if (isBuildTrack(action)) {
        const result = action.metadata
        return result
            ? [
                  { railroadId: result.railroadId },
                  ` track in ${hexName(action.hexId)} $${result.cost}`
              ]
            : [{ playerId: action.playerId }, ` built in ${hexName(action.hexId)}`]
    }
    if (isEndExpansion(action)) {
        const result = action.metadata
        return [
            { playerId: action.playerId },
            ' ended the expansion',
            ...(result ? [' · ', ...expansionEnd(result)] : [])
        ]
    }
    if (isCompleteExpansion(action)) {
        return action.metadata ? expansionEnd(action.metadata) : ['Expansion complete']
    }
    if (isPayChicagoDividend(action)) {
        const paid = action.metadata
        return paid
            ? [
                  { railroadId: paid.railroadId },
                  ` reached Chicago · Chicago Dividend $${paid.perShare} a share`
              ]
            : ['Chicago Dividend']
    }
    if (isOpenWabash(action)) {
        const opened = action.metadata
        const start = hexName(railroadDefinition(RailroadId.Wabash).startHexId)
        return [
            { railroadId: RailroadId.Wabash },
            ` opens at ${start}`,
            ...(opened ? [` · income $${opened.income}`] : [])
        ]
    }
    if (isPayGeneralDividends(action)) {
        // Which General Dividends these are, as the Action records it.
        const cycle = action.metadata?.cycle
        return [cycle === undefined ? 'General Dividends' : `General Dividends ${cycle}`]
    }
    return [action.type]
}

function joined(parts: Description[]): Description {
    return parts.flatMap((part, index) => (index === 0 ? part : [' · ', ...part]))
}

function effectParts(effect: DevelopmentEffect): Description {
    const gains = [
        ...(effect.income > 0 ? [`+$${effect.income} income`] : []),
        ...(effect.treasury > 0 ? [`+$${effect.treasury}`] : [])
    ]
    return [{ railroadId: effect.railroadId }, ` ${gains.join(' ')}`]
}

// Each player's total from a list of payouts, in the order they were paid.
function playerTotals(payouts: readonly { playerId: string; amount: number }[]): Description {
    const totals = new Map<string, number>()
    for (const payout of payouts) {
        totals.set(payout.playerId, (totals.get(payout.playerId) ?? 0) + payout.amount)
    }
    return joined([...totals].map(([playerId, total]) => [{ playerId }, ` +$${total}`]))
}

// The lines under an action: who gained what, from its metadata.
export function actionResults(action: GameAction): Description[] {
    if (isDevelop(action) && action.metadata) {
        const { effects, industryStep } = action.metadata
        const lines: Description[] = []
        if (effects.length > 0) lines.push(joined(effects.map(effectParts)))
        if (industryStep && action.hexId) {
            lines.push([`${hexName(action.hexId)} to ${industryStep.to}`])
        }
        return lines
    }
    if (isPayChicagoDividend(action) && action.metadata && action.metadata.payouts.length > 0) {
        return [playerTotals(action.metadata.payouts)]
    }
    if (isPayGeneralDividends(action) && action.metadata) {
        const { rates, payouts, endConditions, detroitStep } = action.metadata
        const paying = rates.filter((rate) => rate.perShare > 0)
        const lines: Description[] = []
        if (paying.length > 0) {
            lines.push(
                joined(
                    paying.map((rate) => [
                        { railroadId: rate.railroadId },
                        ` $${rate.perShare} a share`
                    ])
                )
            )
        }
        if (payouts.length > 0) lines.push(playerTotals(payouts))
        if (endConditions.length > 0) {
            lines.push([
                ['Game over', ...endConditions.map((condition) => END_LABELS[condition])].join(
                    ' · '
                )
            ])
        } else if (detroitStep) {
            lines.push([`Markers back to Start · Detroit to ${detroitStep.to}`])
        }
        return lines
    }
    return []
}

// A description as plain text, for specs and labels.
export function plainText(description: Description, nameOf: (playerId: string) => string): string {
    return description
        .map((segment) => {
            if (typeof segment === 'string') return segment
            if ('playerId' in segment) return nameOf(segment.playerId)
            return railroadDefinition(segment.railroadId).abbreviation
        })
        .join('')
}
