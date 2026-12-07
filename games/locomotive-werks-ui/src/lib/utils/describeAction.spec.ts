import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    DemandChange,
    LocomotiveId,
    PassOverReason,
    PhaseName,
    SaleOutcome,
    SellingEnd,
    type AdjustMarket,
    type Develop,
    type ExpandCapacity,
    type PassDevelopment,
    type PayTaxes,
    type Ship
} from '@tabletop/locomotive-werks'
import {
    describeAction,
    describeDetails,
    phaseTag,
    sellingEndsText,
    turnLines,
    type HistoryLine
} from './describeAction.js'
import type { HistoryTurn, TurnItem } from './history.js'

const base = { id: 'a', gameId: 'g', source: ActionSource.User }

function text(description: ReturnType<typeof describeAction>): string {
    return description
        .map((segment) =>
            typeof segment === 'string'
                ? segment
                : 'playerId' in segment
                  ? `<${segment.playerId}>`
                  : `[${segment.locomotiveId}]`
        )
        .join(' ')
}

describe('describing actions', () => {
    it('tells a development and the dice and cards it moved', () => {
        const develop: Develop = {
            ...base,
            type: ActionType.Develop,
            playerId: 'p1',
            locomotiveId: LocomotiveId.Passenger3,
            metadata: {
                cost: 32,
                initialOrder: 4,
                nextLocomotiveId: LocomotiveId.Special2,
                nextRoll: 6,
                retiredLocomotiveId: LocomotiveId.Passenger1,
                retiredCards: 2
            }
        }
        expect(text(describeAction(develop))).toBe('developed [passenger-3] for $32')
        expect(describeDetails(develop).map(text)).toEqual([
            'New Initial Orders: a 6 for [special-2]',
            '2 unbought [passenger-1] cards leave play'
        ])
    })

    it('tells each shipment and the die it filled or lowered', () => {
        const ship: Ship = {
            ...base,
            type: ActionType.Ship,
            playerId: 'p1',
            locomotiveIds: [LocomotiveId.Passenger1, LocomotiveId.Fast1],
            metadata: {
                sellingRound: 1,
                income: 5,
                shipments: [
                    {
                        locomotiveId: LocomotiveId.Passenger1,
                        units: 3,
                        income: 3,
                        face: 3,
                        outcome: SaleOutcome.Matched
                    },
                    {
                        locomotiveId: LocomotiveId.Fast1,
                        units: 1,
                        income: 2,
                        face: 4,
                        outcome: SaleOutcome.Reduced
                    }
                ]
            }
        }
        expect(text(describeAction(ship))).toBe('sold for $5')
        expect(describeDetails(ship).map(text)).toEqual([
            '3 units of [passenger-1] for $3, filling the 3',
            '1 unit of [fast-1] for $2, the 4 drops to 3'
        ])
    })

    it('tells a held-back selling turn', () => {
        const hold: Ship = {
            ...base,
            type: ActionType.Ship,
            playerId: 'p1',
            locomotiveIds: []
        }
        expect(text(describeAction(hold))).toBe('held back their locomotives')
    })

    it('lists taxes and the new Player Order', () => {
        const taxes: PayTaxes = {
            ...base,
            source: ActionSource.System,
            type: ActionType.PayTaxes,
            metadata: {
                gameOver: false,
                payments: [{ playerId: 'p1', tax: 4, cash: 43 }],
                playerOrder: ['p2', 'p1']
            }
        }
        expect(describeDetails(taxes).map(text)).toEqual([
            '<p1> pays $4, keeping $43',
            'Player Order: 1. <p2> · 2. <p1>'
        ])
    })

    it('lists each Market Demands step with its rolls', () => {
        const market: AdjustMarket = {
            ...base,
            source: ActionSource.System,
            type: ActionType.AdjustMarket,
            metadata: {
                steps: [
                    {
                        locomotiveId: LocomotiveId.Passenger1,
                        change: DemandChange.Obsolete,
                        added: 0,
                        returned: 3,
                        rolls: []
                    },
                    {
                        locomotiveId: LocomotiveId.Passenger2,
                        change: DemandChange.Grown,
                        added: 1,
                        returned: 0,
                        rolls: [2, 5]
                    }
                ]
            }
        }
        expect(describeDetails(market).map(text)).toEqual([
            '[passenger-1] is obsolete: 3 dice return',
            '[passenger-2] gains a die, rolled 2, 5'
        ])
    })
})

