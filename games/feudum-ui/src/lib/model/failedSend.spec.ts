import { assertExists } from '@tabletop/common'
import { ActionType, type HydratedFeudumGameState } from '@tabletop/feudum'
import { holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { matOf, pressMat, raiseWrit } from '$lib/testing/matSteps.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { pickCard, pressPlate, undo } from '$lib/testing/sessionSteps.js'
import type { BoardTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

interface Table {
    readonly host: FeudumHost
    readonly seat: string
    readonly session: FeudumGameSession
}

let host: FeudumHost | undefined

async function opened(
    name: string,
    arrange?: (state: HydratedFeudumGameState, seat: string) => void
): Promise<Table> {
    const built = await fixtureNamed(name).build()
    host = built.host
    host.edit((state) => arrange?.(state, built.seat))
    return { ...built, session: await built.host.openSeat(built.seat) }
}

function litTargets(session: FeudumGameSession): BoardTarget[] {
    return [...session.boardOffer.targets].flatMap(([target, { role }]) =>
        role === 'lit' ? [target] : []
    )
}

/** On the played card, or in the tray of a card that asks nothing of the board. */
function buttonOf(session: FeudumGameSession) {
    const inTray = session.actionPanel.blocks.find((block) => block.kind === 'primary')
    return session.playedControls?.send ?? inTray
}

/** The first of what is lit or asked, until the last press sends. */
async function pressToTheSend(session: FeudumGameSession) {
    const sending = vi.spyOn(session, 'applyAction')
    sending.mockClear()
    for (let press = 0; press < 12 && sending.mock.calls.length === 0; press += 1) {
        const choice = session.boardPopup?.choices.find((each) => each.press)
        const [target] = litTargets(session)
        if (choice) {
            await session.pressPopupChoice(choice)
        } else {
            assertExists(target, 'Something is lit until the card is sent')
            await session.pressBoardTarget(target)
        }
        flushSync()
        await settled(session)
    }
    expect(sending).toHaveBeenCalledOnce()
}

function sentOf({ host: table, seat }: Table) {
    return table.sent.get(seat) ?? []
}

function typesSent(table: Table) {
    return sentOf(table).map(({ type }) => type)
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

describe('R-X.2 A press that sends, and the send fails: the send button stands on the card', () => {
    async function lastStepRefused() {
        const table = await opened('move-last-step-farmer')
        const { session } = table
        pickCard(session, 'move')
        table.host.refuseNext()
        await pressToTheSend(session)
        expect(typesSent(table)).toEqual([])
        return table
    }

    it('R-3.7.3 a Move: its button names the steps, and its press sends them once', async () => {
        const table = await lastStepRefused()
        const { session } = table
        const steps = session.move.value('steps')
        expect(session.playedControls?.send).toMatchObject({ enabled: true })
        expect(session.playedControls?.send?.label).toMatch(/^Move · \d steps?/)
        await session.sendTurnCard()
        await settled(session)
        expect(sentOf(table)).toMatchObject([{ type: ActionType.Move, steps }])
    })

    it('R-3.7.1 a Move whose last press is taken back and made again sends on that press', async () => {
        const table = await lastStepRefused()
        const { session } = table
        await undo(session)
        await settled(session)
        expect(session.playedControls?.send).toBeUndefined()
        await pressToTheSend(session)
        expect(typesSent(table)).toEqual([ActionType.Move])
    })

    it('a Move refused twice keeps its button', async () => {
        const table = await lastStepRefused()
        const { session } = table
        table.host.refuseNext()
        await session.sendTurnCard()
        await settled(session)
        expect(session.playedControls?.send?.enabled).toBe(true)
        expect(typesSent(table)).toEqual([])
    })

    it('a Move an undo vote holds back has its button too', async () => {
        const table = await opened('move-last-step-farmer')
        const { session } = table
        pickCard(session, 'move')
        vi.spyOn(session, 'heldUpByUndoVote', 'get').mockReturnValueOnce(true)
        await pressToTheSend(session)
        expect(typesSent(table)).toEqual([])
        expect(session.playedControls?.send?.enabled).toBe(true)
    })

    it.each([
        ['cards-migrate', 'migrate', ActionType.Migrate],
        ['cards-influence-two', 'influence', ActionType.Influence],
        ['cards-improve-town', 'improve', ActionType.Improve],
        ['cards-tend-landscape', 'improve', ActionType.TendLandscape],
        ['cards-explore', 'explore', ActionType.Explore],
        ['cards-harvest-beads', 'harvest', ActionType.Harvest],
        ['cards-tax-plain', 'tax', ActionType.Tax],
        ['cards-tax-knight', 'tax', ActionType.Tax],
        ['cards-defend', 'defend', ActionType.PlayDefend]
    ] as const)('%s: %s has its button, and its press sends once', async (name, card, type) => {
        const table = await opened(name)
        const { session } = table
        table.host.refuseNext()
        const sending = vi.spyOn(session, 'applyAction')
        await session.playFromHand(card)
        flushSync()
        await settled(session)
        if (sending.mock.calls.length === 0) {
            await pressToTheSend(session)
        }
        expect(typesSent(table)).toEqual([])
        expect(buttonOf(session)).toBeDefined()
        await session.sendTurnCard()
        await settled(session)
        expect(typesSent(table)).toEqual([type])
    })
})

describe('R-X.2 A press that sends where no button stands: the send fails, and that press is asked again', () => {
    it('R-1.4.9 the starting pawn', async () => {
        const table = new FeudumHost()
        host = table
        await table.playStartingGoods()
        const seat = table.setupSeat
        const session = await table.openSeat(seat)
        await session.pressStartingSpace('space.desert.3')
        flushSync()
        const pressKnight = async () => {
            const knight = session.boardPopup?.choices.find(({ label }) =>
                label.startsWith('Knight')
            )
            assertExists(knight, 'The popup offers the knight')
            await session.pressPopupChoice(knight)
            flushSync()
            await settled(session)
        }
        table.refuseNext()
        await pressKnight()
        expect(table.sent.get(seat) ?? []).toEqual([])
        await pressKnight()
        expect(table.sent.get(seat)).toMatchObject([
            { type: ActionType.PlaceStartingPawn, character: 'knight' }
        ])
    })

    it('R-4.4.1 the writ to keep', async () => {
        const table = await opened('cards-explore-no-iron')
        const { session } = table
        await session.playFromHand('explore')
        await settled(session)
        const keepFirst = async () => {
            const writ = session.writFan?.writs[0]
            assertExists(writ, 'The draw is over the map')
            await session.pressWrit(writ.writId)
            flushSync()
            await settled(session)
        }
        table.host.refuseNext()
        await keepFirst()
        expect(typesSent(table)).toEqual([ActionType.Explore])
        expect(session.writFan?.writs.map(({ picked }) => picked)).not.toContain(true)
        await keepFirst()
        expect(typesSent(table)).toEqual([ActionType.Explore, ActionType.KeepWrits])
    })

    it('R-3.11.3, R-4.10.2 the last pick of the favours', async () => {
        const table = await opened('cards-harvest-farmer')
        const { session } = table
        await session.playFromHand('harvest')
        flushSync()
        await pressToTheSend(session)
        vi.restoreAllMocks()
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        const pressNext = async () => {
            const good = session.boardPopup?.choices.find(({ picked, press }) => press && !picked)
            assertExists(good, 'A good is left to press')
            await session.pressPopupChoice(good)
            flushSync()
            await settled(session)
        }
        const taken = () => session.favours.value('goods')?.length ?? 0
        const favours = session.gameState.flow.harvest?.favours ?? 0
        while (taken() < favours) {
            await pressNext()
        }
        expect(session.boardPopup?.choices.map(({ picked }) => picked)).not.toContain(true)
        table.host.refuseNext()
        await pressNext()
        expect(typesSent(table)).toEqual([ActionType.Harvest])
        expect(session.favours.value('barrel')).toBeUndefined()
        expect(taken()).toBe(favours)
        await pressNext()
        expect(typesSent(table)).toEqual([ActionType.Harvest, ActionType.ChooseFavours])
    })

    it.each([
        ['R-4.4.2 the half of a mandate', ActionType.PlayMandate],
        ['R-4.4-H5 a writ put under the deck', ActionType.DiscardWrit]
    ])('%s', async (_what, type) => {
        const table = await opened('cards-tax-plain', (state, seat) => {
            holdWrit(state, seat, 'writ.mandate.5')
        })
        const { session } = table
        const raised = await raiseWrit(session, 'writ.mandate.5')
        const pressIt = async () => {
            const { halves, under } = matOf(session).raised ?? raised
            await pressMat(
                session,
                type === ActionType.PlayMandate ? halves.find(({ press }) => press)?.press : under
            )
            await settled(session)
        }
        table.host.refuseNext()
        await pressIt()
        expect(typesSent(table)).toEqual([])
        expect(session.atWill.sendsNow).toBeUndefined()
        expect(matOf(session).raised?.writId).toBe(raised.writId)
        await pressIt()
        expect(typesSent(table)).toEqual([type])
    })

    it('R-4.2.2 a vessel’s pawn: it stays staged, and its button sends', async () => {
        const table = await opened('cards-tax-plain', (state, seat) => {
            state.supply.vessels.ship -= 1
            state.getPlayerState(seat).vessels.ship = 1
        })
        const { session } = table
        await pressPlate(session, 'vessel')
        const [pawn] = litTargets(session)
        assertExists(pawn, 'A pawn may board')
        table.host.refuseNext()
        await session.pressBoardTarget(pawn)
        await settled(session)
        expect(typesSent(table)).toEqual([])
        expect(session.atWillPanel?.primary?.enabled).toBe(true)
        await session.sendFollowUp('atWill')
        await settled(session)
        expect(typesSent(table)).toEqual([ActionType.PlaceVessel])
    })
})

describe('R-X.2 A press that sends and still stands: the send fails, and the same press sends', () => {
    it.each([
        ['R-4.8 the sword', 'conquer-no-ask', 'conquer', ActionType.Conquer],
        ['R-3.13.2 Starve’s chip', 'starve-low', 'conquer', ActionType.StarveThePeople]
    ] as const)('%s', async (_what, name, card, type) => {
        const table = await opened(name)
        const { session } = table
        if (!session.turn.card) {
            await session.playFromHand(card)
            flushSync()
        }
        const starves = type === ActionType.StarveThePeople
        const target = litTargets(session).find((lit) => lit.startsWith('marker') === starves)
        assertExists(target, 'A target is lit')
        await session.pressBoardTarget(target)
        flushSync()
        const send = async () => {
            await (starves ? session.sendStarve() : session.sendFight())
            flushSync()
            await settled(session)
        }
        table.host.refuseNext()
        await send()
        expect(typesSent(table)).toEqual([])
        expect(starves ? session.starveSend : session.boardFight).toBeDefined()
        await send()
        expect(typesSent(table)).toEqual([type])
    })

    it('R-4.7 a reeve’s chip', async () => {
        const table = await opened('reeve-asked')
        const { session } = table
        const place = async () => {
            const [disc] = litTargets(session)
            assertExists(disc, 'The disc is offered')
            await session.pressBoardTarget(disc)
            flushSync()
            await settled(session)
        }
        table.host.refuseNext()
        await place()
        expect(typesSent(table)).toEqual([])
        await place()
        expect(typesSent(table)).toEqual([ActionType.PlaceDisc])
    })
})
