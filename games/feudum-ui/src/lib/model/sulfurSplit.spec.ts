import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType, harvestOffers, MachineState } from '@tabletop/feudum'
import { holdWrit, setMaster } from '@tabletop/feudum/testing'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { aloneLeft } from '$lib/testing/followUpTable.js'
import { halfOf, pressMat, raiseWrit } from '$lib/testing/matSteps.js'
import { hydrated, lastByUser } from '$lib/testing/sessionSteps.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function opened(fixture: string) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    return { ...table, session }
}

const splitsOf = (session: FeudumGameSession) => session.ownPlate?.sulfurSplits

async function press(session: FeudumGameSession, toBarrel: number) {
    const split = splitsOf(session)?.find((one) => one.toBarrel === toBarrel)
    assertExists(split, `The plate offers ${toBarrel} for the barrel`)
    await session.storeSulfur(split)
    flushSync()
    await settled(session)
}

describe('R-4.10.2 Contract, The own plate: sulfur gained is shared out under it', () => {
    it('one press for each way, each saying where all of it goes', async () => {
        const { session } = await opened('store-sulfur')
        expect(session.gameState.machineState).toBe(MachineState.StoringSulfur)
        expect(splitsOf(session)?.map(({ label }) => label)).toEqual([
            '3 sulfur to your supply',
            '2 sulfur to your supply · 1 sulfur into your barrel',
            '1 sulfur to your supply · 2 sulfur into your barrel',
            '3 sulfur into your barrel'
        ])
        expect(session.boardPopup).toBeUndefined()
    })

    for (const toBarrel of [0, 2, 3]) {
        it(`a press sends ${toBarrel} to the barrel at once, and Undo asks again`, async () => {
            const table = await opened('store-sulfur')
            const { session, seat } = table
            await press(session, toBarrel)
            expect(lastByUser(table)).toMatchObject({ type: ActionType.StoreSulfur, toBarrel })
            expect(session.gameState.getPlayerState(seat)).toMatchObject({
                barrel: toBarrel,
                goods: { sulfur: 3 - toBarrel }
            })
            expect(splitsOf(session)).toBeUndefined()
            await session.undo()
            await settled(session)
            expect(splitsOf(session)).toHaveLength(4)
            expect(session.gameState.getPlayerState(seat).barrel).toBe(0)
        })
    }

    it('a send the host refuses leaves the choice standing', async () => {
        const { session, host } = await opened('store-sulfur')
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        host.refuseNext()
        await press(session, 1)
        expect(splitsOf(session)).toHaveLength(4)
    })

    it('R-X.1 another seat waits on the one asked, and is offered nothing', async () => {
        const { host, seat } = await opened('store-sulfur')
        const other = host.order.find((playerId) => playerId !== seat)
        assertExists(other, 'Another seat plays')
        const session = await host.openSeat(other)
        expect(splitsOf(session)).toBeUndefined()
        expect(session.watchingPanel?.waitingOn).toEqual([seat])
    })

    it('R-4.12.3 at a dawn it stands beside the landscapes, and keeps what was answered there', async () => {
        const { session, seat } = await opened('dawn-store-sulfur')
        const space = (resource: string) => {
            const found = session.landscapes.panel?.spaces.find((one) =>
                resource === 'sulfur' ? one.resource === 'sulfur' : one.resource !== 'sulfur'
            )
            assertExists(found, 'The seat is asked about it')
            return found
        }
        expect(splitsOf(session)).toHaveLength(2)
        await session.pressCollect(space('other').spaceId, 'take')
        await session.pressCollect(space('sulfur').spaceId, 'barrel')
        await session.pressCollect(space('sulfur').spaceId, 'barrel')
        await settled(session)
        expect(space('sulfur').barrel?.count).toBe(2)
        await press(session, 1)
        expect(session.gameState.getPlayerState(seat).barrel).toBe(2)
        expect(splitsOf(session)).toBeUndefined()
        expect(space('other').answer).toBe('take')
        expect(space('sulfur').barrel?.count).toBe(1)
        await session.pressCollect(space('sulfur').spaceId, 'take')
        await settled(session)
        expect(session.gameState.getPlayerState(seat).barrel).toBe(3)
    })
})

/** R-4.4.2 Its Farmer half brings three random goods. */
const RandomGoods = 'writ.mandate.6'

async function withTheMandate(
    fixture: string,
    then?: (host: FeudumHost, seat: string) => Promise<void>
) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    table.host.edit((state) => {
        const { writs = [] } = state.getPlayerState(table.seat)
        if (!writs.includes(RandomGoods)) {
            holdWrit(state, table.seat, RandomGoods)
        }
        setMaster(state, table.seat, 'farmer')
    })
    await then?.(table.host, table.seat)
    table.host.edit((state) => aloneLeft(state, table.seat, 'sulfur'))
    return { ...table, session: await table.host.openSeat(table.seat) }
}

async function inspecting(host: FeudumHost, seat: string) {
    const [{ spaceId }] = harvestOffers(hydrated(host.state), seat).farms
    await host.send(seat, {
        type: ActionType.Harvest,
        revealsInfo: true,
        spaceId,
        mode: 'inspect'
    })
}

async function playIt(session: FeudumGameSession) {
    await raiseWrit(session, RandomGoods)
    await pressMat(session, halfOf(session, 'farmer').press)
}

describe('R-4.10.2, R-4.4-H1 Contract, The own plate: a mandate’s sulfur, whatever else is asked', () => {
    it('R-3.1-H1 while hands are chosen: the cards picked stay picked', async () => {
        const { session, seat } = await withTheMandate('hands-tiles')
        session.toggleHandCard('move')
        session.toggleHandCard('tax')
        flushSync()
        const picked = session.handPanel?.drafting?.picked
        await playIt(session)
        expect(splitsOf(session)).toHaveLength(4)
        await press(session, 2)
        expect(session.gameState.getPlayerState(seat).barrel).toBe(2)
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.handPanel?.drafting?.picked).toEqual(picked)
    })

    it('R-3.2 before a card: no card is offered until it is stored', async () => {
        const { session } = await withTheMandate('cards-harvest-farmer')
        expect(session.turnPanel).toBeDefined()
        await playIt(session)
        expect(splitsOf(session)).toHaveLength(4)
        expect(session.turnPanel).toBeUndefined()
        expect(session.isMyTurn).toBe(true)
        await press(session, 3)
        expect(session.turnPanel).toBeDefined()
    })

    it('R-3.11.3 while a harvest’s favours are inspected: they come back once it is stored', async () => {
        const { session } = await withTheMandate('cards-harvest-farmer', inspecting)
        expect(session.favoursPopup).toBeDefined()
        await playIt(session)
        expect(session.favoursPopup).toBeUndefined()
        expect(splitsOf(session)).toHaveLength(4)
        await press(session, 0)
        expect(session.favoursPopup).toBeDefined()
    })
})