// A History line as text: [locomotive], <die → die> or <die fills>, (die), the figure after a
// bar; quiet lines in _underscores_, sub-lines indented.
function lineText(line: HistoryLine): string {
    const text = line.text
        .map((segment) => {
            if (typeof segment === 'string') return segment
            if ('locomotiveId' in segment) return `[${segment.locomotiveId}]`
            if ('sale' in segment)
                return segment.sale.outcome === SaleOutcome.Reduced
                    ? `<${segment.sale.face} → ${segment.sale.face - segment.sale.units}>`
                    : `<${segment.sale.face} fills>`
            if ('die' in segment) return `(${segment.die})`
            return '·'
        })
        .join(' ')
    const shown = line.quiet ? `_${text}_` : text
    return `${line.sub ? '  ' : ''}${shown}${line.amount ? ` | ${line.amount}` : ''}`
}

function turn(phase: PhaseName, ...items: (GameAction | TurnItem)[]): HistoryTurn {
    return {
        kind: 'turn',
        key: 't',
        playerId: 'dana',
        phase,
        jumpIndex: 0,
        items: items.map((item) =>
            'kind' in item && (item.kind === 'action' || item.kind === 'passOver')
                ? item
                : { kind: 'action', action: item }
        )
    }
}

function passOver(reason: PassOverReason, phase: PhaseName): TurnItem {
    return { kind: 'passOver', passOver: { playerId: 'dana', reason, phase } }
}

function lines(phase: PhaseName, ...items: (GameAction | TurnItem)[]): string[] {
    return turnLines(turn(phase, ...items)).map(lineText)
}

const dana = { ...base, playerId: 'dana' }

function ship(fields: Partial<Ship>): Ship {
    return { ...dana, type: ActionType.Ship, locomotiveIds: [], ...fields }
}

function expand(fields: Partial<ExpandCapacity>): ExpandCapacity {
    return { ...dana, type: ActionType.ExpandCapacity, purchases: [], ...fields }
}

