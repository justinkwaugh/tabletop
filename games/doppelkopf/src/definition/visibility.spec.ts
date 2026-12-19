import { assert, type GameAction, type Visibility } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isPassArmut, isReturnArmut, isTakeArmut } from '../actions/armut.js'
import { isDealHand } from '../actions/dealHand.js'
import { isForceAnnouncement } from '../actions/forceAnnouncement.js'
import { isResolveReservations } from '../actions/resolveReservations.js'
import { GameKind, type Reservation } from '../components/gameKinds.js'
import { Call, Side } from '../model/announcements.js'
import { DoppelkopfGameStateValidator } from '../model/gameState.js'
import {
    playOutHand,
    sayGesund,
    setHands,
    startReserving,
    startTestGame,
    type TestSession
} from '../util/testHelper.js'
import { DoppelkopfRuntime } from './runtime.js'

function perspectives(session: TestSession): Visibility.Perspective[] {
    return [
        { kind: 'spectator' },
        ...session.state.turnManager.turnOrder.map(
            (playerId) => ({ kind: 'player', playerId }) as const
        )
    ]
}

function project(session: TestSession, perspective: Visibility.Perspective) {
    const state = session.state
    assert(DoppelkopfGameStateValidator.Check(state), 'The test game is canonical')
    return DoppelkopfRuntime.visibility.state.project(state, perspective, {
        config: session.game.config
    })
}

function viewerOf(perspective: Visibility.Perspective): string | undefined {
    return perspective.kind === 'player' ? perspective.playerId : undefined
}

// An Action without its undo patch, which no Perspective is sent.
function shownPart(action: GameAction): GameAction {
    const copy = structuredClone(action)
    delete copy.undoPatch
    return copy
}

// The last Action the test found, as every Perspective sees it, with the state it left, which must
// hydrate.
function everyView<Taken extends GameAction>(
    session: TestSession,
    find: (action: GameAction) => action is Taken
) {
    const action = session.actions.findLast(find)
    assert(action !== undefined, 'The Action was taken')
    return perspectives(session).map((perspective) => {
        const state = project(session, perspective)
        const seen = DoppelkopfRuntime.visibility.actions.project(action, perspective, {
            config: session.game.config
        })
        return {
            viewerId: viewerOf(perspective),
            action,
            seen,
            state,
            hydrated: DoppelkopfRuntime.hydrator.hydrateState(state)
        }
    })
}

function playerIn<Player extends { playerId: string }>(
    state: { players: readonly Player[] },
    playerId: string
): Player {
    const player = state.players.find((candidate) => candidate.playerId === playerId)
    assert(player !== undefined, `No player ${playerId}`)
    return player
}

// Each player sees their own hand, and nobody another's.
function expectOnlyOwnHands(views: ReturnType<typeof everyView>) {
    for (const { viewerId, state } of views) {
        for (const player of state.players) {
            expect(player.hand !== undefined).toBe(player.playerId === viewerId)
        }
    }
}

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

