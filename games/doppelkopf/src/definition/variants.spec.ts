import { assert, type GameAction, type Visibility } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isPassArmut, isReturnArmut } from '../actions/armut.js'
import { isDealHand } from '../actions/dealHand.js'
import { isEndHand } from '../actions/endHand.js'
import { isForceAnnouncement } from '../actions/forceAnnouncement.js'
import { isPlayCard } from '../actions/playCard.js'
import { isResolveReservations } from '../actions/resolveReservations.js'
import { GameKind, type Reservation } from '../components/gameKinds.js'
import { Pig } from '../components/ranking.js'
import { Call, Side } from '../model/announcements.js'
import { DoppelkopfGameStateValidator } from '../model/gameState.js'
import {
    playLegalCard,
    playOutHand,
    sayGesund,
    setHands,
    startReserving,
    type TestSession
} from '../util/testHelper.js'
import type { DoppelkopfGameConfig } from './config.js'
import { variantsOf } from './config.js'
import { DoppelkopfRuntime } from './runtime.js'
import { MachineState } from './states.js'

// Three trumps, the rest plain.
const PoorHand = [
    'hearts-10-1',
    'diamonds-A-1',
    'clubs-J-1',
    'clubs-A-1',
    'clubs-A-2',
    'clubs-10-1',
    'clubs-10-2',
    'clubs-K-1',
    'clubs-K-2',
    'clubs-9-1',
    'clubs-9-2',
    'spades-A-1'
]

const FiveNines = ['clubs-9-1', 'clubs-9-2', 'spades-9-1', 'spades-9-2', 'hearts-9-1']

function copies(face: string): string[] {
    return [`${face}-1`, `${face}-2`]
}

function start(config: Partial<DoppelkopfGameConfig>, hands: readonly (readonly string[])[]) {
    const session = startReserving({ compulsorySolo: false, ...config })
    setHands(session, hands)
    return { session, seats: session.hydrated().seats() }
}

function answer(session: TestSession, reservations: readonly (Reservation | undefined)[]) {
    for (const reservation of reservations) {
        session.reserve(reservation)
    }
}

function view(session: TestSession, playerId: string) {
    const state = session.state
    assert(DoppelkopfGameStateValidator.Check(state), 'The test game is canonical')
    const perspective: Visibility.Perspective = { kind: 'player', playerId }
    return DoppelkopfRuntime.visibility.state.project(state, perspective, {
        config: session.game.config
    })
}

describe('the options', () => {
    it('turn Armut and five nines on by default, and the rest off', () => {
        expect(variantsOf({})).toMatchObject({
            armut: true,
            fiveNinesRedeal: true,
            forcedAnnouncement: false,
            schweine: false,
            hyperschweine: false
        })
    })

    it('need Schweine for Hyperschweine, and nines for five nines', () => {
        expect(variantsOf({ hyperschweine: true }).hyperschweine).toBe(false)
        expect(variantsOf({ schweine: true, hyperschweine: true }).hyperschweine).toBe(true)
        expect(variantsOf({ withoutNines: true }).fiveNinesRedeal).toBe(false)
    })
})

