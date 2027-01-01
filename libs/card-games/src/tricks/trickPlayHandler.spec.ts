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
    Prng
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, it } from 'vitest'
import {
    addToTrick,
    completedTrickSchema,
    currentTrick,
    nextContributor,
    startTrick,
    tricksWonBy,
    trickSchema,
    type CompletedTrick,
    type Trick
} from './trick.js'
import { TrickPlayHandler } from './trickPlayHandler.js'

// A game whose Contributions hold several Cards; the most Cards win the Trick.
const Meld = Type.Object({ playerId: Type.String(), cardIds: Type.Array(Type.String()) })
type Meld = Type.Static<typeof Meld>

const TableState = Type.Object({
    ...GameState.properties,
    trick: Type.Optional(trickSchema(Meld)),
    tricks: Type.Array(completedTrickSchema(Meld))
})
const TableValidator = Compile(TableState)

class Table extends HydratableGameState<typeof TableState, PlayerState> {
    declare trick?: Trick<Meld>
    declare tricks: CompletedTrick<Meld>[]

    constructor(data: Type.Static<typeof TableState>) {
        super(data, TableValidator)
    }

    nextToPlay(): string {
        return nextContributor(currentTrick(this), (playerId) =>
            this.turnManager.nextPlayer(playerId)
        )
    }

    beginTurn(playerId: string) {
        this.activePlayerIds = [playerId]
    }

    finishTurn() {
        this.activePlayerIds = []
    }
}

const PlayMeld = Type.Object({
    ...GameAction.properties,
    ...Meld.properties,
    type: Type.Literal('PlayMeld')
})
const PlayMeldValidator = Compile(PlayMeld)

class HydratedPlayMeld extends HydratableAction<typeof PlayMeld> {
    declare playerId: string
    declare cardIds: string[]

    constructor(data: Type.Static<typeof PlayMeld>) {
        super(data, PlayMeldValidator)
    }

    apply(state: Table) {
        addToTrick(
            state,
            { playerId: this.playerId, cardIds: this.cardIds },
            {
                size: state.players.length,
                winnerOf: (plays) =>
                    plays.reduce((best, meld) =>
                        meld.cardIds.length > best.cardIds.length ? meld : best
                    ).playerId
            }
        )
    }
}

const Players = ['a', 'b'].map((playerId) => ({ playerId, color: Color.Red }))

function newTable(): Table {
    const prng = { seed: 1, invocations: 0 }
    const table = new Table({
        id: 'table',
        gameId: 'game',
        players: Players,
        activePlayerIds: [],
        actionCount: 0,
        actionChecksum: 0,
        prng,
        machineState: 'Playing',
        turnManager: HydratedTurnManager.generate(Players, new Prng(prng).random),
        winningPlayerIds: [],
        tricks: []
    })
    startTrick(table, 'a')
    return table
}

describe('a trick of several cards each', () => {
    const cardsWon: (string[] | undefined)[] = []
    const handler = new TrickPlayHandler<Table>(PlayMeld, (_context, won) => {
        cardsWon.push(won?.plays.flatMap(({ cardIds }) => cardIds))
        return won === undefined ? 'Playing' : 'Scoring'
    })

    it('is played in turn, and the title is told of its own completed trick', () => {
        const table = newTable()
        const context = new MachineContext({ gameState: table, gameConfig: {} })
        const play = (playerId: string, ...cardIds: string[]) => {
            handler.enter(context)
            expect(table.activePlayerIds).toEqual([playerId])
            expect(handler.validActionsForPlayer(playerId, context)).toEqual(['PlayMeld'])
            const action = new HydratedPlayMeld({
                id: 'meld',
                gameId: 'game',
                source: ActionSource.User,
                type: 'PlayMeld',
                playerId,
                cardIds
            })
            action.apply(table)
            return handler.onAction(action, context)
        }

        expect(play('a', 'x')).toBe('Playing')
        expect(play('b', 'y', 'z')).toBe('Scoring')
        expect(cardsWon).toEqual([undefined, ['x', 'y', 'z']])
        expect(tricksWonBy(table.tricks, ['b'])).toEqual(table.tricks)
    })
})
