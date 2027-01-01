import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    chooseFavoursOffer,
    goodCountsOf,
    goodsTotal,
    isHarvest,
    type ActionCardKind,
    type Good
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { primaryLabels } from '$lib/testing/actionPanelView.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { lastByUser, pressTarget } from '$lib/testing/sessionSteps.js'
import { chipOf, pawnTarget, roleOf, type BoardTarget } from './boardOffer.js'
import type { FlowPopup } from './cardFlows.js'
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

async function harvesting(name: string) {
    const table = await fixtureNamed(name).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    await play(session, 'harvest')
    return { ...table, session }
}

async function play(session: FeudumGameSession, kind: ActionCardKind) {
    await session.playFromHand(kind)
    flushSync()
    await settled(session)
}

const litOf = (session: FeudumGameSession): BoardTarget[] =>
    [...session.boardOffer.targets].filter(([, { role }]) => role === 'lit').map(([one]) => one)

function farmsLit(session: FeudumGameSession): BoardTarget[] {
    return [...session.boardOffer.targets]
        .filter(([target, { role }]) => role === 'lit' && target.startsWith('space:'))
        .map(([target]) => target)
}

function farmOf(session: FeudumGameSession): BoardTarget {
    const [farm] = farmsLit(session)
    assertExists(farm, 'A farm lights')
    return farm
}

async function pressChoice(session: FeudumGameSession, label: string) {
    const choice = session.boardPopup?.choices.find((each) => each.label === label)
    assertExists(choice, `The popup offers ${label}`)
    await session.pressPopupChoice(choice)
    flushSync()
    await settled(session)
}

function farmerOf(session: FeudumGameSession, seat: string): BoardTarget {
    const pawn = session.gameState
        .getPlayerState(seat)
        .pawns.find(({ character, spaceId }) => character === 'farmer' && spaceId !== undefined)
    assertExists(pawn, 'The seat has a Farmer on the board')
    return pawnTarget(seat, pawn.n)
}

function popupsDuring(session: FeudumGameSession): readonly (FlowPopup | undefined)[] {
    const during: (FlowPopup | undefined)[] = []
    const fly = session.flightAnimator.play.bind(session.flightAnimator)
    vi.spyOn(session.flightAnimator, 'play').mockImplementation(async (...args) => {
        during.push(session.boardPopup)
        await fly(...args)
    })
    return during
}

const goodsOf = (popup: FlowPopup | undefined): readonly Good[] =>
    (popup?.choices ?? []).flatMap(({ art }) => (art?.kind === 'good' ? [art.good] : []))

function othersOf(table: FeudumHost, seat: string): string {
    const other = table.state.players.find(({ playerId }) => playerId !== seat)
    assertExists(other, 'The table has another seat')
    return other.playerId
}

describe('docs/hidden-information.md: who sees the goods a Harvest draws, and when', () => {
    it('R-3.11.3 an inspected Harvest’s goods stand in a popup for the seat choosing alone, dealt and shown; another seat and a spectator have none', async () => {
        const { host: table, seat } = await fixtureNamed('cards-harvest-farmer').build()
        host = table
        const session = await table.openSeat(seat)
        const watcher = await table.openSeat(othersOf(table, seat))
        const spectator = await table.openSpectator()
        const mine = popupsDuring(session)
        const theirs = [popupsDuring(watcher), popupsDuring(spectator)]
        await play(session, 'harvest')
        await pressTarget(session, farmOf(session))
        await settled(session)
        const offer = chooseFavoursOffer(session.gameState, seat)
        assertExists(offer, 'The seat chooses its favours')
        expect(goodCountsOf(goodsOf(mine.at(-1)))).toEqual(offer.drawn)
        expect(mine.at(-1)?.unseen).toBe(true)
        expect(mine.at(-1)?.decline).toBeUndefined()
        expect(session.boardPopup?.unseen).toBeUndefined()
        expect(watcher.boardPopup).toBeUndefined()
        expect(spectator.boardPopup).toBeUndefined()
        await session.boardPopup?.decline?.press()
        await settled(session)
        for (const seen of theirs) {
            expect(seen.length).toBeGreaterThan(0)
            expect(seen.every((popup) => popup === undefined)).toBe(true)
        }
    })

    it('R-3.11.2 no good of a draw shows before its result: not at the farm’s press, not at the row’s, not when the send is refused', async () => {
        const { session, host: table } = await harvesting('cards-harvest-beads')
        await pressTarget(session, farmOf(session))
        const ways = session.boardPopup
        const favours = ways?.choices.at(1)
        assertExists(favours, 'The favours are offered')
        expect(goodsOf(ways)).toEqual([])
        table.refuseNext()
        const sent = session.pressPopupChoice(favours)
        flushSync()
        expect(session.boardPopup?.choices).toEqual(ways?.choices)
        expect(session.boardPopup?.split).toBeUndefined()
        await sent
        await settled(session)
        expect(session.boardPopup?.split).toBeUndefined()
        expect(goodsOf(session.boardPopup)).toEqual([])
    })

    it.each([
        ['favours', 1],
        ['plain', 0]
    ] as const)(
        'R-3.11.1, R-3.11.2 the %s split shows every seat the same goods, those of the Action’s result, and goes with the next state',
        async (mode, row) => {
            const { host: table, seat } = await fixtureNamed('cards-harvest-beads').build()
            host = table
            const session = await table.openSeat(seat)
            const watcher = await table.openSeat(othersOf(table, seat))
            await play(session, 'harvest')
            await pressTarget(session, farmOf(session))
            const [mine, theirs] = [popupsDuring(session), popupsDuring(watcher)]
            const choice = session.boardPopup?.choices.at(row)
            assertExists(choice, 'The way is offered')
            await pressChoice(session, choice.label)
            await settled(watcher)
            const action = table.actions.findLast(isHarvest)
            assertExists(action?.metadata, 'The Harvest has its result')
            const { drawn, favours } = action.metadata
            const split = mine.at(-1)?.split
            assertExists(split, 'What was drawn shows')
            expect(theirs.at(-1)?.split).toEqual(split)
            expect(split.playerId).toBe(seat)
            const goods = (among: typeof split.farm) => goodCountsOf(among.map(({ good }) => good))
            expect(goods([...split.farm, ...split.seat])).toEqual(drawn)
            expect(split.seat).toHaveLength(mode === 'favours' ? 3 : 0)
            if (favours) {
                expect(goods(split.seat)).toEqual(favours)
            }
            expect(session.boardPopup).toBeUndefined()
            expect(watcher.boardPopup).toBeUndefined()
        }
    )
})