describe('History lines', () => {
    it('tags each turn with its phase', () => {
        expect(
            [
                PhaseName.Development,
                PhaseName.ProductionCapacity,
                PhaseName.CapacityAndFirstShipment,
                PhaseName.Production
            ].map(phaseTag)
        ).toEqual(['Development', 'Capacity', 'Capacity & First Sale', 'Selling'])
    })

    it('says what a development cost, and the Initial Orders die and cards it moved', () => {
        const develop: Develop = {
            ...dana,
            type: ActionType.Develop,
            locomotiveId: LocomotiveId.Freight1,
            metadata: {
                cost: 12,
                nextLocomotiveId: LocomotiveId.Special1,
                nextRoll: 4,
                retiredLocomotiveId: LocomotiveId.Passenger1,
                retiredCards: 2
            }
        }
        expect(lines(PhaseName.Development, develop)).toEqual([
            'Developed [freight-1] | $12',
            '  New Initial Orders (4) [special-1]',
            '  2 [passenger-1] cards leave play'
        ])
    })

    it('says a player developed nothing, or was skipped for want of cash', () => {
        const pass: PassDevelopment = { ...dana, type: ActionType.PassDevelopment }
        expect(lines(PhaseName.Development, pass)).toEqual(['_Developed nothing_'])
        expect(
            lines(PhaseName.Development, passOver(PassOverReason.CantAfford, PhaseName.Development))
        ).toEqual(["_Skipped: can't afford_"])
        expect(
            lines(
                PhaseName.ProductionCapacity,
                passOver(PassOverReason.CantAfford, PhaseName.ProductionCapacity)
            )
        ).toEqual(["_Skipped: can't afford_"])
    })

    it('says only Skipped for a development passed over with nothing left to develop', () => {
        expect(
            lines(
                PhaseName.Development,
                passOver(PassOverReason.NothingToDevelop, PhaseName.Development)
            )
        ).toEqual(['_Skipped_'])
    })

    it('says only Skipped for a capacity turn passed over because the player owns no werk', () => {
        expect(
            lines(
                PhaseName.ProductionCapacity,
                passOver(PassOverReason.NoWerk, PhaseName.ProductionCapacity)
            )
        ).toEqual(['_Skipped_'])
        const phase = PhaseName.CapacityAndFirstShipment
        expect(
            lines(
                phase,
                passOver(PassOverReason.NoWerk, phase),
                passOver(PassOverReason.NothingToSell, phase)
            )
        ).toEqual(['_Skipped buying_', '_Nothing to sell_'])
    })

    it('says what capacity a player bought and upgraded, and when they bought nothing', () => {
        const bought = expand({
            purchases: [
                { locomotiveId: LocomotiveId.Fast1, from: LocomotiveId.Passenger1, units: 1 },
                { locomotiveId: LocomotiveId.Passenger1, units: 2 }
            ],
            metadata: {
                cost: 6,
                purchases: [
                    { cost: 2, closed: true },
                    { cost: 4, closed: false }
                ]
            }
        })
        expect(lines(PhaseName.ProductionCapacity, bought)).toEqual([
            'Upgraded 1 [passenger-1] → [fast-1] | $2',
            '  [passenger-1] werk closes',
            'Bought 2 [passenger-1] | $4'
        ])
        expect(lines(PhaseName.ProductionCapacity, expand({}))).toEqual(['_Bought nothing_'])
        expect(lines(PhaseName.ProductionCapacity, expand({ autoShip: true }))).toEqual([
            '_Bought nothing_',
            '  _Sells automatically from now on_'
        ])
    })

    it('says each sale with its die, the units it kept, and each werk held', () => {
        const sale = ship({
            locomotiveIds: [LocomotiveId.Passenger1, LocomotiveId.Freight1],
            autoShip: true,
            metadata: {
                income: 4,
                sellingRound: 1,
                shipments: [
                    {
                        locomotiveId: LocomotiveId.Passenger1,
                        units: 1,
                        income: 1,
                        face: 1,
                        outcome: SaleOutcome.Matched,
                        kept: 2
                    },
                    {
                        locomotiveId: LocomotiveId.Freight1,
                        units: 1,
                        income: 3,
                        face: 2,
                        outcome: SaleOutcome.Reduced,
                        kept: 0
                    }
                ],
                held: [{ locomotiveId: LocomotiveId.Fast1, units: 2 }]
            }
        })
        expect(lines(PhaseName.Production, sale)).toEqual([
            'Sold 1 [passenger-1] · <1 fills> | +$1',
            '  2 units kept',
            'Sold 1 [freight-1] · <2 → 1> | +$3',
            '_Held [fast-1] · 2 units_',
            '  _Sells automatically from now on_'
        ])
    })

    it('says a sale was made automatically, and a player with nothing to sell was passed', () => {
        const auto = ship({
            source: ActionSource.System,
            locomotiveIds: [LocomotiveId.Fast1],
            metadata: {
                income: 4,
                sellingRound: 2,
                held: [],
                shipments: [
                    {
                        locomotiveId: LocomotiveId.Fast1,
                        units: 2,
                        income: 4,
                        face: 2,
                        outcome: SaleOutcome.Exceeded,
                        kept: 1
                    }
                ]
            }
        })
        expect(lines(PhaseName.Production, auto)).toEqual([
            '_Sold automatically_',
            'Sold 2 [fast-1] · <2 fills> | +$4',
            '  1 unit kept'
        ])
        expect(
            lines(
                PhaseName.Production,
                passOver(PassOverReason.NothingToSell, PhaseName.Production)
            )
        ).toEqual(['_Nothing to sell: passed_'])
    })

    it('says no more than a sale recorded before holds and kept units were', () => {
        const recorded = ship({
            locomotiveIds: [LocomotiveId.Passenger1],
            metadata: {
                income: 3,
                sellingRound: 1,
                shipments: [
                    {
                        locomotiveId: LocomotiveId.Passenger1,
                        units: 3,
                        income: 3,
                        face: 3,
                        outcome: SaleOutcome.Matched
                    }
                ]
            }
        })
        expect(lines(PhaseName.Production, recorded)).toEqual([
            'Sold 3 [passenger-1] · <3 fills> | +$3'
        ])
        const heldEverything = ship({ metadata: { income: 0, sellingRound: 1, shipments: [] } })
        expect(lines(PhaseName.Production, heldEverything)).toEqual(['_Held_'])
    })

    it('puts a Buy and Ship turn’s buying and its first sale in one entry', () => {
        const phase = PhaseName.CapacityAndFirstShipment
        expect(lines(phase, expand({}), passOver(PassOverReason.NothingToSell, phase))).toEqual([
            '_Bought nothing · Nothing to sell_'
        ])
        const bought = expand({
            purchases: [{ locomotiveId: LocomotiveId.Fast1, units: 1 }],
            metadata: { cost: 4, purchases: [{ cost: 4, closed: false }] }
        })
        const held = ship({
            metadata: {
                income: 0,
                sellingRound: 1,
                shipments: [],
                held: [{ locomotiveId: LocomotiveId.Fast1, units: 6 }]
            }
        })
        expect(lines(phase, bought, held)).toEqual([
            'Bought 1 [fast-1] | $4',
            '_Held [fast-1] · 6 units_'
        ])
        expect(lines(phase, bought, passOver(PassOverReason.NothingToSell, phase))).toEqual([
            'Bought 1 [fast-1] | $4',
            '_Nothing to sell_'
        ])
        expect(
            lines(
                phase,
                passOver(PassOverReason.CantAfford, phase),
                passOver(PassOverReason.NothingToSell, phase)
            )
        ).toEqual(["_Skipped buying: can't afford_", '_Nothing to sell_'])
    })

    it('says why selling ended when the record says', () => {
        expect(sellingEndsText(SellingEnd.NobodySold)).toBe('Selling ends')
        expect(sellingEndsText(SellingEnd.NothingLeft)).toBe('Selling ends: nothing left to sell')
        expect(sellingEndsText(undefined)).toBe('Selling ends')
    })
})