describe('what each Perspective sees', () => {
    it('shows each player only their own hand', () => {
        const session = startTestGame()
        for (const perspective of perspectives(session)) {
            const view = project(session, perspective)
            for (const player of view.players) {
                const own =
                    perspective.kind === 'player' && perspective.playerId === player.playerId
                expect(player.hand !== undefined).toBe(own)
                expect(player.handCount).toBe(12)
            }
            expect(() => DoppelkopfRuntime.hydrator.hydrateState(view)).not.toThrow()
        }
    })

    it('tells nobody a side that has not been shown', () => {
        const session = startTestGame()
        for (const perspective of perspectives(session)) {
            const state = DoppelkopfRuntime.hydrator.hydrateState(project(session, perspective))
            for (const playerId of session.state.turnManager.turnOrder) {
                expect(state.publicSideOf(playerId)).toBeUndefined()
            }
        }
    })

    it('shows an announcement, and the side it names, to everyone', () => {
        const session = startTestGame()
        const [playerId] = session.hydrated().seats()
        const [action] = session.announce(playerId, Call.Side)
        for (const perspective of perspectives(session)) {
            const seen = DoppelkopfRuntime.visibility.actions.project(action, perspective, {
                config: session.game.config
            })
            expect(seen).toMatchObject({
                call: Call.Side,
                metadata: { side: session.hydrated().sideOf(playerId) }
            })
            expect(project(session, perspective).announcements).toEqual(session.state.announcements)
        }
    })

    it('shows a deal to everyone, and each hand only to its holder', () => {
        const session = startTestGame()
        playOutHand(session)
        const views = everyView(session, isDealHand)
        for (const { action, seen } of views) {
            expect(action.metadata).toMatchObject({ deal: 2 })
            expect(shownPart(seen)).toEqual(shownPart(action))
        }
        expectOnlyOwnHands(views)
    })

    it('shows the reservations named to everyone, and the rest of each answer to nobody', () => {
        const session = startReserving({ compulsorySolo: false })
        const hochzeit = [...PoorHand.slice(3), 'clubs-Q-1', 'clubs-Q-2', 'spades-K-1']
        setHands(session, [hochzeit, PoorHand])
        const answers: (Reservation | undefined)[] = [
            GameKind.Hochzeit,
            GameKind.Armut,
            GameKind.Queens,
            undefined
        ]
        for (const reservation of answers) {
            session.reserve(reservation)
        }
        const views = everyView(session, isResolveReservations)
        for (const { action, seen, state, viewerId } of views) {
            expect(action.metadata?.named).toHaveLength(3)
            expect(shownPart(seen)).toEqual(shownPart(action))
            for (const player of session.state.players) {
                const shown = playerIn(state, player.playerId)
                const own = player.playerId === viewerId
                expect(shown).toMatchObject({ spoken: true })
                expect('said' in shown).toBe(own)
                expect('reservation' in shown).toBe(own && player.reservation !== undefined)
            }
        }
        expectOnlyOwnHands(views)
    })

    it('shows the Armut cards only to the player who passed them, then to the one who took them', () => {
        const session = startReserving({ compulsorySolo: false })
        setHands(session, [PoorHand])
        const [giver, , taker] = session.hydrated().seats()
        session.reserve(GameKind.Armut)
        sayGesund(session)
        const passed = PoorHand.slice(0, 3)
        session.passArmut(passed)
        const afterPass = everyView(session, isPassArmut)
        for (const { seen, state, viewerId } of afterPass) {
            const own = viewerId === giver
            expect('cardIds' in seen).toBe(own)
            if (own) {
                expect(seen).toMatchObject({ cardIds: passed })
            }
            for (const player of state.players) {
                const cards = player.playerId === giver && own ? passed : undefined
                expect(player.armutCards).toEqual(cards)
            }
        }
        expectOnlyOwnHands(afterPass)

        session.declineArmut()
        session.takeArmut()
        const afterTake = everyView(session, isTakeArmut)
        for (const { state, viewerId } of afterTake) {
            const taking = playerIn(state, taker)
            expect(taking.handCount).toBe(15)
            if (viewerId === taker) {
                expect(taking.hand).toEqual(expect.arrayContaining(passed))
            }
            expect(state.players.every((player) => player.armutCards === undefined)).toBe(true)
        }
        expectOnlyOwnHands(afterTake)

        const returned = session.hand(taker).slice(0, 3)
        session.returnArmut(returned)
        const afterReturn = everyView(session, isReturnArmut)
        for (const { seen, state, viewerId } of afterReturn) {
            const own = viewerId === taker
            expect('cardIds' in seen).toBe(own)
            if (own) {
                expect(seen).toMatchObject({ cardIds: returned })
            }
            expect(playerIn(state, giver).handCount).toBe(12)
            if (viewerId === giver) {
                expect(playerIn(state, giver).hand).toEqual(expect.arrayContaining(returned))
            }
        }
        expectOnlyOwnHands(afterReturn)
    })

    describe('a forced announcement', () => {
        // Forehand and the next seat hold the Queens of Clubs, so they are Re. The next seat wins a
        // first trick of 35 with the Ace of Clubs.
        const hands = [
            ['clubs-K-1', 'clubs-Q-1'],
            ['clubs-A-1', 'clubs-Q-2'],
            ['clubs-10-1'],
            ['clubs-10-2']
        ]

        function playTrick(session: TestSession) {
            for (const cardId of ['clubs-K-1', 'clubs-A-1', 'clubs-10-1', 'clubs-10-2']) {
                session.play(cardId)
            }
        }

        it('withholds the side of a winner who has shown nothing, when it had already announced', () => {
            const session = startReserving({ compulsorySolo: false, forcedAnnouncement: true })
            setHands(session, hands)
            const [p0, p1, , p3] = session.hydrated().seats()
            sayGesund(session)
            session.announce(p0, Call.Side)
            session.announce(p3, Call.Side)
            playTrick(session)
            const views = everyView(session, isForceAnnouncement)
            for (const { seen, hydrated } of views) {
                assert(isForceAnnouncement(seen), 'It is still a ForceAnnouncement')
                expect(seen.metadata).toEqual({ playerId: p1, announced: false })
                expect(hydrated.publicSideOf(p1)).toBeUndefined()
            }
            expectOnlyOwnHands(views)
        })

        it('shows everyone the side it announces', () => {
            const session = startReserving({ compulsorySolo: false, forcedAnnouncement: true })
            setHands(session, hands)
            const [, p1] = session.hydrated().seats()
            sayGesund(session)
            playTrick(session)
            const views = everyView(session, isForceAnnouncement)
            for (const { action, seen, hydrated } of views) {
                expect(shownPart(seen)).toEqual(shownPart(action))
                assert(isForceAnnouncement(seen), 'It is still a ForceAnnouncement')
                expect(seen.metadata).toEqual({ playerId: p1, announced: true, side: Side.Re })
                expect(hydrated.publicSideOf(p1)).toBe(Side.Re)
            }
        })
    })
})
