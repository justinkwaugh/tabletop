import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, MachineState, type HydratedFeudumGameState } from '@tabletop/feudum'
import { addPawn, holdWrit } from '@tabletop/feudum/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planFlights } from '$lib/animators/flightPlan.js'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import { fillBarrel, holdFood, threePawns } from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { pickCard, pressTarget, repeatTheMove } from '$lib/testing/sessionSteps.js'
import { slotsAsPlayed } from '$lib/testing/slotsAsPlayed.js'
import { voyageTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function watched(
    name: FixtureName,
    arrange: (state: HydratedFeudumGameState, seat: string) => void = () => undefined
) {
    const table = await fixtureNamed(name).build()
    host = table.host
    const actor = table.host.state.activePlayerIds[0]
    assertExists(actor, 'A seat is on turn')
    table.host.edit((state) => arrange(state, actor))
    const watcher = table.host.order.findLast((playerId) => playerId !== actor)
    assertExists(watcher, 'Another seat watches')
    const own = await table.host.openSeat(actor)
    const other = await table.host.openSeat(watcher)
    flushSync()
    return { host: table.host, actor, watcher, own, other }
}

/** In the fights' fixtures Bram (p2) attacks Ana's (p1's) knight, and Cleo (p3) watches. */
const Attack = {
    type: ActionType.Conquer,
    spaceId: 'space.forest.2',
    target: { kind: 'pawn', n: 1, playerId: 'p1' },
    revealsInfo: true
} as const

const sulfurIn = (state: HydratedFeudumGameState, seat: string) => {
    state.getPlayerState(seat).pouch = 'sulfur'
}

const slotOf = ({ tableSlot }: FeudumGameSession) =>
    tableSlot
        ? `${tableSlot.playerId}: ${tableSlot.cards
              .map(({ key, done }) => (done ? `${key} dark` : key))
              .join(', ')}`
        : 'empty'

const drawnBy = (session: FeudumGameSession) =>
    JSON.stringify({
        slot: session.tableSlot,
        offer: [...session.boardOffer.targets],
        dims: session.boardOffer.dimsRest,
        hand: session.bottomHand,
        controls: session.playedControls,
        fight: session.boardFight,
        panels: session.gameState.players.map(({ playerId }) => session.seatPanel(playerId))
    })

describe('R-X.1 Contract, Watching; Hidden information: only what is sent is seen', () => {
    it('a card picked, two declared and a pick taken back change nothing on a watching screen', async () => {
        const { own, other } = await watched('undo-two-cards', sulfurIn)
        const before = drawnBy(other)
        pickCard(own, 'move')
        expect(drawnBy(other)).toBe(before)
        await own.undo()
        own.pressTwoCards()
        await own.playFromHand('tax')
        await own.playFromHand('move')
        flushSync()
        expect(own.playedSlot.map(({ kind }) => kind)).toEqual(['tax', 'move'])
        expect(drawnBy(other)).toBe(before)
        await own.undo()
        flushSync()
        expect(drawnBy(other)).toBe(before)
    })

    it('R-3.3 a watching screen is the same whichever second card waits, and shows none', async () => {
        const seen: string[] = []
        const { host: first, actor } = await watched('cards-explore-no-iron', sulfurIn)
        const held = first.state.players.find(({ playerId }) => playerId === actor)?.hand ?? []
        const seconds = held.filter((kind) => kind !== 'explore')
        expect(seconds.length).toBeGreaterThan(1)
        first.close()
        for (const second of seconds) {
            const { host: table, own, other } = await watched('cards-explore-no-iron', sulfurIn)
            own.pressTwoCards()
            await own.playFromHand('explore')
            await own.playFromHand(second)
            await settled(own)
            await settled(other)
            flushSync()
            expect(own.gameState.machineState).toBe(MachineState.KeepingWrits)
            expect(own.playedSlot.map(({ kind }) => kind)).toEqual(['explore', second])
            expect(slotOf(other)).toBe(`${actor}: explore`)
            seen.push(drawnBy(other))
            table.close()
        }
        expect(new Set(seen).size).toBe(1)
    })

    it('R-3.14-H1 a watcher sees the same whether the asked seat holds Defend or not', async () => {
        const seen: string[] = []
        for (const name of ['conquer-asked-defend', 'conquer-asked-no-defend'] as const) {
            const table = await fixtureNamed(name).build()
            const watcher = await table.host.openSeat('p3')
            flushSync()
            expect(watcher.gameState.machineState).toBe(MachineState.AwaitingDefence)
            seen.push(drawnBy(watcher))
            table.host.close()
        }
        expect(seen[0]).toBe(seen[1])
    })

    it('one screen for all seats never shows a watching seat what the last seat had picked', async () => {
        const table = await fixtureNamed('undo-two-cards').build()
        host = table.host
        const screen = await table.host.openHotseat()
        flushSync()
        pickCard(screen, 'move')
        expect(slotOf(screen)).toBe(`${table.seat}: move`)
        const [other] = table.host.order.filter((playerId) => playerId !== table.seat)
        assertExists(other, 'Another seat plays')
        const watcher = await table.host.openSeat(other)
        flushSync()
        expect(slotOf(watcher)).toBe('empty')
        await screen.forfeitTurnCard()
        await settled(screen)
        flushSync()
        expect(slotOf(screen)).toBe('empty')
    })
})

describe('Contract, Watching: the played card stands for everyone', () => {
    it('R-3.12 a card done at once stands from its own Action, dark as the turn passes, and is gone with it', async () => {
        const { host: table, other, actor } = await watched('undo-two-cards')
        const seen = slotsAsPlayed(other, slotOf)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'tax' })
        flushSync()
        expect(seen[0]).toBe(`${actor}: tax`)
        expect(seen[1]).toBe(`${actor}: tax dark`)
        expect(slotOf(other)).toBe('empty')
    })

    it("R-3.2, R-4.12 the round's last card goes as its turn passes, before the roll and the dawn play", async () => {
        const { host: table, other, actor } = await watched('conquer-then-dawn')
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'conquer' })
        const seen = slotsAsPlayed(other, slotOf)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'tax' })
        flushSync()
        expect(seen[0]).toBe(`${actor}: tax`)
        expect(seen.length).toBeGreaterThan(3)
        expect(new Set(seen.slice(1))).toEqual(new Set(['empty']))
    })

    it('R-4.10-H4 the round’s last card is gone while the seats feed, and no empty place is kept for one', async () => {
        const {
            host: table,
            own,
            other,
            actor,
            watcher
        } = await watched('conquer-then-dawn', (state) => {
            for (const { playerId } of state.players) {
                threePawns(state, playerId)
                holdFood(state, playerId, 1)
                fillBarrel(state, playerId, 1)
            }
        })
        const spectator = await table.openSpectator()
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'conquer' })
        const seen = slotsAsPlayed(other, slotOf)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'tax' })
        await Promise.all([own, other, spectator].map(settled))
        flushSync()
        expect(seen[0]).toBe(`${actor}: tax`)
        expect(table.state.machineState).toBe(MachineState.Nourishing)
        expect(table.state.activePlayerIds).toEqual(expect.arrayContaining([actor, watcher]))
        for (const screen of [own, other, spectator]) {
            expect(slotOf(screen)).toBe('empty')
            expect(screen.watchesATurn).toBe(false)
        }
    })

    it('R-4.4.1 an Explore stands while its writs are kept', async () => {
        const { own, other, actor } = await watched('cards-explore-no-iron')
        await own.playTurnCard('explore')
        await settled(own)
        await settled(other)
        flushSync()
        expect(slotOf(other)).toBe(`${actor}: explore`)
        const [writ] = own.writFan?.writs ?? []
        assertExists(writ, 'R-4.4.1 A writ is dealt')
        const seen = slotsAsPlayed(other, slotOf)
        await own.pressWrit(writ.writId)
        await settled(own)
        await settled(other)
        flushSync()
        expect(seen[0]).toBe(`${actor}: explore`)
        expect(seen.at(-1)).toBe(`${actor}: explore dark`)
        expect(slotOf(other)).toBe('empty')
    })

    it('R-3.3 of two cards the first lies dark, and the second comes beside it', async () => {
        const { host: table, other, actor } = await watched('undo-two-cards', sulfurIn)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true })
        flushSync()
        expect(slotOf(other)).toBe(`${actor}: tax dark`)
        const seen = slotsAsPlayed(other, slotOf)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'move' })
        flushSync()
        expect(seen[0]).toBe(`${actor}: tax dark, move`)
        expect(slotOf(other)).toBe('empty')
    })

    it('R-3.15 a Repeat stands with the card it replays', async () => {
        const { other, actor } = await watched('repeat-deja-vu-dealt')
        expect(slotOf(other)).toBe(`${actor}: repeat, replay:explore`)
    })

    it('R-3.15 a Repeat played live brings the card it replays with it, and both go dark and leave together', async () => {
        const {
            own,
            other,
            actor,
            host: table
        } = await watched('cards-repeat', (state, seat) => {
            // Another seat still has a card, so the round goes on.
            const next = state.players.find(({ playerId }) => playerId !== seat)
            assertExists(next, 'Another seat plays on')
            next.hand = ['tax']
            next.handCount = 1
        })
        const seen = slotsAsPlayed(other, slotOf)
        await table.send(actor, {
            type: ActionType.Explore,
            asRepeat: 'deja-vu',
            revealsInfo: true
        })
        await settled(other)
        flushSync()
        expect(seen[0]).toBe(`${actor}: repeat, replay:explore`)
        expect(slotOf(other)).toBe(`${actor}: repeat, replay:explore`)
        await settled(own)
        flushSync()
        expect(own.gameState.machineState).toBe(MachineState.KeepingWrits)
        for (const { writId } of own.writFan?.writs ?? []) {
            await own.pressWrit(writId)
        }
        await own.declineShovels()
        await settled(own)
        await settled(other)
        flushSync()
        expect(seen.at(-1)).toBe(`${actor}: repeat dark, replay:explore dark`)
        expect(slotOf(other)).toBe('empty')
    })

    it('R-3.14.1 a seat attacked again by the next seat is asked again, with its own hand while it answers', async () => {
        const table = await fixtureNamed('conquer-asks').build()
        host = table.host
        table.host.edit((state) => {
            const next = state.getPlayerState('p3')
            next.hand = ['conquer', 'tax']
            next.handCount = 2
            addPawn(state, 'p1', 'knight', 'space.forest.2')
            addPawn(state, 'p3', 'knight', 'space.forest.2')
            state.recomputeRanks()
        })
        const asked = await table.host.openSeat('p1')
        const watcher = await table.host.openSeat('p3')
        const shown = async () => {
            for (const session of [asked, watcher]) {
                await settled(session)
            }
            flushSync()
            return [slotOf(asked), slotOf(watcher)]
        }
        const refuse = () =>
            table.host.send('p1', {
                type: ActionType.AnswerAttack,
                flipDefend: false,
                revealsInfo: true
            })
        await table.host.send('p2', Attack)
        expect(await shown()).toEqual(['p2: conquer', 'p2: conquer'])
        expect(asked.bottomHand?.answering).toBeTruthy()
        await refuse()
        expect(await shown()).toEqual(['p2: conquer', 'p2: conquer'])
        expect(asked.bottomHand?.answering).toBeFalsy()
        await table.host.send('p2', {
            type: ActionType.CommitAttack,
            saltpeter: 0,
            weapons: [],
            revealsInfo: true
        })
        expect(await shown()).toEqual(['empty', 'empty'])
        await table.host.send('p3', { ...Attack, target: { ...Attack.target, n: 2 } })
        expect(await shown()).toEqual(['p3: conquer', 'p3: conquer'])
        expect(asked.bottomHand?.answering).toBeTruthy()
        await refuse()
        // R-4.8-H5 The second attacker has nothing to add, so the answer ends the attack.
        expect(await shown()).toEqual(['empty', 'empty'])
        expect(asked.bottomHand?.answering).toBeFalsy()
    })

    it('R-4.4.4 two seats asked in one turn, one after the other, both keep the card that stands', async () => {
        const table = await fixtureNamed('conquer-asks').build()
        host = table.host
        table.host.edit((state) => {
            for (const n of [2, 4, 5, 7] as const) {
                holdWrit(state, 'p1', `writ.mandate.${n}`)
            }
            for (const n of [1, 3, 6, 8] as const) {
                holdWrit(state, 'p3', `writ.mandate.${n}`)
            }
        })
        const screens = [await table.host.openSeat('p1'), await table.host.openSeat('p3')]
        const shown = async () => {
            for (const session of screens) {
                await settled(session)
            }
            flushSync()
            return screens.map((session) => slotOf(session))
        }
        await table.host.send('p2', { type: ActionType.ForfeitCard, kind: 'tax' })
        for (const playerId of ['p3', 'p1']) {
            expect(table.host.state.activePlayerIds).toEqual([playerId])
            expect(await shown()).toEqual(['p2: tax', 'p2: tax'])
            const [writId] =
                table.host.state.players.find((player) => player.playerId === playerId)?.writs ?? []
            await table.host.send(playerId, {
                type: ActionType.DiscardWrit,
                writId,
                revealsInfo: true,
                outOfTurn: true,
                sequenced: true
            })
        }
        expect(await shown()).toEqual(['empty', 'empty'])
    })

    it('R-3.14.1 the attacker’s card stands for a watcher, for the asked seat and on a reload', async () => {
        const table = await fixtureNamed('conquer-asked-defend').build()
        host = table.host
        // Bram (p2) attacks Ana's (p1's) knight.
        for (const seat of ['p1', 'p3', 'p3']) {
            const session = await table.host.openSeat(seat)
            flushSync()
            expect(slotOf(session)).toBe('p2: conquer')
            expect(session.tableSlot?.own).toBe(false)
            expect(session.playedControls).toBeUndefined()
        }
        const spectator = await table.host.openSpectator()
        flushSync()
        expect(slotOf(spectator)).toBe('p2: conquer')
        const attacker = await table.host.openSeat('p2')
        flushSync()
        expect(slotOf(attacker)).toBe('p2: conquer')
        expect(attacker.tableSlot?.own).toBe(true)
        expect(attacker.playedControls).toBeUndefined()
    })

    it('R-3.7.5 a Move that a voyage follows goes dark once its pawn stands, until the turn passes', async () => {
        const { own, other, actor } = await watched('voyage-repeat')
        const [lit, dark] = [
            `${actor}: repeat, replay:move`,
            `${actor}: repeat dark, replay:move dark`
        ]
        const moving = slotsAsPlayed(other, slotOf)
        await repeatTheMove(own)
        await settled(other)
        flushSync()
        expect(moving).toEqual([lit])
        expect(slotOf(other)).toBe(dark)
        const placing = slotsAsPlayed(other, slotOf)
        await own.pressTurnTarget(voyageTarget(1))
        await settled(own)
        await settled(other)
        flushSync()
        expect(placing.length).toBeGreaterThan(0)
        expect(new Set(placing)).toEqual(new Set([dark]))
        expect(slotOf(other)).toBe('empty')
    })

    it('R-3.7-H1, R-5.3 a step that deals writs: dark from the step, two backs, and no writ named', async () => {
        const { own, other, actor } = await watched('voyage-advance')
        const seen = slotsAsPlayed(other, slotOf)
        await repeatTheMove(own)
        await settled(other)
        flushSync()
        expect(seen).toEqual([
            `${actor}: repeat, replay:move`,
            `${actor}: repeat dark, replay:move dark`
        ])
        expect(slotOf(other)).toBe(`${actor}: repeat dark, replay:move dark`)
        const dealt = own.writFan?.writs ?? []
        expect(dealt).toHaveLength(2)
        const flown = vi
            .mocked(other.flightAnimator.plan)
            .mock.calls.flatMap(([change]) => planFlights(change).flights)
            .flatMap(({ face }) => (face.kind === 'writ' ? [face] : []))
        expect(flown).toEqual([
            { kind: 'writ', faceShown: false },
            { kind: 'writ', faceShown: false }
        ])
        expect(other.watchingPanel?.backs).toBe(2)
        expect(other.writFan).toBeUndefined()
        for (const { writId } of dealt) {
            expect(drawnBy(other)).not.toContain(writId)
        }
    })

    it('History View tells it as play does', async () => {
        const { host: table, other, actor } = await watched('undo-two-cards', sulfurIn)
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'tax', secondCard: true })
        await table.send(actor, { type: ActionType.ForfeitCard, kind: 'move' })
        flushSync()
        expect(slotOf(other)).toBe('empty')
        while (other.gameState.flow.turn?.secondCard !== true) {
            await other.history.goToPreviousAction()
            await settled(other)
            flushSync()
        }
        expect(other.isViewingHistory).toBe(true)
        expect(slotOf(other)).toBe(`${actor}: tax dark`)
    })
})