describe('an Armut', () => {
    it('may be reserved with three trumps or fewer, and only when Armut is on', () => {
        const { session, seats } = start({}, [PoorHand])
        expect(session.hydrated().availableReservations(seats[0])).toContain(GameKind.Armut)
        expect(session.hydrated().availableReservations(seats[1])).not.toContain(GameKind.Armut)
        const off = start({ armut: false }, [PoorHand])
        expect(off.session.hydrated().availableReservations(off.seats[0])).not.toContain(
            GameKind.Armut
        )
    })

    it('passes three cards with every trump, to the first player left of it who takes them', () => {
        const { session, seats } = start({}, [PoorHand])
        const [p0, p1, p2, p3] = seats
        answer(session, [GameKind.Armut, undefined, undefined, undefined])
        expect(session.state.machineState).toBe(MachineState.ArmutPassing)
        expect(session.activePlayerId()).toBe(p0)
        expect(() => session.passArmut(['hearts-10-1', 'diamonds-A-1', 'clubs-A-1'])).toThrow()
        session.passArmut(PoorHand.slice(0, 3))
        expect(session.hydrated().player(p0).handCount).toBe(9)
        expect(session.activePlayerId()).toBe(p1)
        session.declineArmut()
        expect(session.activePlayerId()).toBe(p2)
        session.takeArmut()
        expect(session.hand(p2)).toEqual(expect.arrayContaining(PoorHand.slice(0, 3)))
        expect(session.hydrated().player(p2).handCount).toBe(15)
        expect(session.state.machineState).toBe(MachineState.ArmutReturning)
        session.returnArmut(['hearts-10-1', 'clubs-J-1', session.hand(p2)[0]])
        expect(session.hydrated().player(p0).handCount).toBe(12)
        expect(session.state.contract).toEqual({
            kind: GameKind.Armut,
            playerId: p0,
            partnerId: p2
        })
        const state = session.hydrated()
        expect(seats.map((playerId) => state.publicSideOf(playerId))).toEqual([
            Side.Re,
            Side.Kontra,
            Side.Re,
            Side.Kontra
        ])
        expect(session.activePlayerId()).toBe(p0)
        expect(session.validActions(p3)).toContain('Announce')
        playOutHand(session)
        expect(session.actions.findLast(isEndHand)?.metadata).toMatchObject({
            contract: { kind: GameKind.Armut },
            rePlayerIds: [p0, p2],
            solo: false
        })
    })

    it('shows the passed and returned cards only to the two players', () => {
        const { session, seats } = start({}, [PoorHand])
        const [p0, p1, p2] = seats
        answer(session, [GameKind.Armut, undefined, undefined, undefined])
        session.passArmut(PoorHand.slice(0, 3))
        expect(view(session, p0).players[0].armutCards).toEqual(PoorHand.slice(0, 3))
        expect(view(session, p1).players.every((player) => !player.armutCards)).toBe(true)
        session.declineArmut()
        session.takeArmut()
        const returned = session.hand(p2).slice(0, 3)
        session.returnArmut(returned)
        const context = { config: session.game.config }
        const project = (playerId: string, find: (action: GameAction) => boolean) => {
            const action = session.actions.findLast((candidate) => find(candidate))
            assert(action !== undefined, 'The action was taken')
            return DoppelkopfRuntime.visibility.actions.project(
                action,
                { kind: 'player', playerId },
                context
            )
        }
        expect('cardIds' in project(p2, isPassArmut)).toBe(false)
        expect('cardIds' in project(p0, isReturnArmut)).toBe(false)
        const giverHand = view(session, p0).players.find((player) => player.playerId === p0)?.hand
        expect(giverHand).toEqual(expect.arrayContaining(returned))
        expect(view(session, p1).players.find((player) => player.playerId === p0)?.hand).toBe(
            undefined
        )
    })

    it('that nobody takes is dealt again by the same dealer, and the hand does not count', () => {
        const { session, seats } = start({}, [PoorHand])
        const { dealerId } = session.state
        answer(session, [GameKind.Armut, undefined, undefined, undefined])
        session.passArmut(PoorHand.slice(0, 3))
        session.declineArmut()
        session.declineArmut()
        session.declineArmut()
        expect(session.state.dealerId).toBe(dealerId)
        expect(session.hydrated().dealNumber()).toBe(1)
        // The deal is new to the table all the same.
        expect(session.state.dealCount).toBe(2)
        expect(session.actions.findLast(isDealHand)?.metadata).toMatchObject({ again: true })
        expect(session.state.machineState).toBe(MachineState.Reserving)
        expect(session.hydrated().seats()).toEqual(seats)
    })

    it('ranks below a solo and above a Hochzeit', () => {
        const hochzeit = [...PoorHand.slice(3), 'clubs-Q-1', 'clubs-Q-2', 'spades-K-1']
        const { session, seats } = start({}, [hochzeit, PoorHand])
        answer(session, [GameKind.Hochzeit, GameKind.Armut, GameKind.Queens, undefined])
        const named = session.actions.findLast(isResolveReservations)?.metadata?.named
        expect(named?.map(({ kind, playerId }) => [kind, playerId])).toEqual([
            [GameKind.Hochzeit, seats[0]],
            [GameKind.Armut, seats[1]],
            [GameKind.Queens, seats[2]]
        ])
    })
})

