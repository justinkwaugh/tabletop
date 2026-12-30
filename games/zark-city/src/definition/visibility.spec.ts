import { assert, type GameAction, getPrng, Visibility } from '@tabletop/common'
import { PyramidSize } from '@tabletop/card-territory'
import { describe, expect, it } from 'vitest'
import { ActionType } from './actions.js'
import { isAttack } from '../actions/attack.js'
import { isDrawCard } from '../actions/drawCard.js'
import { isRevealBids } from '../actions/revealBids.js'
import { ZarkCityRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { STOCK } from '../model/board.js'
import { ALL_CARDS, cardOf, isNumberCard, KING, ZarkSuit } from '../model/cards.js'
import { ZarkCityGameStateValidator, type ZarkCityProjectedState } from '../model/gameState.js'
import {
    actionBase,
    createGame,
    engine,
    hydrate,
    playerIdsFor,
    startGame,
    userAction,
    type ZarkCityGame
} from './tests/playthrough.js'
import { at, position } from './tests/position.js'

type Perspective = Visibility.Perspective

// The state as the Perspective sees it, from the canonical state the engine keeps.
function project(state: ZarkCityProjectedState, perspective: Perspective) {
    assert(ZarkCityGameStateValidator.Check(state), 'The engine keeps canonical state')
    return ZarkCityRuntime.visibility.state.project(state, perspective)
}
const projectAction = (action: GameAction, perspective: Perspective) =>
    ZarkCityRuntime.visibility.actions.project(action, perspective)
const spectator: Perspective = { kind: 'spectator' }
const player = (playerId: string): Perspective => ({ kind: 'player', playerId })

// Every Perspective at a table: the spectator and each player.
function perspectives(state: ZarkCityProjectedState): Perspective[] {
    return [spectator, ...state.factions.map((faction) => player(faction.playerId))]
}

function run(
    game: ZarkCityGame,
    state: ZarkCityProjectedState,
    factionId: number,
    fields: Record<string, unknown> & { type: ActionType }
) {
    const playerId = hydrate(state).faction(factionId).playerId
    const action: GameAction = userAction({ ...actionBase(game, playerId), factionId, ...fields })
    return engine.executeCanonicalAction({ game, state, action })
}

describe('what each player sees of the table', () => {
    it('shows a hand and a sealed bid to their owner alone, the deck to nobody', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(3)))
        const bidder = start.factions[0]
        assert(bidder?.hand, 'The bidder holds a hand')
        const cardId = bidder.hand.find(isNumberCard)
        const { updatedState: state } = run(game, start, bidder.id, {
            type: ActionType.Bid,
            cardId
        })
        expect(state.factions[0]?.bid).toBe(cardId)

        for (const perspective of perspectives(state)) {
            const view = project(state, perspective)
            expect(view.deck).toEqual({ items: [], remaining: state.deck.remaining })
            expect(view).not.toHaveProperty('masterSeed')
            expect(view.protectedPrng).not.toEqual(state.protectedPrng)
            for (const [index, faction] of view.factions.entries()) {
                const canonical = state.factions[index]
                assert(canonical, 'Every colour is projected')
                const own =
                    perspective.kind === 'player' && perspective.playerId === faction.playerId
                expect(faction.hand).toEqual(own ? canonical.hand : undefined)
                expect(faction.bid).toEqual(own ? canonical.bid : undefined)
                // How many cards a colour holds, and whether it has bid, are public.
                expect(faction.handCount).toBe(canonical.handCount)
                expect(faction.hasBid).toBe(canonical.hasBid)
            }
            expect(() => ZarkCityRuntime.hydrator.hydrateState(view)).not.toThrow()
        }
    })

    it('names a bid’s card to its bidder alone until the bids are shown to all', () => {
        const { game, state: start } = startGame(createGame({}, playerIdsFor(2)))
        let state = start
        const processed: GameAction[] = []
        for (const faction of start.factions) {
            const cardId = faction.hand?.find(isNumberCard)
            const result = run(game, state, faction.id, { type: ActionType.Bid, cardId })
            processed.push(...result.processedActions)
            state = result.updatedState
        }
        expect(state.machineState).toBe(MachineState.PlacingStarters)
        const bids = processed.filter((action) => action.type === ActionType.Bid)
        const reveal = processed.find(isRevealBids)
        assert(reveal, 'The bids are shown once all are in')
        assert(reveal.metadata, 'The bids shown are recorded')
        expect(bids).toHaveLength(2)
        for (const perspective of perspectives(state)) {
            for (const bid of bids) {
                const own = perspective.kind === 'player' && perspective.playerId === bid.playerId
                expect(Object.hasOwn(projectAction(bid, perspective), 'cardId')).toBe(own)
            }
            expect(projectAction(reveal, perspective)).toHaveProperty('metadata', reveal.metadata)
        }
    })

    it('lets no player turn the bids up before every bid is in', () => {
        const { game, state } = startGame(createGame({}, playerIdsFor(3)))
        const cardId = state.factions[0]?.hand?.find(isNumberCard)
        const bid = run(game, state, 0, { type: ActionType.Bid, cardId })
        const reveal = { type: ActionType.RevealBids, revealsInfo: true }
        expect(() => run(game, bid.updatedState, 1, reveal)).toThrow()
    })

    it('names the cards drawn, and an attack’s change, to the drawing player alone', () => {
        const kings = [cardOf(ZarkSuit.Stars, KING)]
        const draw = position({
            territories: [{ x: 0, y: 0, cardId: cardOf(ZarkSuit.Hearts, 2) }],
            pyramids: [at(STOCK.piecesOf(0, PyramidSize.Small)[0] ?? -1, 0, 0)],
            hands: [kings, []],
            drawn: false
        })
        const drawn = run(draw.game, draw.state, 0, {
            type: ActionType.DrawCard,
            revealsInfo: true
        })
        const attack = position({
            territories: [
                { x: 0, y: 0, cardId: cardOf(ZarkSuit.Hearts, 2) },
                { x: 1, y: 0, cardId: cardOf(ZarkSuit.Clubs, 3) }
            ],
            pyramids: [
                at(STOCK.piecesOf(0, PyramidSize.Small)[0] ?? -1, 0, 0),
                at(STOCK.piecesOf(1, PyramidSize.Small)[0] ?? -1, 1, 0)
            ],
            hands: [kings, []]
        })
        // A king's three points on a small pyramid: two over, two cards drawn.
        const attacked = run(attack.game, attack.state, 0, {
            type: ActionType.Attack,
            pieceId: STOCK.piecesOf(1, PyramidSize.Small)[0],
            cardIds: kings,
            revealsInfo: true
        })
        for (const [result, count] of [
            [drawn, 1],
            [attacked, 2]
        ] as const) {
            const [action] = result.processedActions
            assert(action, 'The draw is processed')
            const cards = isDrawCard(action) || isAttack(action) ? action.metadata?.drawn : []
            expect(cards).toHaveLength(count)
            for (const perspective of perspectives(result.updatedState)) {
                const own =
                    perspective.kind === 'player' && perspective.playerId === action.playerId
                const view = projectAction(action, perspective)
                expect(view).toHaveProperty('metadata.drawnCount', count)
                if (own) expect(view).toHaveProperty('metadata.drawn', cards)
                else expect(view).not.toHaveProperty('metadata.drawn')
                const state = project(result.updatedState, perspective)
                expect(() => ZarkCityRuntime.hydrator.hydrateState(state)).not.toThrow()
            }
        }
    })
})