describe('R-3.11 Harvest: the tabs name the haul', () => {
    it('each lit farm has a dark tab of the three goods and the total; no tray', async () => {
        const { session } = await harvesting('cards-harvest-beads')
        const farm = farmOf(session)
        const chip = chipOf(session.boardOffer, farm)
        expect(chip?.tone).toBe('haul')
        expect(chip?.art?.slice(0, 3)).toEqual([
            { kind: 'good', good: 'food' },
            { kind: 'good', good: 'wood' },
            { kind: 'good', good: 'iron' }
        ])
        expect(chip?.art?.at(3)).toMatchObject({ kind: 'total' })
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
        expect(session.turnPanel?.onCard).toBe(true)
    })
})

describe('R-3.11.1, R-3.11.2 Harvest without a Farmer: a popup of two rows', () => {
    it('the farm press opens two rows and no tab; a row sends, with no confirm', async () => {
        const { session, host: table } = await harvesting('cards-harvest-beads')
        const farm = farmOf(session)
        await pressTarget(session, farm)
        const popup = session.boardPopup
        expect(popup?.anchor).toBe(farm)
        expect(popup?.rows).toBe(true)
        expect(popup?.cost).toBeUndefined()
        expect(popup?.choices.map(({ art }) => art)).toEqual([
            { kind: 'harvest', farm: 9 },
            { kind: 'harvest', farm: 6, seat: 3, bead: 2 }
        ])
        expect(primaryLabels(session.actionPanel)).toEqual([])
        const [all, split] = popup?.choices ?? []
        assertExists(split, 'The split is offered')
        expect(all.label).toMatch(/^Harvest \d+ onto the farm$/)
        expect(split.label).toMatch(/^Favours: \d+ onto the farm, \d+ to you, beads turn to seals$/)
        await pressChoice(session, split.label)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Harvest,
            mode: 'favours'
        })
    })

    it('the farm pressed again closes the popup', async () => {
        const { session } = await harvesting('cards-harvest-beads')
        const farm = farmOf(session)
        await pressTarget(session, farm)
        await session.pressBoardTarget(farm)
        flushSync()
        expect(session.boardPopup).toBeUndefined()
    })
})