describe('five nines', () => {
    it('deal the hand again at once, showing the nines, unless Armut may be chosen', () => {
        const strong = [...FiveNines, 'clubs-Q-1', 'clubs-Q-2', 'spades-Q-1', 'hearts-Q-1']
        const { session, seats } = start({}, [[], strong])
        expect(session.hydrated().redealsAtOnce()).toBe(seats[1])
        const poor = [...FiveNines, ...PoorHand.slice(0, 7)]
        const choice = start({}, [poor])
        expect(choice.session.hydrated().redealsAtOnce()).toBeUndefined()
        expect(choice.session.hydrated().availableReservations(choice.seats[0])).toEqual(
            expect.arrayContaining([GameKind.Armut, GameKind.NeuGeben])
        )
        const off = start({ fiveNinesRedeal: false }, [[], strong])
        expect(off.session.hydrated().redealsAtOnce()).toBeUndefined()
    })

    it('dealt in play are dealt again by the same dealer, and the hand does not count', () => {
        const session = startReserving()
        for (let hand = 0; hand < 24; hand++) {
            sayGesund(session)
            playOutHand(session)
            if (
                session.actions.some((action) => isDealHand(action) && action.metadata?.fiveNines)
            ) {
                break
            }
        }
        const deals = session.actions.filter(isDealHand)
        const index = deals.findIndex((deal) => deal.metadata?.fiveNines)
        assert(index > 0, 'Some hand holds five nines')
        const [shown, again] = [deals[index].metadata, deals[index + 1].metadata]
        expect(shown?.fiveNines?.cardIds.length).toBeGreaterThanOrEqual(5)
        expect(again).toMatchObject({ again: true, deal: shown?.deal, dealerId: shown?.dealerId })
    })

    it('named as Neu geben deal the hand again, above every other reservation', () => {
        const poor = [...FiveNines, ...PoorHand.slice(0, 7)]
        const { session, seats } = start({}, [[], poor])
        answer(session, [GameKind.Queens, GameKind.NeuGeben, undefined, undefined])
        const resolved = session.actions.findLast(isResolveReservations)?.metadata
        expect(resolved?.contract).toEqual({ kind: GameKind.NeuGeben, playerId: seats[1] })
        expect(resolved?.nines).toEqual(FiveNines)
        expect(session.hydrated().dealNumber()).toBe(1)
        expect(session.state.machineState).toBe(MachineState.Reserving)
    })
})

describe('Schweine', () => {
    const pigs = ['diamonds-A-1', 'diamonds-A-2']
    const pigHand = [
        ...pigs,
        ...['clubs-A', 'clubs-10', 'clubs-K', 'clubs-9', 'spades-A'].flatMap(copies)
    ]
    // Plain cards beside the given ones, so nobody holds both Queens of Clubs.
    const besides = (cards: readonly string[]) => [
        ...cards,
        ...['spades-10', 'spades-K', 'spades-9', 'hearts-A', 'hearts-K']
            .flatMap(copies)
            .slice(0, 12 - cards.length)
    ]

    it('are declared with the first Ace of Diamonds, and then rank above the Dullen', () => {
        const { session, seats } = start({ schweine: true }, [pigHand, besides(['hearts-10-1'])])
        sayGesund(session)
        session.declare('diamonds-A-1')
        expect(session.actions.findLast(isPlayCard)?.metadata?.pig).toBe(Pig.Schweine)
        expect(session.state.schweine).toBe(seats[0])
        session.play('hearts-10-1')
        playLegalCard(session)
        playLegalCard(session)
        expect(session.actions.findLast(isPlayCard)?.metadata?.trickWinnerId).toBe(seats[0])
    })

    it('are not declared unless asked, nor when the option is off', () => {
        const { session } = start({ schweine: true }, [pigHand])
        sayGesund(session)
        session.play('diamonds-A-1')
        expect(session.state.schweine).toBeUndefined()
        const off = start({}, [pigHand])
        sayGesund(off.session)
        expect(() => off.session.declare('diamonds-A-1')).toThrow()
    })

    it('are not in a solo, nor for a player keeping a Hochzeit silent', () => {
        const solo = start({ schweine: true }, [pigHand])
        answer(solo.session, [GameKind.Diamonds, undefined, undefined, undefined])
        expect(solo.session.hydrated().declarablePig(solo.seats[0], 'diamonds-A-1')).toBe(undefined)
        const silent = start({ schweine: true }, [[...pigs, 'clubs-Q-1', 'clubs-Q-2']])
        sayGesund(silent.session)
        expect(silent.session.hydrated().declarablePig(silent.seats[0], 'diamonds-A-1')).toBe(
            undefined
        )
    })

    it('keep their rank when a Hochzeit is played alone, but cannot be declared after', () => {
        const dullen = ['hearts-10-1', 'hearts-10-2', 'clubs-Q-1', 'clubs-Q-2']
        const hochzeit = [...dullen, ...pigHand.slice(0, 8)]
        const declared = start({ schweine: true }, [hochzeit])
        answer(declared.session, [GameKind.Hochzeit, undefined, undefined, undefined])
        declared.session.declare('diamonds-A-1')
        playLegalCard(declared.session)
        playLegalCard(declared.session)
        playLegalCard(declared.session)
        for (const cardId of ['hearts-10-1', 'hearts-10-2']) {
            declared.session.play(cardId)
            playLegalCard(declared.session)
            playLegalCard(declared.session)
            playLegalCard(declared.session)
        }
        const state = declared.session.hydrated()
        expect(state.hochzeitSettled()).toEqual({ trickIndex: 2 })
        expect(state.ranking().trumps[0]).toEqual({ suit: 'diamonds', rank: 'A' })

        const late = start({ schweine: true }, [hochzeit])
        answer(late.session, [GameKind.Hochzeit, undefined, undefined, undefined])
        for (const cardId of ['clubs-Q-1', 'hearts-10-1', 'hearts-10-2']) {
            late.session.play(cardId)
            playLegalCard(late.session)
            playLegalCard(late.session)
            playLegalCard(late.session)
        }
        expect(late.session.hydrated().hochzeitSettled()).toEqual({ trickIndex: 2 })
        expect(late.session.hydrated().declarablePig(late.seats[0], 'diamonds-A-1')).toBe(undefined)
    })

    it('are beaten by Hyperschweine, declared with the first Nine of Diamonds after them', () => {
        const nines = ['diamonds-9-1', 'diamonds-9-2']
        const { session, seats } = start({ schweine: true, hyperschweine: true }, [
            pigHand,
            besides(nines)
        ])
        sayGesund(session)
        expect(session.hydrated().declarablePig(seats[1], 'diamonds-9-1')).toBeUndefined()
        session.declare('diamonds-A-1')
        session.declare('diamonds-9-1')
        expect(session.state.hyperschweine).toBe(seats[1])
        playLegalCard(session)
        playLegalCard(session)
        expect(session.actions.findLast(isPlayCard)?.metadata?.trickWinnerId).toBe(seats[1])
    })
})

