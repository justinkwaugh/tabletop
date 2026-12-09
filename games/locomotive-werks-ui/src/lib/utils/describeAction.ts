import { ActionSource, type GameAction } from '@tabletop/common'
import {
    DemandChange,
    PassOverReason,
    PhaseName,
    SaleOutcome,
    SellingEnd,
    faceAfterSale,
    isAdjustMarket,
    isDevelop,
    isExpandCapacity,
    isPassDevelopment,
    isPayTaxes,
    isShip,
    type CapacityPurchase,
    type LocomotiveId,
    type MarketStep,
    type PassOver,
    type SalePlan,
    type ShipmentRecord
} from '@tabletop/locomotive-werks'
import type { HistoryTurn, TurnItem } from './history.js'

// A description reads as text with player names and locomotives spliced in.
export type DescriptionSegment = string | { playerId: string } | { locomotiveId: LocomotiveId }
export type Description = DescriptionSegment[]

function units(count: number): string {
    return `${count} unit${count === 1 ? '' : 's'}`
}

function shipmentNote(shipment: ShipmentRecord): string {
    switch (shipment.outcome) {
        case SaleOutcome.Matched:
        case SaleOutcome.Exceeded:
            return `filling the ${shipment.face}`
        case SaleOutcome.Reduced:
            return `the ${shipment.face} drops to ${shipment.face - shipment.units}`
    }
}

// What a shipment does to its order die, in a few words for the werk that ships it.
export function orderEffect(shipment: Pick<ShipmentRecord, 'face' | 'units' | 'outcome'>): string {
    const after = faceAfterSale(shipment)
    return after === undefined ? `fills the ${shipment.face}` : `${shipment.face} → ${after}`
}

export function describeShipment(shipment: ShipmentRecord): Description {
    return [
        `${units(shipment.units)} of`,
        { locomotiveId: shipment.locomotiveId },
        `for $${shipment.income}, ${shipmentNote(shipment)}`
    ]
}

function describeStep(step: MarketStep): Description {
    const rolled = step.rolls.length > 0 ? `, rolled ${step.rolls.join(', ')}` : ''
    switch (step.change) {
        case DemandChange.Obsolete:
            return [
                { locomotiveId: step.locomotiveId },
                `is obsolete: ${step.returned} dice return`
            ]
        case DemandChange.Shrunk:
            return [{ locomotiveId: step.locomotiveId }, `loses a die${rolled}`]
        case DemandChange.Filled:
            return [
                { locomotiveId: step.locomotiveId },
                step.added > 0 ? `gains ${step.added} dice${rolled}` : `keeps its dice${rolled}`
            ]
        case DemandChange.Grown:
            return [
                { locomotiveId: step.locomotiveId },
                step.added > 0 ? `gains a die${rolled}` : `is at its limit${rolled}`
            ]
    }
}

// The headline of an action, after the acting player's name where it has one.
export function describeAction(action: GameAction): Description {
    if (isDevelop(action)) {
        return [
            'developed',
            { locomotiveId: action.locomotiveId },
            `for $${action.metadata?.cost ?? 0}`
        ]
    }
    if (isPassDevelopment(action)) {
        return ['developed nothing']
    }
    if (isExpandCapacity(action)) {
        return action.purchases.length === 0
            ? ['bought no capacity']
            : [`spent $${action.metadata?.cost ?? 0} on capacity`]
    }
    if (isShip(action)) {
        const income = action.metadata?.income ?? 0
        if (action.locomotiveIds.length === 0) {
            return ['held back their locomotives']
        }
        return [`${action.source === ActionSource.System ? 'auto-sold' : 'sold'} for $${income}`]
    }
    if (isPayTaxes(action)) {
        return [action.metadata?.gameOver ? 'Taxes paid: the game is over' : 'Taxes paid']
    }
    if (isAdjustMarket(action)) {
        return ['Market Demands']
    }
    return [action.type]
}

