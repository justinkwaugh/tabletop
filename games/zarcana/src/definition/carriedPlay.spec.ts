import { describe, expect, it } from 'vitest'
import { assert, type GameAction, type Visibility } from '@tabletop/common'
import { Facing, Major, PyramidSize, Suit } from '@tabletop/card-territory'
import { ActionType } from './actions.js'
import { ZarcanaRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { STOCK } from '../model/board.js'
import { ZarcanaGameStateValidator, type ZarcanaProjectedState } from '../model/gameState.js'
import { type PowerUse, UseKind } from '../model/uses.js'
import { actionBase, engine, hydrate, userAction, type ZarcanaGame } from './tests/playthrough.js'
import { position, type PositionSetup, pyramid, SPOT } from './tests/position.js'

const small = (faction: number) => STOCK.piecesOf(faction, PyramidSize.Small)[0] ?? -1

const CUP = SPOT(Suit.Cups)
const ROD = SPOT(Suit.Rods)
const SWORD = SPOT(Suit.Swords)

const square = (cards: number[]) =>
    cards.map((cardId, index) => ({ x: index % 3, y: Math.floor(index / 3), cards: [cardId] }))

// The action of the colour whose turn it is.
function turnAction(game: ZarcanaGame, state: ZarcanaProjectedState, fields: Fields): GameAction {
    const factionId = hydrate(state).turnFaction().id
    const playerId = hydrate(state).faction(factionId).playerId
    return userAction({ ...actionBase(game, playerId), factionId, ...fields })
}

type Fields = Record<string, unknown> & { type: ActionType }

function onHost(game: ZarcanaGame, state: ZarcanaProjectedState, fields: Fields) {
    const action = turnAction(game, state, fields)
    return engine.executeCanonicalAction({ game, state, action })
}

// Everything a play and the step after it leave but the state's own id and what it records of
// the actions that led there, whichever way they were sent: the turns' bounds are action counts,
// one fewer for a carried play.
function outcome(state: ZarcanaProjectedState) {
    const {
        actionCount: _count,
        actionChecksum: _checksum,
        id: _id,
        turnManager: _turns,
        ...rest
    } = state
    return rest
}

// The same step, taken after a separate play and carrying the play.
function bothWays(setup: PositionSetup, cardId: number, step: Fields) {
    const { game, state } = position(setup)
    const played = onHost(game, state, { type: ActionType.PlayCard, cardId }).updatedState
    const separate = onHost(game, played, step).updatedState
    const carried = onHost(game, state, { ...step, play: cardId }).updatedState
    return { separate, carried }
}

const rods: PositionSetup = {
    territories: square([CUP, ROD]),
    pyramids: [pyramid(small(0), 0, 0, Facing.East)],
    hands: [[ROD + 1, CUP + 1], [CUP + 2]]
}
const move: PowerUse = { kind: UseKind.Move, minionId: small(0), x: 1, y: 0 }

describe('a play carried by the step after it', () => {
    it('plays the card and uses its power in one action, as a play and then the use would', () => {
        const { separate, carried } = bothWays(rods, ROD + 1, {
            type: ActionType.UsePower,
            use: move
        })
        expect(outcome(carried)).toEqual(outcome(separate))
        expect(carried.discard).toEqual([ROD + 1])
        expect(carried.board.pyramids[0]?.x).toBe(1)
    })

    it('plays the card and skips its power', () => {
        const { separate, carried } = bothWays(rods, ROD + 1, { type: ActionType.SkipPower })
        expect(outcome(carried)).toEqual(outcome(separate))
    })

    it("plays the Fool and turns over the draw pile's top card", () => {
        const setup: PositionSetup = {
            territories: square([CUP, ROD]),
            pyramids: [pyramid(small(0), 0, 0, Facing.East)],
            hands: [[Major.Fool], [CUP + 2]],
            deck: [CUP + 1, ROD + 1]
        }
        const { separate, carried } = bothWays(setup, Major.Fool, {
            type: ActionType.TurnOverCard,
            revealsInfo: true
        })
        expect(outcome(carried)).toEqual(outcome(separate))
        expect(carried.discard).toEqual([Major.Fool, ROD + 1])
    })

    it('is refused for a step the play would not allow, a card not held, or a second play', () => {
        const { game, state } = position(rods)
        const refused = (from: ZarcanaProjectedState, fields: Fields) =>
            expect(() => onHost(game, from, fields)).toThrow()
        // A rod's power is a move: the Fool's turn-over needs the Fool
        refused(state, { type: ActionType.TurnOverCard, revealsInfo: true, play: ROD + 1 })
        refused(state, { type: ActionType.UsePower, use: move, play: CUP + 3 })
        const played = onHost(game, state, { type: ActionType.PlayCard, cardId: ROD + 1 })
        refused(played.updatedState, { type: ActionType.SkipPower, play: CUP + 1 })
        expect(state.machineState).toBe(MachineState.ChoosingOption)
    })
})

// A rod and a sword discarded for a wild power, used as a rod.
const wildPair = [ROD + 1, SWORD]
const pairHeld: PositionSetup = { ...rods, hands: [[...wildPair, CUP + 1], [CUP + 2]] }

describe('a pair discarded for a wild power, carried by the step after it', () => {
    it('discards the pair and uses the power in one action, or skips it', () => {
        const { game, state } = position(pairHeld)
        const discard = { type: ActionType.DiscardForWild, cardIds: wildPair }
        const discarded = onHost(game, state, discard).updatedState
        const steps: Fields[] = [
            { type: ActionType.UsePower, use: move },
            { type: ActionType.SkipPower }
        ]
        for (const step of steps) {
            const separate = onHost(game, discarded, step).updatedState
            const carried = onHost(game, state, { ...step, wildPair }).updatedState
            expect(outcome(carried)).toEqual(outcome(separate))
            expect(carried.discard).toEqual(wildPair)
        }
    })

    it('is refused for a card not held, one card twice, or beside a card played', () => {
        const { game, state } = position(pairHeld)
        const refused = (fields: Record<string, unknown>) =>
            expect(() =>
                onHost(game, state, { type: ActionType.UsePower, use: move, ...fields })
            ).toThrow()
        refused({ wildPair: [ROD + 1, ROD + 1] })
        refused({ wildPair: [ROD + 1, ROD + 3] })
        refused({ wildPair, play: CUP + 1 })
    })
})

// A step taken both as the host takes it and as the player's own client applies it ahead of the
// host: on the state projected for them, under the projected execution guard. The client's result
// is the host's, as that player sees it; an action the host refuses, the client refuses too,
// rather than leaving it to the host.
function onBothSides(setup: PositionSetup, fields: Fields) {
    const { game, state } = position(setup)
    const action = turnAction(game, state, fields)
    const perspective: Visibility.Perspective = {
        kind: 'player',
        playerId: action.playerId ?? ''
    }
    assert(ZarcanaGameStateValidator.Check(state), 'The test game is canonical')
    const config = { config: game.config }
    const projected = ZarcanaRuntime.visibility.state.project(state, perspective, config)
    const client = () => engine.execute({ action, state: projected, game, perspective })
    const host = () => engine.executeCanonicalAction({ action, state, game })
    return {
        same() {
            const updated = host().updatedState
            assert(ZarcanaGameStateValidator.Check(updated), 'The host keeps a whole state')
            const seen = ZarcanaRuntime.visibility.state.project(updated, perspective, config)
            expect(client().updatedState).toEqual(seen)
        },
        refused() {
            expect(host).toThrow()
            expect(client).toThrow()
            expect(client).not.toThrow(/Projected execution/)
        }
    }
}

describe("a player's own client applying a carried play ahead of the host", () => {
    it('plays a card with its power used', () => {
        onBothSides(rods, { type: ActionType.UsePower, use: move, play: ROD + 1 }).same()
    })

    it('plays a card with its power skipped', () => {
        onBothSides(rods, { type: ActionType.SkipPower, play: ROD + 1 }).same()
    })

    it('discards a pair with its wild power used', () => {
        onBothSides(pairHeld, { type: ActionType.UsePower, use: move, wildPair }).same()
    })

    it('refuses a play carried by a step the card does not lead to', () => {
        const fields = { type: ActionType.TurnOverCard, revealsInfo: true, play: ROD + 1 }
        onBothSides(rods, fields).refused()
    })
})