describe('the forced announcement', () => {
    // Forehand leads an Ace of Clubs to a trick of 42, and holds a Queen of Clubs.
    const rich = [['clubs-A-1', 'clubs-Q-1'], ['clubs-A-2'], ['clubs-10-1'], ['clubs-10-2']]

    function playRichTrick(session: TestSession) {
        for (const cardId of ['clubs-A-1', 'clubs-A-2', 'clubs-10-1', 'clubs-10-2']) {
            session.play(cardId)
        }
    }

    it('announces for the winner of a first trick worth 30 or more', () => {
        const { session, seats } = start({ forcedAnnouncement: true }, rich)
        sayGesund(session)
        playRichTrick(session)
        const forced = session.actions.findLast(isForceAnnouncement)
        expect(forced?.revealsInfo).toBe(true)
        expect(forced?.metadata).toEqual({ playerId: seats[0], announced: true, side: Side.Re })
        expect(session.state.announcements).toEqual([
            { playerId: seats[0], side: Side.Re, call: Call.Side, cardsInHand: 11, forced: true }
        ])
        expect(session.hydrated().availableCalls(seats[0])).toContain(Call.No90)
    })

    it('adds nothing when the side has already announced, or the option is off', () => {
        const { session, seats } = start({ forcedAnnouncement: true }, rich)
        sayGesund(session)
        session.announce(seats[0], Call.Side)
        playRichTrick(session)
        expect(session.actions.findLast(isForceAnnouncement)?.metadata).toEqual({
            playerId: seats[0],
            announced: false
        })
        expect(session.state.announcements).toHaveLength(1)
        const off = start({}, rich)
        sayGesund(off.session)
        playRichTrick(off.session)
        expect(off.session.actions.some(isForceAnnouncement)).toBe(false)
    })

    it('waits in a Hochzeit for the trick after the partner is found', () => {
        const hochzeit = [
            ['clubs-Q-1', 'clubs-Q-2', 'clubs-A-1', 'hearts-10-2'],
            ['hearts-10-1', 'clubs-A-2'],
            ['clubs-10-1'],
            ['clubs-10-2']
        ]
        const { session, seats } = start({ forcedAnnouncement: true }, hochzeit)
        answer(session, [GameKind.Hochzeit, undefined, undefined, undefined])
        session.play('clubs-Q-1')
        session.play('hearts-10-1')
        playLegalCard(session)
        playLegalCard(session)
        expect(session.actions.some(isForceAnnouncement)).toBe(false)
        expect(session.activePlayerId()).toBe(seats[1])
        session.play('clubs-A-2')
        session.play('clubs-10-1')
        session.play('clubs-10-2')
        session.play('clubs-A-1')
        expect(session.actions.findLast(isForceAnnouncement)?.metadata).toEqual({
            playerId: seats[1],
            side: Side.Re,
            announced: true
        })
    })
})