// The lines under an action's headline: what it set off or what it was made of.
export function describeDetails(action: GameAction): Description[] {
    if (isDevelop(action)) {
        const metadata = action.metadata
        const lines: Description[] = []
        if (metadata?.nextLocomotiveId !== undefined && metadata.nextRoll !== undefined) {
            lines.push([
                `New Initial Orders: a ${metadata.nextRoll} for`,
                { locomotiveId: metadata.nextLocomotiveId }
            ])
        }
        if (metadata?.retiredLocomotiveId !== undefined && (metadata.retiredCards ?? 0) > 0) {
            lines.push([
                `${metadata.retiredCards} unbought`,
                { locomotiveId: metadata.retiredLocomotiveId },
                `card${metadata.retiredCards === 1 ? '' : 's'} leave play`
            ])
        }
        return lines
    }
    if (isExpandCapacity(action)) {
        return action.purchases.flatMap((purchase, index) =>
            describePurchase(purchase, action.metadata?.purchases[index])
        )
    }
    if (isShip(action)) {
        return (action.metadata?.shipments ?? []).map(describeShipment)
    }
    if (isPayTaxes(action)) {
        const payments: Description[] = (action.metadata?.payments ?? []).map((payment) => [
            { playerId: payment.playerId },
            `pays $${payment.tax}, keeping $${payment.cash}`
        ])
        const order = action.metadata?.playerOrder ?? []
        if (order.length === 0) {
            return payments
        }
        const orderLine: Description = ['Player Order:']
        order.forEach((playerId, index) => {
            orderLine.push(index === 0 ? `${index + 1}.` : `· ${index + 1}.`, { playerId })
        })
        return [...payments, orderLine]
    }
    if (isAdjustMarket(action)) {
        return (action.metadata?.steps ?? []).map(describeStep)
    }
    return []
}

export function winVerb(winners: readonly string[], myPlayerId: string | undefined): string {
    if (winners.length > 1) {
        return 'win together'
    }
    return winners[0] === myPlayerId ? 'win' : 'wins'
}

function describePurchase(
    { locomotiveId, from, units: count }: CapacityPurchase,
    record?: { cost: number; closed: boolean }
): Description[] {
    const cost = `for $${record?.cost ?? 0}`
    if (from === undefined) {
        return [[`Added ${units(count)} to`, { locomotiveId }, cost]]
    }
    const lines: Description[] = [
        [`Upgraded ${units(count)} of`, { locomotiveId: from }, 'to', { locomotiveId }, cost]
    ]
    if (record?.closed) {
        lines.push([{ locomotiveId: from }, 'werk closes'])
    }
    return lines
}

// ---------- History: one entry per player turn ----------

// A History line reads as text with the locomotive's square and name, a sale's die change (die →
// die, or the die with a tick and "fills"), a pip die and a separating dot spliced in. The figure
// sits at the right; quiet lines (holds, passes, skips) are italic; sub-lines small and indented.
export type LineSegment =
    string | { locomotiveId: LocomotiveId } | { sale: SalePlan } | { die: number } | { dot: true }

export type HistoryLine = {
    text: LineSegment[]
    amount?: string
    quiet?: boolean
    sub?: boolean
}

const PHASE_TAGS: Record<string, string> = {
    [PhaseName.Development]: 'Development',
    [PhaseName.ProductionCapacity]: 'Capacity',
    [PhaseName.CapacityAndFirstShipment]: 'Capacity & First Sale',
    [PhaseName.Production]: 'Selling'
}

export function phaseTag(phase: string): string {
    return PHASE_TAGS[phase] ?? phase
}

export function sellingEndsText(reason: SellingEnd | undefined): string {
    return reason === SellingEnd.NothingLeft ? 'Selling ends: nothing left to sell' : 'Selling ends'
}

const DOT = { dot: true } as const
const SELLS_AUTOMATICALLY: HistoryLine = {
    text: ['Sells automatically from now on'],
    quiet: true,
    sub: true
}

function saleLines(shipment: ShipmentRecord): HistoryLine[] {
    const lines: HistoryLine[] = [
        {
            text: [
                `Sold ${shipment.units}`,
                { locomotiveId: shipment.locomotiveId },
                DOT,
                { sale: shipment }
            ],
            amount: `+$${shipment.income}`
        }
    ]
    if (shipment.kept !== undefined && shipment.kept > 0) {
        lines.push({ text: [`${units(shipment.kept)} kept`], sub: true })
    }
    return lines
}