describe('R-3.11.3 Inspect the Harvest, with a Farmer', () => {
    it('the Farmer glows with its chip, no cross; the farm press sends the inspect', async () => {
        const { session, seat, host: table } = await harvesting('cards-harvest-farmer')
        const farmer = farmerOf(session, seat)
        expect(roleOf(session.boardOffer, farmer)).toBe('picked')
        expect(chipOf(session.boardOffer, farmer)).toMatchObject({
            label: 'Inspect the Harvest',
            art: [
                { kind: 'good', good: 'food' },
                { kind: 'good', good: 'wood' },
                { kind: 'good', good: 'iron' }
            ]
        })
        expect(session.boardOffer.targets.get(farmer)?.declines ?? []).toEqual([])
        await pressTarget(session, farmOf(session))
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Harvest,
            mode: 'inspect'
        })
    })

    async function inspecting(name: string) {
        const table = await harvesting(name)
        const farm = farmOf(table.session)
        await pressTarget(table.session, farm)
        await settled(table.session)
        flushSync()
        return { ...table, farm }
    }

    it('the drawn goods deal face up into a popup beside the farm, bead to seal and empty pips on its tab', async () => {
        const { session, seat, farm } = await inspecting('cards-harvest-farmer')
        const offer = chooseFavoursOffer(session.gameState, seat)
        assertExists(offer, 'The seat chooses its favours')
        const popup = session.boardPopup
        expect(popup?.anchor).toBe(farm)
        expect(popup?.goods).toBe(true)
        expect(roleOf(session.boardOffer, farm)).toBe('picked')
        expect(session.boardOffer.dimsRest).toBe(true)
        expect(litOf(session)).toEqual([])
        expect(popup?.choices).toHaveLength(goodsTotal(offer.drawn))
        expect(popup?.choices.every(({ art }) => art?.kind === 'good')).toBe(true)
        expect(popup?.cost).toContainEqual({ kind: 'pips', filled: 0, of: offer.favours })
        expect(popup?.decline?.label).toBe('No favours')
        expect(popup?.declineOutside).toBe(true)
        expect(primaryLabels(session.actionPanel)).toEqual([])
        expect(session.actionPanel.blocks.some(({ kind }) => kind === 'rows')).toBe(false)
    })

    it('a good press fills a pip and takes the cross away; the last pick sends', async () => {
        const { session, seat, host: table } = await inspecting('cards-harvest-farmer')
        const offer = chooseFavoursOffer(session.gameState, seat)
        assertExists(offer, 'The seat chooses its favours')
        const before = table.actions.length
        for (let pick = 0; pick < offer.favours; pick += 1) {
            // Sulfur taken would ask the barrel first (R-4.10.2).
            const free = session.boardPopup?.choices.find(
                ({ picked, press, art }) =>
                    !picked && press && !(art?.kind === 'good' && art.good === 'sulfur')
            )
            assertExists(free, 'A good is free')
            await session.pressPopupChoice(free)
            flushSync()
            await settled(session)
            if (pick < offer.favours - 1) {
                expect(table.actions.length).toBe(before)
                expect(session.boardPopup?.cost).toContainEqual({
                    kind: 'pips',
                    filled: pick + 1,
                    of: offer.favours
                })
                expect(session.boardPopup?.decline).toBeUndefined()
            }
        }
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.ChooseFavours })
    })

    it('the cross sends no favours', async () => {
        const { session, host: table } = await inspecting('cards-harvest-farmer')
        await session.boardPopup?.decline?.press()
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: null
        })
    })

    it('R-3.11-H2 a short haversack deals only what it holds; the pips match the favours left', async () => {
        const { session, seat } = await inspecting('cards-harvest-short')
        const offer = chooseFavoursOffer(session.gameState, seat)
        assertExists(offer, 'The seat chooses its favours')
        expect(session.boardPopup?.choices).toHaveLength(goodsTotal(offer.drawn))
        expect(session.boardPopup?.cost?.find(({ kind }) => kind === 'pips')).toMatchObject({
            of: offer.favours
        })
    })

    it('R-3.11-H2 one favour left: nothing is picked for the seat; one press takes a good and sends', async () => {
        const { session, host: table } = await inspecting('cards-harvest-short')
        const popup = session.boardPopup
        expect(popup?.cost).toEqual([{ kind: 'pips', filled: 0, of: 1 }])
        expect(popup?.choices.every(({ picked, spent, press }) => !picked && !spent && press)).toBe(
            true
        )
        expect(popup?.send).toBeUndefined()
        expect(popup?.decline?.label).toBe('No favours')
        const free = popup?.choices.find(({ art }) => art?.kind === 'good' && art.good !== 'sulfur')
        assertExists(free, 'A good is free')
        const before = table.actions.length
        await pressChoice(session, free.label)
        expect(table.actions.length).toBeGreaterThan(before)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.ChooseFavours,
            favours: free.art?.kind === 'good' ? { [free.art.good]: 1 } : {}
        })
    })

    it('R-3.11.3 the press that sends holds its popup, as pressed, until the goods are off; it sends nothing more', async () => {
        const { session, host: table } = await inspecting('cards-harvest-farmer')
        const during = popupsDuring(session)
        const dealt = session.boardPopup?.choices.map(({ label }) => label)
        const before = table.actions.length
        const sent = session.boardPopup?.decline?.press()
        flushSync()
        const held = session.boardPopup
        expect(held?.choices.map(({ label }) => label)).toEqual(dealt)
        expect(held?.decline).toBeUndefined()
        const [first] = held?.choices ?? []
        await session.pressPopupChoice(first)
        await sent
        await settled(session)
        expect(during.at(-1)?.choices.map(({ label }) => label)).toEqual(dealt)
        expect(table.actions.slice(before).map(({ type }) => type)).toEqual(
            expect.arrayContaining([ActionType.ChooseFavours])
        )
        expect(
            table.actions.slice(before).filter(({ type }) => type === ActionType.ChooseFavours)
        ).toHaveLength(1)
        expect(session.boardPopup).toBeUndefined()
    })

    it('R-3.11-H2 none left for a favour: nothing is asked', async () => {
        const { session, seat } = await inspecting('cards-harvest-none-left')
        expect(chooseFavoursOffer(session.gameState, seat)).toBeUndefined()
        expect(session.boardPopup).toBeUndefined()
    })
})
