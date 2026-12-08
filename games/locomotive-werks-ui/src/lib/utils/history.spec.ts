import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction, type Phase, type Round } from '@tabletop/common'
import {
    ActionType,
    PassOverReason,
    PhaseName,
    SellingEnd,
    type PassOver
} from '@tabletop/locomotive-werks'
import { historyRounds, type HistoryEntry, type HistoryRound } from './history.js'

function action(
    index: number,
    fields: Partial<GameAction> & { type: string; metadata?: object }
): GameAction {
    return { id: `a${index}`, gameId: 'g', index, source: ActionSource.User, ...fields }
}

function passed(playerId: string, reason: PassOverReason, phase: PhaseName): PassOver {
    return { playerId, reason, phase }
}

// A phase or round ends at the index after its last action.
function phase(name: PhaseName, start: number, end?: number): Phase {
    return { type: 'phase', name, start, end }
}

function round(number: number, start: number, end?: number): Round {
    return { type: 'round', number, start, end }
}

// Each entry in a line: a turn as its player, phase and what it holds; the rest by kind.
function outline(entry: HistoryEntry): string {
    switch (entry.kind) {
        case 'turn':
            return `${entry.playerId} ${entry.phase}: ${entry.items
                .map((item) => (item.kind === 'action' ? item.action.type : item.passOver.reason))
                .join(' + ')}`
        case 'sellingEnds':
            return `selling ends${entry.reason ? ` (${entry.reason})` : ''}`
        case 'roundEnd':
            return `round ${entry.round} ends${entry.market ? ' with Market Demands' : ''}`
    }
}

function outlines(rounds: HistoryRound[]): string[][] {
    return rounds.map((group) => [`Round ${group.number}`, ...group.entries.map(outline)])
}

const CAPACITY_AND_FIRST_SALE = PhaseName.CapacityAndFirstShipment