function actionLines(action: GameAction): HistoryLine[] {
    if (isDevelop(action)) {
        const metadata = action.metadata
        const lines: HistoryLine[] = [
            {
                text: ['Developed', { locomotiveId: action.locomotiveId }],
                amount: `$${metadata?.cost ?? 0}`
            }
        ]
        if (metadata?.nextLocomotiveId !== undefined && metadata.nextRoll !== undefined) {
            lines.push({
                text: [
                    'New Initial Orders',
                    { die: metadata.nextRoll },
                    { locomotiveId: metadata.nextLocomotiveId }
                ],
                sub: true
            })
        }
        if (metadata?.retiredLocomotiveId !== undefined && (metadata.retiredCards ?? 0) > 0) {
            const cards = metadata.retiredCards ?? 0
            lines.push({
                text: [
                    `${cards}`,
                    { locomotiveId: metadata.retiredLocomotiveId },
                    `card${cards === 1 ? '' : 's'} leave play`
                ],
                sub: true
            })
        }
        return lines
    }
    if (isPassDevelopment(action)) {
        return [{ text: ['Developed nothing'], quiet: true }]
    }
    if (isExpandCapacity(action)) {
        const lines: HistoryLine[] =
            action.purchases.length === 0
                ? [{ text: ['Bought nothing'], quiet: true }]
                : action.purchases.flatMap((purchase, index) =>
                      purchaseLines(purchase, action.metadata?.purchases[index])
                  )
        return action.autoShip ? [...lines, SELLS_AUTOMATICALLY] : lines
    }
    if (isShip(action)) {
        const metadata = action.metadata
        const lines: HistoryLine[] =
            action.source === ActionSource.System
                ? [{ text: ['Sold automatically'], quiet: true }]
                : []
        lines.push(...(metadata?.shipments ?? []).flatMap(saleLines))
        if (metadata?.held) {
            lines.push(
                ...metadata.held.map((werk) => ({
                    text: ['Held', { locomotiveId: werk.locomotiveId }, DOT, units(werk.units)],
                    quiet: true
                }))
            )
        } else if (action.locomotiveIds.length === 0) {
            // Recorded before holds were: the turn sold nothing, so it held what it could sell.
            lines.push({ text: ['Held'], quiet: true })
        }
        if (action.autoShip && action.source !== ActionSource.System) {
            lines.push(SELLS_AUTOMATICALLY)
        }
        return lines
    }
    return []
}

function purchaseLines(
    { locomotiveId, from, units: count }: CapacityPurchase,
    record?: { cost: number; closed: boolean }
): HistoryLine[] {
    const amount = `$${record?.cost ?? 0}`
    if (from === undefined) {
        return [{ text: [`Bought ${count}`, { locomotiveId }], amount }]
    }
    const lines: HistoryLine[] = [
        {
            text: [`Upgraded ${count}`, { locomotiveId: from }, '→', { locomotiveId }],
            amount
        }
    ]
    if (record?.closed) {
        lines.push({ text: [{ locomotiveId: from }, 'werk closes'], sub: true })
    }
    return lines
}

// Under Buy and Ship the buying is passed over and the selling is the turn's first sale, so the
// lines say so. A development passed over with nothing left to develop, and a capacity turn passed
// over because the player owns no werk, say only that they were skipped.
function passOverLines({ reason, phase }: PassOver): HistoryLine[] {
    const firstSale = phase === PhaseName.CapacityAndFirstShipment
    if (reason === PassOverReason.CantAfford) {
        return [
            {
                text: [firstSale ? "Skipped buying: can't afford" : "Skipped: can't afford"],
                quiet: true
            }
        ]
    }
    if (reason === PassOverReason.NothingToDevelop) {
        return [{ text: ['Skipped'], quiet: true }]
    }
    if (reason === PassOverReason.NoWerk) {
        return [{ text: [firstSale ? 'Skipped buying' : 'Skipped'], quiet: true }]
    }
    return [{ text: [firstSale ? 'Nothing to sell' : 'Nothing to sell: passed'], quiet: true }]
}

function boughtNothing(item: TurnItem | undefined): boolean {
    return (
        item?.kind === 'action' &&
        isExpandCapacity(item.action) &&
        item.action.purchases.length === 0 &&
        !item.action.autoShip
    )
}

// The lines of one player turn, in the order they happened.
export function turnLines(turn: HistoryTurn): HistoryLine[] {
    const [first, second] = turn.items
    if (
        turn.items.length === 2 &&
        boughtNothing(first) &&
        second.kind === 'passOver' &&
        second.passOver.reason === PassOverReason.NothingToSell
    ) {
        return [{ text: ['Bought nothing', DOT, 'Nothing to sell'], quiet: true }]
    }
    return turn.items.flatMap((item) =>
        item.kind === 'action' ? actionLines(item.action) : passOverLines(item.passOver)
    )
}