describe('R-4.8 Contract, Watching: the fight ringed in its two seats’ colours', () => {
    const ringsOf = (session: FeudumGameSession) =>
        [...session.boardOffer.targets].map(
            ([target, { role, seatId }]) => `${target} ${role} ${seatId ?? 'none'}`
        )

    it.each(['conquer-asked-defend', 'conquer-commit'] as const)(
        '%s: the attacking pieces in the attacker’s, the asked one in its own, and nothing dims',
        async (name) => {
            const table = await fixtureNamed(name).build()
            host = table.host
            const { combat } = table.host.state.flow
            assertExists(combat, 'R-4.8 A fight is on')
            const attackers = table.host.state.players
                .find(({ playerId }) => playerId === 'p2')
                ?.pawns.filter(({ spaceId }) => spaceId === combat.spaceId)
            assertExists(attackers, 'The attacker stands in the space')
            expect(attackers.length).toBeGreaterThan(1)
            const session = await table.host.openSeat('p3')
            flushSync()
            const rings = ringsOf(session)
            expect(rings).toHaveLength(attackers.length + 1)
            for (const { n } of attackers) {
                expect(rings).toContain(`pawn:p2:${n} being-decided p2`)
            }
            expect(rings.filter((ring) => ring.endsWith('being-decided p1'))).toHaveLength(1)
            expect(session.boardOffer.dimsRest).toBe(false)
        }
    )

    it('stand from the send’s state through the answer and the commit, and go with the result', async () => {
        const table = await fixtureNamed('conquer-asks').build()
        host = table.host
        const session = await table.host.openSeat('p3')
        flushSync()
        const count = (shown: FeudumGameSession) => `${ringsOf(shown).length}`
        const seen = slotsAsPlayed(session, count)
        await table.host.send('p2', Attack)
        await settled(session)
        flushSync()
        expect(seen).toEqual(['0'])
        expect(count(session)).toBe('4')
        await table.host.send('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: true,
            revealsInfo: true
        })
        await settled(session)
        flushSync()
        expect(seen.slice(1)).toEqual(['4'])
        expect(count(session)).toBe('4')
        await table.host.send('p2', {
            type: ActionType.CommitAttack,
            saltpeter: 0,
            weapons: [],
            revealsInfo: true
        })
        await settled(session)
        flushSync()
        expect(new Set(seen.slice(2))).toEqual(new Set(['0']))
        expect(count(session)).toBe('0')
    })

    it('R-3.13.2 a starved marker is ringed in the starver’s, for the starver too', async () => {
        const table = await fixtureNamed('starve-asked-defend').build()
        host = table.host
        for (const seat of ['p1', 'p3']) {
            const session = await table.host.openSeat(seat)
            flushSync()
            expect(ringsOf(session)).toEqual(['marker:space.forest.2:p2:serf being-decided p1'])
        }
    })

    it('go as an Undo takes the Conquer back', async () => {
        const table = await fixtureNamed('conquer-asks').build()
        host = table.host
        const attacker = await table.host.openSeat('p2')
        const session = await table.host.openSeat('p3')
        pickCard(attacker, 'conquer')
        await pressTarget(attacker, 'pawn:p1:1')
        await attacker.sendFight()
        await settled(attacker)
        await settled(session)
        flushSync()
        expect(ringsOf(session)).toHaveLength(4)
        const seen = slotsAsPlayed(session, (shown) => `${ringsOf(shown).length}`)
        await attacker.undo()
        await settled(attacker)
        await settled(session)
        flushSync()
        expect(table.host.state.flow.combat).toBeUndefined()
        expect(new Set(seen)).toEqual(new Set(['0']))
        expect(ringsOf(session)).toEqual([])
    })

    it('R-3.14.1 the asked seat, answering, has none of the attacker’s', async () => {
        const table = await fixtureNamed('conquer-asked-defend').build()
        host = table.host
        const session = await table.host.openSeat('p1')
        flushSync()
        expect(ringsOf(session).filter((ring) => ring.includes(':p2:'))).toEqual([])
    })
})

describe('Contract, Watching: the map goes where another seat acts', () => {
    it('asks for the place of an Action as it plays, and for none while History View is open', async () => {
        const { host: game, actor, other } = await watched('conquer-asks')
        const slides = vi.fn(() => false)
        other.watchActs(slides)
        await other.history.goToPreviousAction()
        await settled(other)
        await game.send(actor, Attack)
        await settled(other)
        expect(slides).not.toHaveBeenCalled()

        host?.close()
        const live = await watched('conquer-asks')
        live.other.watchActs(slides)
        await live.host.send(live.actor, Attack)
        await settled(live.other)
        expect(slides).toHaveBeenCalled()
    })
})