describe('exploring from what a player sees', () => {
    // The cards a state holds anywhere: on the board, discarded, in hands and in the deck.
    function everyCard(state: ZarkCityProjectedState): number[] {
        return [
            ...state.board.territories.map((territory) => territory.cardId),
            ...state.discard,
            ...state.factions.flatMap((faction) => faction.hand ?? []),
            ...state.deck.items
        ].toSorted((a, b) => a - b)
    }

    it('deals the hidden cards anew, a number card in every hand while bids are open', () => {
        for (let seed = 1; seed <= 120; seed++) {
            const players = 2 + (seed % 4)
            const { game, state: start } = startGame(
                createGame({}, playerIdsFor(players)),
                String(seed).padStart(32, '0')
            )
            // The first colour has bid; the viewer is the last, yet to bid.
            const bidder = start.factions[0]
            const cardId = bidder?.hand?.find(isNumberCard)
            assert(bidder && cardId !== undefined, 'The first colour can bid')
            const { updatedState: state } = run(game, start, bidder.id, {
                type: ActionType.Bid,
                cardId
            })
            const viewer = state.factions.at(-1)
            assert(viewer, 'A viewer')
            const perspective = player(viewer.playerId)
            const view = project(state, perspective)
            const explored = ZarkCityRuntime.exploration.createFromProjectedState({
                game,
                state: view,
                actions: [],
                perspective,
                random: getPrng(seed)
            })
            assert(ZarkCityGameStateValidator.Check(explored), 'Exploration must be canonical')
            expect(everyCard(explored)).toEqual([...ALL_CARDS].toSorted((a, b) => a - b))
            expect(explored.factions.at(-1)?.hand).toEqual(viewer.hand)
            for (const [index, faction] of explored.factions.entries()) {
                expect(faction.handCount).toBe(state.factions[index]?.handCount)
                expect(faction.hand?.some(isNumberCard)).toBe(true)
            }
            const sealed = explored.factions[0]?.bid
            expect(sealed !== undefined && isNumberCard(sealed)).toBe(true)
            expect(explored.factions[0]?.hand).toContain(sealed)

            // The rest bid in the explored game, and every colour is seated.
            let next: ZarkCityProjectedState = explored
            for (const faction of explored.factions.slice(1)) {
                const bid = faction.hand?.find(isNumberCard)
                next = run(game, next, faction.id, {
                    type: ActionType.Bid,
                    cardId: bid
                }).updatedState
            }
            expect(next.machineState).toBe(MachineState.PlacingStarters)
            expect(next.turnManager.turnOrder.toSorted()).toEqual(playerIdsFor(players).toSorted())
        }
    })
})
