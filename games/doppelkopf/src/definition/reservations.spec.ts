import { assert, type Visibility } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isDealHand } from '../actions/dealHand.js'
import { isEndHand } from '../actions/endHand.js'
import { isPlayCard } from '../actions/playCard.js'
import { isReserve } from '../actions/reserve.js'
import { isResolveReservations } from '../actions/resolveReservations.js'
import { GameKind, Solos, type Reservation } from '../components/gameKinds.js'
import { Call, Side } from '../model/announcements.js'
import { DoppelkopfGameStateValidator } from '../model/gameState.js'
import { Said } from '../model/playerState.js'
import {
    playLegalCard,
    playOutHand,
    playTricks,
    sayGesund,
    setHands,
    startReserving,
    type TestSession
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { TimesAround } from './config.js'
import { DoppelkopfRuntime } from './runtime.js'
import { MachineState } from './states.js'

function reserveAll(session: TestSession, reservations: readonly (Reservation | undefined)[]) {
    for (const reservation of reservations) {
        session.reserve(reservation)
    }
}

// Forehand holds both Queens of Clubs, and takes as many tricks as it has Dullen.
function dealHochzeit(session: TestSession, forehandDullen: number) {
    const dullen = ['hearts-10-1', 'hearts-10-2']
    setHands(session, [
        ['clubs-Q-1', 'clubs-Q-2', ...dullen.slice(0, forehandDullen)],
        dullen.slice(forehandDullen),
        [],
        []
    ])
    const [p0, p1, p2, p3] = session.hydrated().seats()
    return { p0, p1, p2, p3 }
}

describe('the reservation round', () => {
    it('asks everyone at once, and plays a normal game when all say gesund', () => {
        const session = startReserving()
        const seats = session.hydrated().seats()
        expect(session.state.activePlayerIds).toEqual(seats)
        for (const playerId of seats) {
            expect(session.validActions(playerId)).toEqual([ActionType.Reserve])
        }
        for (const [answered, playerId] of [...seats].reverse().entries()) {
            expect(session.state.activePlayerIds).toEqual(seats.slice(0, 4 - answered))
            session.reserve(undefined, playerId)
        }
        expect(session.state.contract).toEqual({ kind: GameKind.Normal })
        expect(session.activePlayerId()).toBe(seats[0])
        expect(session.actions.findLast(isResolveReservations)?.metadata).toEqual({
            answers: seats.map((playerId) => ({ playerId, said: Said.Gesund })),
            named: [],
            contract: { kind: GameKind.Normal }
        })
    })

    it('lets each player answer only once', () => {
        const session = startReserving()
        const [p0] = session.hydrated().seats()
        session.reserve(undefined, p0)
        expect(session.validActions(p0)).toEqual([])
        expect(() => session.reserve(GameKind.Queens, p0)).toThrow()
    })

    it('holds play and announcements back until it is over', () => {
        const session = startReserving()
        const [p0] = session.hydrated().seats()
        expect(session.validActions(p0)).toEqual([ActionType.Reserve])
        expect(() => session.announce(p0, Call.Side)).toThrow()
        expect(() => session.play(session.hand(p0)[0])).toThrow()
    })

    it('lets only a player with both Queens of Clubs reserve a Hochzeit', () => {
        const session = startReserving()
        setHands(session, [['clubs-Q-1'], ['clubs-Q-2'], [], []])
        expect(() => session.reserve(GameKind.Hochzeit)).toThrow()
        dealHochzeit(session, 0)
        session.reserve(GameKind.Hochzeit)
        expect(session.state.players[0]).toMatchObject({ spoken: true, said: Said.Vorbehalt })
    })

    it('names reservations in seat order, each only when it outranks those named before', () => {
        const session = startReserving({ compulsorySolo: false })
        const { p0, p2 } = dealHochzeit(session, 0)
        reserveAll(session, [GameKind.Hochzeit, undefined, GameKind.Queens, GameKind.Jacks])
        const result = session.actions.findLast(isResolveReservations)?.metadata
        expect(result?.named).toEqual([
            { kind: GameKind.Hochzeit, playerId: p0 },
            { kind: GameKind.Queens, playerId: p2 }
        ])
        expect(result?.answers.map(({ said }) => said)).toEqual([
            Said.Vorbehalt,
            Said.Gesund,
            Said.Vorbehalt,
            Said.Vorbehalt
        ])
        expect(session.state.contract).toEqual({ kind: GameKind.Queens, playerId: p2 })
    })

    it('puts a compulsory solo before an earlier voluntary one', () => {
        const session = startReserving()
        const [p0, p1] = session.hydrated().seats()
        session.edit((state) => {
            state.owedSolos = state.owedSolos.filter((playerId) => playerId !== p0)
        })
        reserveAll(session, [GameKind.Queens, GameKind.Jacks, undefined, undefined])
        expect(session.state.contract).toEqual({
            kind: GameKind.Jacks,
            playerId: p1,
            compulsory: true
        })
    })

    it('tells the others only who has answered until everyone has', () => {
        const session = startReserving()
        const seats = session.hydrated().seats()
        const [p0] = seats
        session.reserve(GameKind.Queens)
        const action = session.actions.findLast(isReserve)
        const state = session.state
        assert(action && DoppelkopfGameStateValidator.Check(state), 'The test game is canonical')
        const context = { config: session.game.config }
        const viewers: Visibility.Perspective[] = [
            ...seats.map((playerId) => ({ kind: 'player', playerId }) as const),
            { kind: 'spectator' }
        ]
        for (const viewer of viewers) {
            const own = viewer.kind === 'player' && viewer.playerId === p0
            const seen = DoppelkopfRuntime.visibility.actions.project(action, viewer, context)
            expect('metadata' in seen).toBe(false)
            expect('reservation' in seen).toBe(own)
            const view = DoppelkopfRuntime.visibility.state.project(state, viewer, context)
            const speaker = view.players.find((player) => player.playerId === p0)
            expect(speaker?.spoken).toBe(true)
            expect(speaker?.said).toBe(own ? Said.Vorbehalt : undefined)
            expect(speaker?.reservation).toBe(own ? GameKind.Queens : undefined)
            expect(() => DoppelkopfRuntime.hydrator.hydrateState(view)).not.toThrow()
        }
    })

    it('reveals the answers once everyone has given one', () => {
        const session = startReserving()
        sayGesund(session)
        expect(session.actions.findLast(isResolveReservations)?.revealsInfo).toBe(true)
    })
})

describe('a solo', () => {
    it.each(Solos)('of %s is one Re player against three, for three times the score', (solo) => {
        const session = startReserving({ compulsorySolo: false })
        const [, p1, ...rest] = session.hydrated().seats()
        session.reserve()
        session.reserve(solo)
        reserveAll(session, [undefined, undefined])
        const state = session.hydrated()
        expect(state.publicSideOf(p1)).toBe(Side.Re)
        expect(rest.map((playerId) => state.publicSideOf(playerId))).toEqual([
            Side.Kontra,
            Side.Kontra
        ])
        playOutHand(session)
        const result = session.actions.findLast(isEndHand)?.metadata
        expect(result).toMatchObject({
            contract: { kind: solo, playerId: p1 },
            rePlayerIds: [p1],
            solo: true
        })
        expect(result?.scoreChanges[p1]).toBe((result?.value ?? 0) * 3)
    })

    it('a player chose to play is led by Forehand, and the deal passes on', () => {
        const session = startReserving({ compulsorySolo: false })
        const [p0] = session.hydrated().seats()
        reserveAll(session, [undefined, GameKind.Queens, undefined, undefined])
        expect(session.activePlayerId()).toBe(p0)
        playOutHand(session)
        expect(session.state.dealerId).toBe(p0)
    })

    it('a player owed is led by them, dealt again by the same dealer, and owed no more', () => {
        const session = startReserving()
        const { dealerId } = session.state
        const [, p1] = session.hydrated().seats()
        reserveAll(session, [undefined, GameKind.Queens, undefined, undefined])
        expect(session.activePlayerId()).toBe(p1)
        expect(session.state.owedSolos).not.toContain(p1)
        playOutHand(session)
        expect(session.state.dealerId).toBe(dealerId)
        expect(session.state.owedSolos).toHaveLength(3)
    })
})

describe('compulsory solos', () => {
    it('are forced on the last four hands, from the dealer’s left, and the deal passes on', () => {
        const session = startReserving({ timesAround: TimesAround.Two })
        expect(session.state.totalDeals).toBe(12)
        for (let hand = 0; hand < 8; hand++) {
            sayGesund(session)
            while (session.state.machineState === MachineState.Playing) {
                playLegalCard(session)
            }
        }
        expect(session.state.machineState).toBe(MachineState.Reserving)
        const [p0, p1] = session.hydrated().seats()
        expect(session.hydrated().forcedSoloistId()).toBe(p0)
        expect(session.validActions(p1)).toEqual([])
        expect(() => session.reserve()).toThrow()
        session.reserve(GameKind.Fleischlos)
        expect(session.state.contract).toEqual({
            kind: GameKind.Fleischlos,
            playerId: p0,
            compulsory: true,
            forced: true
        })
        expect(session.activePlayerId()).toBe(p0)
        while (session.state.machineState === MachineState.Playing) {
            playLegalCard(session)
        }
        expect(session.state.dealerId).toBe(p0)
        expect(session.hydrated().forcedSoloistId()).toBe(p1)
        while (session.state.machineState !== MachineState.EndOfGame) {
            sayGesund(session)
            playOutHand(session)
        }
        expect(session.state.owedSolos).toEqual([])
        expect(session.actions.filter(isEndHand)).toHaveLength(12)
        expect(
            session.actions.filter((action) => isDealHand(action) && !action.metadata?.again)
        ).toHaveLength(11)
    })
})

describe('a Hochzeit', () => {
    it('makes the first other trick-winner the partner, and then tells the sides', () => {
        const session = startReserving()
        const { p0, p1, p2 } = dealHochzeit(session, 0)
        session.reserve(GameKind.Hochzeit)
        sayGesund(session)
        expect(session.hydrated().publicSideOf(p0)).toBe(Side.Re)
        expect(session.hydrated().publicSideOf(p1)).toBeUndefined()
        expect(() => session.announce(p0, Call.Side)).toThrow()
        for (const cardId of ['clubs-Q-1', 'hearts-10-1']) {
            session.play(cardId)
        }
        playLegalCard(session)
        playLegalCard(session)
        expect(session.actions.findLast(isPlayCard)?.metadata?.hochzeit).toEqual({
            partnerId: p1
        })
        expect(session.hydrated().publicSideOf(p1)).toBe(Side.Re)
        expect(session.hydrated().publicSideOf(p2)).toBe(Side.Kontra)
        playOutHand(session)
        expect(session.actions.findLast(isEndHand)?.metadata).toMatchObject({
            contract: { kind: GameKind.Hochzeit, playerId: p0 },
            rePlayerIds: [p0, p1],
            solo: false
        })
    })

    it('puts every deadline a card later for each trick before the sides are settled', () => {
        const session = startReserving({ secondDulleWins: false })
        const { p0, p2 } = dealHochzeit(session, 1)
        session.reserve(GameKind.Hochzeit)
        sayGesund(session)
        session.play('hearts-10-1')
        session.play(
            session
                .hydrated()
                .legalPlays(session.activePlayerId())
                .find((cardId) => cardId !== 'hearts-10-2') ?? ''
        )
        playLegalCard(session)
        playLegalCard(session)
        expect(session.hydrated().availableCalls(p0)).toEqual([])
        session.play('clubs-Q-1')
        session.play('hearts-10-2')
        playLegalCard(session)
        playLegalCard(session)
        expect(session.hydrated().availableCalls(p0)).toContain(Call.Side)
        playTricks(session, 1)
        expect(session.hydrated().player(p2).handCount).toBe(9)
        expect(session.hydrated().availableCalls(p2)).toEqual([])
    })

    it('becomes a solo when its player takes the first three tricks', () => {
        const session = startReserving()
        const { p0, p1 } = dealHochzeit(session, 2)
        session.reserve(GameKind.Hochzeit)
        sayGesund(session)
        for (const cardId of ['hearts-10-1', 'hearts-10-2', 'clubs-Q-1']) {
            session.play(cardId)
            playLegalCard(session)
            playLegalCard(session)
            playLegalCard(session)
        }
        expect(session.actions.findLast(isPlayCard)?.metadata?.hochzeit).toEqual({})
        expect(session.hydrated().publicSideOf(p1)).toBe(Side.Kontra)
        expect(session.hydrated().availableCalls(p1)).toContain(Call.Side)
        playOutHand(session)
        expect(session.actions.findLast(isEndHand)?.metadata).toMatchObject({
            rePlayerIds: [p0],
            solo: true
        })
        expect(session.state.owedSolos).toContain(p0)
    })

    it('said as gesund is played silently', () => {
        const session = startReserving()
        const { p0 } = dealHochzeit(session, 0)
        sayGesund(session)
        expect(session.state.contract).toEqual({ kind: GameKind.Normal })
        expect(session.hydrated().publicSideOf(p0)).toBeUndefined()
        expect(session.hydrated().sideOf(p0)).toBe(Side.Re)
    })
})
