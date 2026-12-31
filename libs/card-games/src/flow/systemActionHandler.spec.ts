import {
    ActionSource,
    Color,
    GameAction,
    GameState,
    HydratableAction,
    HydratableGameState,
    HydratedTurnManager,
    MachineContext,
    PlayerState,
    Prng,
    shuffle
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, it } from 'vitest'
import { dealPackets, packetForEach } from '../dealing/dealSchedule.js'
import { SystemActionHandler } from './systemActionHandler.js'

// A small game that deals again, by the same dealer, any deal that gives someone both aces.
const Pack = ['A1', 'A2', 'K1', 'K2']
const Seats = ['a', 'b']

const TableState = Type.Object({
    ...GameState.properties,
    dealerId: Type.String(),
    hands: Type.Record(Type.String(), Type.Array(Type.String())),
    dealAgain: Type.Boolean()
})
const TableValidator = Compile(TableState)

class Table extends HydratableGameState<typeof TableState, PlayerState> {
    declare dealerId: string
    declare hands: Record<string, string[]>
    declare dealAgain: boolean

    constructor(data: Type.Static<typeof TableState>) {
        super(data, TableValidator)
    }

    bothAces(): string | undefined {
        return Seats.find((playerId) =>
            ['A1', 'A2'].every((ace) => this.hands[playerId].includes(ace))
        )
    }
}

const Deal = Type.Object({
    ...GameAction.properties,
    type: Type.Literal('Deal'),
    revealsInfo: Type.Literal(true),
    metadata: Type.Optional(
        Type.Object({ dealerId: Type.String(), bothAces: Type.Optional(Type.String()) })
    )
})
const DealValidator = Compile(Deal)

class HydratedDeal extends HydratableAction<typeof Deal> {
    declare metadata?: Type.Static<typeof Deal>['metadata']

    constructor(data: Type.Static<typeof Deal>) {
        super(data, DealValidator)
    }

    apply(state: Table) {
        if (!state.dealAgain) {
            state.dealerId = state.turnManager.nextPlayer(state.dealerId)
        }
        const deck = [...Pack]
        shuffle(deck, state.getProtectedPrng().random)
        for (const packet of dealPackets(deck, packetForEach(Seats, 2)).packets) {
            state.hands[packet.to] = [...packet.cardIds]
        }
        const holder = state.bothAces()
        state.dealAgain = holder !== undefined
        this.metadata = { dealerId: state.dealerId, ...(holder ? { bothAces: holder } : {}) }
    }
}

const handler = new SystemActionHandler<Table>(Deal, (table) =>
    table.dealAgain ? 'Dealing' : 'Playing'
)

function newTable(seed: number): Table {
    const prngState = { seed, invocations: 0 }
    const players = Seats.map((playerId) => ({ playerId, color: Color.Red }))
    return new Table({
        id: 'table',
        gameId: 'game',
        players,
        activePlayerIds: [],
        actionCount: 0,
        actionChecksum: 0,
        prng: prngState,
        machineState: 'Dealing',
        turnManager: HydratedTurnManager.generate(players, new Prng(prngState).random),
        winningPlayerIds: [],
        dealerId: 'a',
        hands: { a: [], b: [] },
        dealAgain: false
    })
}

function dealUntilPlay(table: Table) {
    const deals: HydratedDeal[] = []
    while (table.machineState === 'Dealing') {
        const context = new MachineContext({ gameState: table, gameConfig: {} })
        handler.enter(context)
        const pending = context.nextPendingAction()
        if (!DealValidator.Check(pending)) {
            throw new Error('Entering the state makes the move')
        }
        const deal = new HydratedDeal(pending)
        expect(deal.source).toBe(ActionSource.System)
        expect(deal.revealsInfo).toBe(true)
        expect(handler.isValidAction(deal)).toBe(true)
        deal.apply(table)
        deals.push(deal)
        table.machineState = handler.onAction(deal, context)
    }
    return deals
}

describe('SystemActionHandler', () => {
    it('makes its move without asking anyone and goes on', () => {
        const table = newTable(1)
        expect(handler.validActionsForPlayer()).toEqual([])
        const deals = dealUntilPlay(table)
        expect(table.machineState).toBe('Playing')
        expect(deals.at(-1)?.metadata).toEqual({ dealerId: 'b' })
    })

    it('deals again, by the same dealer, a deal that does not count', () => {
        const redealt = Array.from({ length: 30 }, (_, seed) =>
            dealUntilPlay(newTable(seed + 1))
        ).filter((deals) => deals.length > 1)
        expect(redealt.length).toBeGreaterThan(0)
        for (const deals of redealt) {
            expect(deals.every((deal) => deal.metadata?.dealerId === 'b')).toBe(true)
            expect(deals.map((deal) => deal.metadata?.bothAces !== undefined)).toEqual(
                deals.map((_, index) => index < deals.length - 1)
            )
        }
    })

    it('refuses the move from a player, and any other move', () => {
        const base = { id: 'x', gameId: 'game', revealsInfo: true } as const
        const byPlayer = new HydratedDeal({ ...base, type: 'Deal', source: ActionSource.User })
        expect(handler.isValidAction(byPlayer)).toBe(false)
        const bySystem = new HydratedDeal({ ...base, type: 'Deal', source: ActionSource.System })
        expect(handler.isValidAction(bySystem)).toBe(true)
        const other = new SystemActionHandler<Table>(
            Type.Object({ ...GameAction.properties, type: Type.Literal('EndHand') }),
            () => 'Playing'
        )
        expect(other.isValidAction(bySystem)).toBe(false)
    })
})