describe('history rounds', () => {
    // A standard round: Dana develops and Rhys, who cannot afford anything, is passed over; both
    // buy; Dana sells and Rhys has nothing to sell, so selling ends with nothing left; then taxes,
    // Market Demands, and round 2 opens with Rhys passed over again.
    const standard: GameAction[] = [
        action(0, {
            type: ActionType.Develop,
            playerId: 'dana',
            metadata: {
                cost: 8,
                passedOver: [passed('rhys', PassOverReason.CantAfford, PhaseName.Development)]
            }
        }),
        action(1, { type: ActionType.ExpandCapacity, playerId: 'dana' }),
        action(2, { type: ActionType.ExpandCapacity, playerId: 'rhys' }),
        action(3, {
            type: ActionType.Ship,
            playerId: 'dana',
            metadata: {
                shipments: [],
                income: 0,
                sellingRound: 1,
                passedOver: [passed('rhys', PassOverReason.NothingToSell, PhaseName.Production)],
                sellingEnds: SellingEnd.NothingLeft
            }
        }),
        action(4, { type: ActionType.PayTaxes, source: ActionSource.System }),
        action(5, {
            type: ActionType.AdjustMarket,
            source: ActionSource.System,
            metadata: {
                steps: [],
                passedOver: [passed('rhys', PassOverReason.CantAfford, PhaseName.Development)]
            }
        })
    ]
    const standardRounds = [round(1, 0, 6), round(2, 6)]
    const standardPhases = [
        phase(PhaseName.Development, 0, 1),
        phase(PhaseName.ProductionCapacity, 1, 3),
        phase(PhaseName.Production, 3, 4),
        phase(PhaseName.Taxes, 4, 5),
        phase(PhaseName.MarketDemands, 5, 6),
        phase(PhaseName.Development, 6)
    ]

    it('gives each turn, and each turn passed over, its own entry tagged with its phase', () => {
        expect(outlines(historyRounds(standard, standardRounds, standardPhases))).toEqual([
            [
                'Round 1',
                'dana Development: Develop',
                'rhys Development: cantAfford',
                'dana Production Capacity: ExpandCapacity',
                'rhys Production Capacity: ExpandCapacity',
                'dana Production: Ship',
                'rhys Production: nothingToSell',
                'selling ends (nothingLeft)',
                'round 1 ends with Market Demands'
            ],
            ['Round 2', 'rhys Development: cantAfford']
        ])
    })

    it('lets each entry jump to the last action it shows, and each round to its last action', () => {
        const [first, second] = historyRounds(standard, standardRounds, standardPhases)
        expect(first.lastIndex).toBe(5)
        expect(first.entries.map((entry) => entry.jumpIndex)).toEqual([0, 0, 1, 2, 3, 3, 3, 5])
        expect(second.entries.map((entry) => entry.jumpIndex)).toEqual([5])
        expect(second.lastIndex).toBeUndefined()
    })

    it('says selling ended, without a reason, for a round recorded before the reason was', () => {
        const recorded = standard.map((entry) =>
            entry.type === ActionType.Ship || entry.type === ActionType.AdjustMarket
                ? { ...entry, metadata: undefined }
                : entry
        )
        const [first] = outlines(historyRounds(recorded, standardRounds, standardPhases))
        expect(first.slice(-3)).toEqual([
            'dana Production: Ship',
            'selling ends',
            'round 1 ends with Market Demands'
        ])
    })

    it('puts a Buy and Ship turn passed over for want of a werk and with nothing to sell in one entry', () => {
        const actions: GameAction[] = [
            action(0, {
                type: ActionType.PassDevelopment,
                playerId: 'dana',
                metadata: {
                    passedOver: [
                        passed('imre', PassOverReason.NoWerk, CAPACITY_AND_FIRST_SALE),
                        passed('imre', PassOverReason.NothingToSell, CAPACITY_AND_FIRST_SALE)
                    ]
                }
            })
        ]
        const phases = [phase(PhaseName.Development, 0, 1), phase(CAPACITY_AND_FIRST_SALE, 1)]
        expect(outlines(historyRounds(actions, [round(1, 0)], phases))).toEqual([
            [
                'Round 1',
                'dana Development: PassDevelopment',
                'imre Capacity and First Shipment: noWerk + nothingToSell'
            ]
        ])
    })

    it('puts a Buy and Ship turn’s buying and selling in one entry', () => {
        const actions: GameAction[] = [
            action(0, {
                type: ActionType.PassDevelopment,
                playerId: 'dana',
                metadata: {
                    passedOver: [passed('rhys', PassOverReason.CantAfford, CAPACITY_AND_FIRST_SALE)]
                }
            }),
            action(1, {
                type: ActionType.Ship,
                playerId: 'rhys',
                metadata: {
                    shipments: [],
                    income: 0,
                    sellingRound: 1,
                    passedOver: [
                        passed('ann', PassOverReason.CantAfford, CAPACITY_AND_FIRST_SALE),
                        passed('ann', PassOverReason.NothingToSell, CAPACITY_AND_FIRST_SALE)
                    ]
                }
            }),
            action(2, {
                type: ActionType.ExpandCapacity,
                playerId: 'dana',
                metadata: {
                    purchases: [],
                    cost: 0,
                    passedOver: [
                        passed('dana', PassOverReason.NothingToSell, CAPACITY_AND_FIRST_SALE)
                    ]
                }
            }),
            action(3, { type: ActionType.ExpandCapacity, playerId: 'tovah' }),
            action(4, { type: ActionType.Ship, playerId: 'tovah', source: ActionSource.System })
        ]
        const phases = [phase(PhaseName.Development, 0, 1), phase(CAPACITY_AND_FIRST_SALE, 1)]
        expect(outlines(historyRounds(actions, [round(1, 0)], phases))).toEqual([
            [
                'Round 1',
                'dana Development: PassDevelopment',
                'rhys Capacity and First Shipment: cantAfford + Ship',
                'ann Capacity and First Shipment: cantAfford + nothingToSell',
                'dana Capacity and First Shipment: ExpandCapacity + nothingToSell',
                'tovah Capacity and First Shipment: ExpandCapacity + Ship'
            ]
        ])
    })

    it('keeps a player’s consecutive turns in different phases apart', () => {
        const actions: GameAction[] = [
            action(0, { type: ActionType.PassDevelopment, playerId: 'dana' }),
            action(1, { type: ActionType.ExpandCapacity, playerId: 'dana' }),
            action(2, { type: ActionType.Ship, playerId: 'dana' }),
            action(3, { type: ActionType.Ship, playerId: 'dana' })
        ]
        const phases = [
            phase(PhaseName.Development, 0, 1),
            phase(PhaseName.ProductionCapacity, 1, 2),
            phase(PhaseName.Production, 2)
        ]
        const [first] = historyRounds(actions, [round(1, 0)], phases)
        expect(first.entries).toHaveLength(4)
    })

    it('ends a game that ends at its taxes with a round end and no Market Demands', () => {
        const actions: GameAction[] = [
            action(0, { type: ActionType.Ship, playerId: 'dana' }),
            action(1, { type: ActionType.PayTaxes, source: ActionSource.System })
        ]
        const [first] = outlines(
            historyRounds(actions, [round(3, 0, 2)], [phase(PhaseName.Production, 0, 1)])
        )
        expect(first.at(-1)).toBe('round 3 ends')
    })

    it('opens a round that has begun before its first action', () => {
        const rounds = historyRounds(standard.slice(0, 5), standardRounds, standardPhases)
        expect(rounds.at(-1)).toMatchObject({ number: 2, entries: [], lastIndex: undefined })
    })
})
