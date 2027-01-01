import {
    ActionSource,
    assertExists,
    Color,
    GameAction,
    GameState,
    HydratableAction,
    HydratableGameState,
    HydratedTurnManager,
    MachineContext,
    PlayerState,
    Prng,
    shuffle,
    type RandomFunction
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, it } from 'vitest'
import { Deck } from '../cards/deck.js'
import { dealPackets, packetForEach } from '../dealing/dealSchedule.js'
import { followSuit, ifAble, legalCards, onLead, whenVoid } from './legalPlay.js'
import { rankingBy, winningContribution } from './ranking.js'
import {
    addToTrick,
    cardContributionSchema,
    cardsInTricks,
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

// Hearts, by its rules alone: no title is planned. It shows whether the library suits a game that
// owes nothing to Königrufen. Passing and scoring are written here until the library has them.

const Suits = ['clubs', 'diamonds', 'spades', 'hearts']
const Ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const Pack = new Deck(Suits.flatMap((suit) => Ranks.map((rank) => ({ suit, rank }))))

const FirstLead = 'clubs-2'
const BlackQueen = 'spades-Q'
const HandSize = 13
const PassSize = 3
const AllPoints = 26

const isHeart = (cardId: string) => Pack.card(cardId).suit === 'hearts'
const pointsOf = (cardId: string) => (isHeart(cardId) ? 1 : cardId === BlackQueen ? 13 : 0)
const NoTrumps = rankingBy({
    suitOf: (cardId) => Pack.card(cardId).suit,
    strength: (cardId) => Ranks.indexOf(Pack.card(cardId).rank)
})

const Play = cardContributionSchema(Pack.cardIdSchema)
const HeartsState = Type.Object({
    ...GameState.properties,
    hands: Type.Record(Type.String(), Type.Array(Pack.cardIdSchema)),
    trick: Type.Optional(trickSchema(Play)),
    tricks: Type.Array(completedTrickSchema(Play))
})
const HeartsValidator = Compile(HeartsState)

class Hearts extends HydratableGameState<typeof HeartsState, PlayerState> {
    declare hands: Record<string, string[]>
    declare trick?: Trick
    declare tricks: CompletedTrick[]

    constructor(data: Type.Static<typeof HeartsState>) {
        super(data, HeartsValidator)
    }

    seats(): string[] {
        return this.turnManager.turnOrder
    }

    beginTurn(playerId: string) {
        this.turnManager.startTurn(playerId, this.actionCount)
        this.activePlayerIds = [playerId]
    }

    finishTurn() {
        this.turnManager.endTurn(this.actionCount)
        this.activePlayerIds = []
    }

    deal(random: RandomFunction) {
        const deck = Pack.cards.map((card) => card.id)
        shuffle(deck, random)
        for (const { to, cardIds } of dealPackets(deck, packetForEach(this.seats(), HandSize))
            .packets) {
            this.hands[to] = [...cardIds]
        }
        this.tricks = []
    }

    pass(places: number) {
        const seats = this.seats()
        const passed = seats.map((playerId) => this.hands[playerId].splice(0, PassSize))
        seats.forEach((_, index) => {
            this.hands[seats[(index + places) % seats.length]].push(...passed[index])
        })
    }

    startPlay() {
        const leaderId = this.seats().find((playerId) => this.hands[playerId].includes(FirstLead))
        assertExists(leaderId, `Nobody holds ${FirstLead}`)
        startTrick(this, leaderId)
    }

    nextToPlay(): string {
        return nextContributor(currentTrick(this), (playerId) =>
            this.turnManager.nextPlayer(playerId)
        )
    }

    legalPlays(playerId: string): string[] {
        const isFirstTrick = this.tricks.length === 0
        const isBroken = cardsInTricks(this.tricks).some(isHeart)
        return legalCards(
            {
                hand: this.hands[playerId],
                plays: currentTrick(this).plays,
                ranking: NoTrumps
            },
            [
                onLead(ifAble((cardId) => cardId === FirstLead)),
                ...(isBroken ? [] : [onLead(ifAble((cardId) => !isHeart(cardId)))]),
                followSuit,
                ...(isFirstTrick ? [whenVoid(ifAble((cardId) => pointsOf(cardId) === 0))] : [])
            ]
        )
    }

    play(playerId: string, cardId: string): string | undefined {
        this.hands[playerId] = this.hands[playerId].filter((held) => held !== cardId)
        const won = addToTrick(
            this,
            { playerId, cardId },
            {
                size: this.players.length,
                winnerOf: (plays) => winningContribution(plays, NoTrumps).playerId
            }
        )
        if (won !== undefined && !this.isHandOver()) {
            startTrick(this, won.winnerId)
        }
        return won?.winnerId
    }

    isHandOver(): boolean {
        return this.tricks.length === HandSize
    }
}

function scoreHand(tricks: readonly CompletedTrick[], seats: readonly string[]) {
    const taken = seats.map((playerId) =>
        cardsInTricks(tricksWonBy(tricks, [playerId])).reduce(
            (sum, cardId) => sum + pointsOf(cardId),
            0
        )
    )
    const shotTheMoon = taken.includes(AllPoints)
    return taken.map((points) => (shotTheMoon ? AllPoints - points : points))
}

const PlayACard = Type.Object({
    ...GameAction.properties,
    type: Type.Literal('PlayACard'),
    playerId: Type.String(),
    cardId: Pack.cardIdSchema
})
const PlayACardValidator = Compile(PlayACard)

class HydratedPlayACard extends HydratableAction<typeof PlayACard> {
    declare playerId: string
    declare cardId: string

    constructor(data: Type.Static<typeof PlayACard>) {
        super(data, PlayACardValidator)
    }

    apply(state: Hearts) {
        state.play(this.playerId, this.cardId)
    }
}

const handler = new TrickPlayHandler<Hearts>(PlayACard, ({ gameState }) =>
    gameState.isHandOver() ? 'Scoring' : 'Playing'
)

const Players = ['north', 'east', 'south', 'west'].map((playerId) => ({
    playerId,
    color: Color.Red
}))

function newGame(seed: number): { game: Hearts; random: RandomFunction } {
    const prng = { seed, invocations: 0 }
    const { random } = new Prng({ seed: seed + 1000, invocations: 0 })
    const game = new Hearts({
        id: 'hearts',
        gameId: 'game',
        players: Players,
        activePlayerIds: [],
        actionCount: 0,
        actionChecksum: 0,
        prng,
        machineState: 'Playing',
        turnManager: HydratedTurnManager.generate(Players, new Prng(prng).random),
        winningPlayerIds: [],
        hands: {},
        tricks: []
    })
    return { game, random }
}

type Turn = { playerId: string; hand: string[]; cardId: string; led?: string; broken: boolean }

function playOut(game: Hearts, random: RandomFunction): Turn[] {
    const turns: Turn[] = []
    game.machineState = 'Playing'
    while (game.machineState === 'Playing') {
        const context = new MachineContext({ gameState: game, gameConfig: {} })
        handler.enter(context)
        const asked = game
            .seats()
            .filter((playerId) => handler.validActionsForPlayer(playerId, context).length > 0)
        expect(asked).toEqual(game.activePlayerIds)
        const [playerId] = asked
        const legal = game.legalPlays(playerId)
        const cardId = legal[Math.floor(random() * legal.length)]
        turns.push({
            playerId,
            hand: [...game.hands[playerId]],
            cardId,
            led: game.trick?.plays[0]?.cardId,
            broken: turns.some((turn) => isHeart(turn.cardId))
        })
        const action = new HydratedPlayACard({
            id: 'play',
            gameId: 'game',
            source: ActionSource.User,
            type: 'PlayACard',
            playerId,
            cardId
        })
        expect(handler.isValidAction(action)).toBe(true)
        action.apply(game)
        game.machineState = handler.onAction(action, context)
    }
    return turns
}

function playedHands(count: number) {
    return Array.from({ length: count }, (_, index) => {
        const { game, random } = newGame(index + 1)
        game.deal(random)
        game.pass(index % 4)
        game.startPlay()
        const turns = playOut(game, random)
        return { game, turns }
    })
}

describe('Hearts on the library', () => {
    const hands = playedHands(60)
    const allTurns = hands.flatMap(({ turns }) => turns)

    it('plays every card once, in thirteen tricks', () => {
        for (const { game, turns } of hands) {
            expect(game.machineState).toBe('Scoring')
            expect(game.tricks).toHaveLength(HandSize)
            expect(new Set(turns.map(({ cardId }) => cardId)).size).toBe(Pack.cards.length)
            expect(turns[0].cardId).toBe(FirstLead)
        }
    })

    it('gives each trick to the highest card of the suit led, who leads the next', () => {
        for (const { game } of hands) {
            game.tricks.forEach(({ plays, winnerId }, index) => {
                const { suit } = Pack.card(plays[0].cardId)
                const following = plays.filter((play) => Pack.card(play.cardId).suit === suit)
                const best = Math.max(
                    ...following.map((play) => Ranks.indexOf(Pack.card(play.cardId).rank))
                )
                expect(
                    following.find((play) => Pack.card(play.cardId).rank === Ranks[best])?.playerId
                ).toBe(winnerId)
                expect(game.tricks[index + 1]?.plays[0].playerId ?? winnerId).toBe(winnerId)
            })
        }
    })

    it('never lets a player who can follow discard', () => {
        const discards = allTurns.filter(
            ({ led, cardId }) => led !== undefined && Pack.card(led).suit !== Pack.card(cardId).suit
        )
        expect(discards.length).toBeGreaterThan(0)
        for (const { led, hand } of discards) {
            expect(hand.some((held) => Pack.card(held).suit === Pack.card(led ?? '').suit)).toBe(
                false
            )
        }
    })

    it('lets hearts be led only once broken, or from a hand of nothing else', () => {
        const heartLeads = allTurns.filter(
            ({ led, cardId }) => led === undefined && isHeart(cardId)
        )
        expect(heartLeads.length).toBeGreaterThan(0)
        expect(heartLeads.every(({ broken, hand }) => broken || hand.every(isHeart))).toBe(true)
    })

    it('keeps points out of the first trick', () => {
        for (const { turns } of hands) {
            expect(turns.slice(0, 4).map(({ cardId }) => pointsOf(cardId))).toEqual([0, 0, 0, 0])
        }
    })

    it('shares out all the points of every hand', () => {
        for (const { game } of hands) {
            const total = scoreHand(game.tricks, game.seats()).reduce((sum, each) => sum + each, 0)
            expect([AllPoints, 3 * AllPoints]).toContain(total)
        }
    })

    it('turns the points round when one player takes them all', () => {
        const trick = (winnerId: string, ...cardIds: string[]): CompletedTrick => ({
            winnerId,
            plays: cardIds.map((cardId) => ({ playerId: winnerId, cardId }))
        })
        const allHearts = Ranks.map((rank) => `hearts-${rank}`)
        const seats = Players.map(({ playerId }) => playerId)
        expect(scoreHand([trick('east', ...allHearts, BlackQueen)], seats)).toEqual([26, 0, 26, 26])
        expect(scoreHand([trick('east', ...allHearts), trick('west', BlackQueen)], seats)).toEqual([
            0, 13, 0, 13
        ])
    })

    it('refuses a move that is not a card played', () => {
        const other = new TrickPlayHandler<Hearts>(
            Type.Object({ ...GameAction.properties, type: Type.Literal('Bid') }),
            () => 'Playing'
        )
        const action = new HydratedPlayACard({
            id: 'play',
            gameId: 'game',
            source: ActionSource.User,
            type: 'PlayACard',
            playerId: 'north',
            cardId: FirstLead
        })
        expect(other.isValidAction(action)).toBe(false)
    })
})
