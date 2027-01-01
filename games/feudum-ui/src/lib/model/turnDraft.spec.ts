import { addPawn, buildFeudum, giveSeal, giveTile } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    type ActionCardKind,
    ActionType,
    discChoices,
    exploreOffer,
    GuildIds,
    HydratedFeudumGameState,
    influenceOffers,
    locationKindOf,
    MachineState,
    migrateOffers,
    placeMarker,
    regionOf,
    type SpaceId,
    Spaces,
    type TileId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import {
    atPlayingCards,
    emptySpace,
    emptySpaces,
    giveBead,
    giveGood,
    returnGoods,
    ruleOutpost,
    ruleTown,
    spendMarkers,
    type TurnTable
} from '$lib/testing/turnTable.js'
import {
    markerTarget,
    pawnTarget,
    roleOf,
    spaceTarget,
    stackTarget,
    chipOf,
    declinesOf,
    type BoardTarget
} from './boardOffer.js'
import { TurnStageOrder, type PanelChoice, type TurnDraftValues } from './cardFlows.js'
import type { FeudumGameSession } from './session.svelte.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import { tileName } from './tileName.js'
import {
    allSentBy,
    rowLabelled,
    pickCard,
    playTwoCards,
    pressTile,
    sentBy,
    tilePays,
    tilesGlowing
} from '$lib/testing/sessionSteps.js'

let host: FeudumHost | undefined

async function table(
    cards: readonly ActionCardKind[],
    arrange?: (state: HydratedFeudumGameState, turn: TurnTable) => void,
    options: Parameters<typeof atPlayingCards>[1] = {}
): Promise<TurnTable & { session: FeudumGameSession }> {
    const turn = await atPlayingCards(cards, options)
    host = turn.host
    if (arrange) {
        turn.host.edit((state) => {
            arrange(state, turn)
        })
    }
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-4.3-H1 */
function reverseHomeStack(state: HydratedFeudumGameState, seat: string): void {
    const town = Spaces.find(
        ({ id }) =>
            state.spaces[id].ruler?.playerId === seat &&
            locationKindOf(state.spaces[id].location) === 'town'
    )
    assertExists(town, 'The seat rules a town')
    state.regionStacks[regionOf(town.id)].reverse()
}

function arranged<T>(host: FeudumHost, read: (state: HydratedFeudumGameState) => T): T {
    return read(new HydratedFeudumGameState(host.state))
}

function firstPick(session: FeudumGameSession): BoardTarget {
    const pick = session.turn.flow?.picks[0]
    assertExists(pick, 'The flow lights a target')
    return pick.target
}

function firstPopup(session: FeudumGameSession): PanelChoice {
    const choice = session.turn.flow?.popup?.choices[0]
    assertExists(choice, 'The flow has a popup')
    return choice
}

async function pressPopup(session: FeudumGameSession, label: string | RegExp) {
    await session.pressTurnChoice(rowLabelled(session.turn.flow?.popup?.choices, label))
    await session.waitForVisibleTransitionSettled()
    flushSync()
}

async function pressTarget(session: FeudumGameSession, target: BoardTarget) {
    await session.pressTurnTarget(target)
    await session.waitForVisibleTransitionSettled()
    flushSync()
}

/** R-3.11.3 The seat's Farmer made a Knight, so its harvest asks how, with no inspect. */
function noFarmer(state: HydratedFeudumGameState, seat: string) {
    for (const pawn of state.getPlayerState(seat).pawns) {
        if (pawn.character === 'farmer') {
            pawn.character = 'knight'
        }
    }
    state.recomputeRanks()
}

function chipLabels(session: FeudumGameSession, target: BoardTarget): readonly string[] {
    const notes = session.turn.flow?.picks.find((entry) => entry.target === target)?.notes
    assertExists(notes, 'The target is a pick with chips')
    return notes.map(({ label }) => label)
}

function noteless(session: FeudumGameSession, target: BoardTarget): boolean {
    const pick = session.turn.flow?.picks.find((entry) => entry.target === target)
    return pick !== undefined && (pick.notes ?? []).length === 0
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

describe('TurnDraft: the hand and the modes (R-3.2, R-3.4, R-3.3)', () => {
    it('S11 R-3.13-H1 a last Conquer shows only Forfeit; its press sends', async () => {
        const turn = await table(['conquer'])
        const { session } = turn
        expect(session.turn.card).toBe('conquer')
        expect(session.turn.entry('card')?.source).toBe('auto')
        expect(session.turnPanel).toMatchObject({
            forfeitOnly: true,
            modes: [],
            forfeit: 'Forfeit'
        })
        expect(session.turnPanel?.primary).toBeUndefined()

        await session.forfeitTurnCard()
        await session.waitForVisibleTransitionSettled()

        expect(sentBy(turn)).toMatchObject({ type: ActionType.ForfeitCard, kind: 'conquer' })
        const seat = session.gameState.getPlayerState(turn.seat)
        expect(seat.played).toEqual([{ kind: 'conquer', use: 'forfeited' }])
    })

    it('R-3.2 Forfeit stays a mode beside what the card can do, and sends the card', async () => {
        const turn = await table(['tax', 'guild'], (state, { seat }) => {
            ruleTown(state, seat)
        })
        const { session } = turn
        pickCard(session, 'tax')
        expect(session.turnPanel).toMatchObject({ forfeitOnly: false, forfeit: 'Forfeit' })
        expect(session.turnPanel?.modes.length).toBe(1)

        await session.forfeitTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.ForfeitCard, kind: 'tax' })
    })

    it('R-3.2 before a card is picked, no mode, no Forfeit, no primary', async () => {
        const { session } = await table(['tax', 'guild'])
        expect(session.turnPanel?.cards.map(({ kind }) => kind)).toEqual(['tax', 'guild'])
        expect(session.turnPanel?.forfeit).toBeUndefined()
        expect(session.turnPanel?.primary).toBeUndefined()
        await session.forfeitTurnCard()
        expect(host?.sent.size).toBe(0)
    })

    it('S12 R-3.3 two cards: Tax carries the declaration, then the panel reads the second', async () => {
        const turn = await table(
            ['tax', 'guild', 'explore'],
            (state, { seat }) => {
                ruleTown(state, seat)
            },
            { pouchGood: 'sulfur' }
        )
        const { session } = turn
        expect(session.turnPanel?.slot).toEqual([])
        expect(session.turnPanel?.two).toEqual({ on: false })
        session.pressTwoCards()
        flushSync()
        expect(session.turnPanel?.two).toEqual({ on: true })
        pickCard(session, 'tax')
        expect(session.turnPanel?.slot).toEqual(['tax'])
        expect(session.turn.card).toBe('tax')

        await session.sendTurnCard()
        await session.waitForVisibleTransitionSettled()

        expect(sentBy(turn)).toMatchObject({ type: ActionType.Tax, secondCard: true })
        expect(session.turnPanel?.slot).toEqual(['tax'])
        expect(session.turnPanel?.cards.map(({ kind }) => kind)).toEqual(['guild', 'explore'])
        expect(session.gameState.getPlayerState(turn.seat).sequentialUsed).toBe(true)
        expect(session.turnPanel?.two).toBeUndefined()
    })

    it('R-3.3 no pouch sulfur, no declaration; a press on the pouch does nothing', async () => {
        const { session } = await table(['tax', 'guild'])
        expect(session.turnPanel?.two).toBeUndefined()
        session.pressTwoCards()
        expect(session.turn.value('secondCard')).toBeUndefined()
    })

    it('R-3.13 Starve is no mode of its own: with the Noble its markers light, dashed, beside the attacks', async () => {
        const cards: ActionCardKind[] = ['conquer', 'tax']
        const without = await table(cards, (state, { seat }) => {
            addPawn(state, seat, 'knight', emptySpace(state, 'outpost'))
        })
        pickCard(without.session, 'conquer')
        expect(without.session.turnPanel?.modes.map(({ label }) => label)).not.toContain(
            'Starve the People'
        )
        without.host.close()

        let spaceId: SpaceId = 'space.desert.1'
        const withNoble = await table(cards, (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'noble', spaceId)
            placeMarker(state, seat, spaceId)
            placeMarker(state, other, spaceId)
            state.recomputeRanks()
        })
        pickCard(withNoble.session, 'conquer')
        const { session, other } = withNoble
        expect(session.turnPanel?.modes.map(({ label }) => label)).not.toContain(
            'Starve the People'
        )
        const serf = session.boardOffer.targets.get(markerTarget(spaceId, other, 'serf'))
        expect(serf).toMatchObject({ role: 'lit', dashed: true })
    })

    it('a card with no mode open draws none: Forfeit and one short line why', async () => {
        const { session } = await table(['harvest', 'tax'])
        pickCard(session, 'harvest')
        expect(session.turnPanel).toMatchObject({
            forfeitOnly: true,
            modes: [],
            fact: 'No farm under 10 goods.'
        })
        expect(session.turn.mode).toBeUndefined()
    })

    it('Move and the guild functions hand off: the mode is open, no stage here', async () => {
        const { session } = await table(['move', 'guild'])
        pickCard(session, 'move')
        expect(session.turn.mode).toBe(ActionType.Move)
        expect(session.turn.flow?.handedOff).toBe(ActionType.Move)
        expect(session.turn.flow?.play).toBeUndefined()
        expect(session.turnPanel?.primary).toBeUndefined()
        expect(session.turn.cardInput).toEqual({})
    })
})

describe('R-3.8 Influence', () => {
    async function merchantUnderLoneMarker() {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(['influence', 'tax'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'merchant', spaceId)
            placeMarker(state, other, spaceId)
            state.recomputeRanks()
        })
        return { ...turn, spaceId }
    }

    function merchantOf(session: FeudumGameSession, seat: string, spaceId: SpaceId) {
        const pawn = session.gameState
            .getPlayerState(seat)
            .pawns.find((each) => each.spaceId === spaceId && each.character === 'merchant')
        assertExists(pawn, 'R-3.8.3 The merchant stands on the space')
        return pawnTarget(seat, pawn.n)
    }

    it("S10 Money is Influence: the merchant's shilling chip takes it; Undo: chip, card", async () => {
        const { session, seat, spaceId } = await merchantUnderLoneMarker()
        pickCard(session, 'influence')
        const merchant = merchantOf(session, seat, spaceId)
        expect(chipOf(session.boardOffer, merchant)).toEqual({
            kind: 'cost',
            label: 'Money is Influence · 1 shilling',
            art: [{ kind: 'shilling', count: 1 }],
            tone: 'rose'
        })
        expect(declinesOf(session.boardOffer, merchant)).toBe(true)
        expect(session.turnPanel?.primary).toBeUndefined()

        await pressTarget(session, merchant)
        expect(session.turn.value('influence')?.money).toBe(spaceId)
        expect(chipOf(session.boardOffer, merchant)).toBeUndefined()
        expect(host?.sent.size).toBe(0)

        await session.undo()
        expect(session.turn.value('influence')).toBeUndefined()
        expect(session.turn.card).toBe('influence')
        await session.undo()
        expect(session.turn.card).toBeUndefined()
        expect(host?.sent.size).toBe(0)
    })

    it('S10 the cross beside the shilling chip keeps plain Influence', async () => {
        const turn = await merchantUnderLoneMarker()
        const { session, seat, spaceId } = turn
        pickCard(session, 'influence')
        const merchant = merchantOf(session, seat, spaceId)
        await session.declineBoardTarget(merchant)
        flushSync()
        expect(chipOf(session.boardOffer, merchant)).toBeUndefined()
        await pressTarget(session, spaceTarget(spaceId))
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Influence })
        expect(sentBy(turn)).not.toHaveProperty('moneyIsInfluence')
    })

    it.each([
        ['free', false, 'ruler'],
        ['ruled by another seat', true, 'serf']
    ] as const)(
        'R-3.8.1 a pawn on a farm at Desert 1, %s: the space is lit, never dimmed, its marker previewed',
        async (_, ruled, role) => {
            const desert: SpaceId = 'space.desert.1'
            const { session, seat } = await table(['influence', 'tax'], (state, turn) => {
                const farm = emptySpace(state, 'farm')
                const { location } = state.spaces[desert]
                state.spaces[desert].location = state.spaces[farm].location
                state.spaces[farm].location = location
                addPawn(state, turn.seat, 'farmer', desert)
                if (ruled) {
                    placeMarker(state, turn.other, desert)
                }
                state.recomputeRanks()
            })
            expect(locationKindOf(session.gameState.spaces[desert].location)).toBe('farm')
            pickCard(session, 'influence')
            expect(roleOf(session.boardOffer, spaceTarget(desert))).toBe('lit')
            expect(session.boardOffer.previews).toContainEqual(
                expect.objectContaining({ spaceId: desert, playerId: seat, role })
            )
            for (const spaceId of influenceOffers(session.gameState, seat).spaces) {
                expect(roleOf(session.boardOffer, spaceTarget(spaceId))).toBe('lit')
            }
        }
    )

    async function markersShort() {
        let spaces: SpaceId[] = []
        const turn = await table(['influence', 'tax'], (state, { seat }) => {
            spaces = emptySpaces(state, 'outpost').slice(0, 2)
            for (const spaceId of spaces) {
                addPawn(state, seat, 'farmer', spaceId)
            }
            spendMarkers(state, seat, 1, spaces)
        })
        return { ...turn, spaces }
    }

    it('R-1.1 markers short: the card counts the markers left; the last one placed sends', async () => {
        const turn = await markersShort()
        const { session, spaces } = turn
        pickCard(session, 'influence')
        expect(session.turn.flow?.markersLeft).toBe(1)
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turnPanel?.primary).toBeUndefined()

        await pressTarget(session, spaceTarget(spaces[0]))
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Influence, spaceIds: [spaces[0]] })
    })

    /** R-1.1, R-3.8.3 The merchant under a lone marker, a farmer and the first pawn on two more, with fewer markers than spaces. */
    async function moneyShort(markers: number) {
        let spaces: SpaceId[] = []
        const turn = await table(['influence', 'tax'], (state, { seat, other }) => {
            spaces = emptySpaces(state, 'outpost').slice(0, 2)
            const [merchantAt, farmerAt] = spaces
            addPawn(state, seat, 'merchant', merchantAt)
            addPawn(state, seat, 'farmer', farmerAt)
            placeMarker(state, other, merchantAt)
            spendMarkers(state, seat, markers, spaces)
        })
        const { session, seat } = turn
        pickCard(session, 'influence')
        const [merchantAt, second] = spaces
        expect(influenceOffers(session.gameState, seat).spaces).toHaveLength(3)
        const merchant = merchantOf(session, seat, merchantAt)
        const moneyOffered = () => chipOf(session.boardOffer, merchant) !== undefined
        return { turn, session, merchantAt, second, merchant, moneyOffered }
    }

    it('R-1.1, R-3.8.3 one marker left: Money is Influence is offered at once, and its press sends', async () => {
        const { turn, session, merchantAt, merchant, moneyOffered } = await moneyShort(1)
        expect(session.turn.flow?.markersLeft).toBe(1)
        expect(moneyOffered()).toBe(true)
        expect(declinesOf(session.boardOffer, merchant)).toBe(true)
        await pressTarget(session, merchant)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Influence,
            spaceIds: [merchantAt],
            moneyIsInfluence: merchantAt
        })
    })

    it.each([
        ['its cross, then the space', true],
        ['the space alone', false]
    ] as const)('R-1.1, R-3.8.3 one marker left, %s: plain Influence', async (_, crossed) => {
        const { turn, session, merchantAt, merchant, moneyOffered } = await moneyShort(1)
        if (crossed) {
            await session.declineBoardTarget(merchant)
            flushSync()
            expect(moneyOffered()).toBe(false)
            expect(host?.sent.size).toBe(0)
        }
        await pressTarget(session, spaceTarget(merchantAt))
        expect(sentBy(turn)).toMatchObject({ spaceIds: [merchantAt] })
        expect(sentBy(turn)).not.toHaveProperty('moneyIsInfluence')
    })

    it('R-1.1, R-3.8.3 two markers left: Money places one as ruler, and the last one placed sends both', async () => {
        const { turn, session, merchantAt, second, merchant, moneyOffered } = await moneyShort(2)
        await pressTarget(session, merchant)
        expect(host?.sent.size).toBe(0)
        expect(moneyOffered()).toBe(false)
        expect(session.turn.flow?.markersLeft).toBe(1)
        expect(session.boardOffer.previews).toEqual([
            expect.objectContaining({ spaceId: merchantAt, role: 'ruler' })
        ])
        await pressTarget(session, spaceTarget(second))
        expect(sentBy(turn)).toMatchObject({
            spaceIds: [merchantAt, second],
            moneyIsInfluence: merchantAt
        })
    })

    it('R-1.1, R-3.8.3 a paid marker taken back takes its shilling back, and the offer returns', async () => {
        const { turn, session, merchantAt, second, merchant, moneyOffered } = await moneyShort(2)
        await pressTarget(session, merchant)
        await pressTarget(session, spaceTarget(merchantAt))
        expect(session.turn.flow?.markersLeft).toBe(2)
        expect(moneyOffered()).toBe(true)
        await pressTarget(session, spaceTarget(merchantAt))
        expect(session.boardOffer.previews?.map(({ role }) => role)).toEqual(['serf'])
        expect(moneyOffered()).toBe(true)
        await pressTarget(session, spaceTarget(second))
        expect(sentBy(turn)).toMatchObject({ spaceIds: [merchantAt, second] })
        expect(sentBy(turn)).not.toHaveProperty('moneyIsInfluence')
    })

    it('R-3.8-H1 short of markers, one placed: Done stands in place of Forfeit and sends it alone', async () => {
        const { turn, session, second } = await moneyShort(2)
        expect(session.playedControls).toMatchObject({ forfeit: 'Forfeit', markers: { left: 2 } })
        expect(session.playedControls?.done).toBeUndefined()

        await pressTarget(session, spaceTarget(second))
        expect(host?.sent.size).toBe(0)
        expect(session.playedControls).toMatchObject({ done: 'Done', markers: { left: 1 } })
        expect(session.playedControls?.forfeit).toBeUndefined()

        await pressTarget(session, spaceTarget(second))
        expect(session.playedControls?.done).toBeUndefined()
        expect(session.playedControls?.forfeit).toBe('Forfeit')

        await pressTarget(session, spaceTarget(second))
        await session.pressPlayedDone()
        flushSync()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Influence, spaceIds: [second] })
    })

    it('R-3.8-H1, R-3.8.3 Done after Money alone sends the paid marker', async () => {
        const { turn, session, merchantAt, merchant } = await moneyShort(2)
        await pressTarget(session, merchant)
        await session.pressPlayedDone()
        flushSync()
        expect(sentBy(turn)).toMatchObject({
            spaceIds: [merchantAt],
            moneyIsInfluence: merchantAt
        })
    })

    it("R-3.8-H1 a preview's cross leaves its space out; a space press sends the rest", async () => {
        const turn = await merchantUnderLoneMarker()
        const { session, spaceId } = turn
        pickCard(session, 'influence')
        const { spaces } = influenceOffers(session.gameState, turn.seat)
        expect(spaces.length).toBeGreaterThan(1)
        expect(session.boardOffer.previews?.map((preview) => preview.spaceId)).toEqual(spaces)
        expect(session.boardOffer.previews?.every(({ declines }) => declines)).toBe(true)

        await session.declineBoardTarget(spaceTarget(spaceId))
        flushSync()
        expect(session.turn.value('influence')?.spaces).toEqual(
            spaces.filter((id) => id !== spaceId)
        )
        expect(roleOf(session.boardOffer, spaceTarget(spaceId))).toBe('dimmed')
        expect(host?.sent.size).toBe(0)

        const [kept] = spaces.filter((id) => id !== spaceId)
        await pressTarget(session, spaceTarget(kept))
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Influence,
            spaceIds: spaces.filter((id) => id !== spaceId)
        })
    })

    /** R-3.8.3, R-3.8-H1 */
    async function moneyAndCross() {
        const turn = await merchantUnderLoneMarker()
        const { session, seat, spaceId } = turn
        pickCard(session, 'influence')
        const { spaces } = influenceOffers(session.gameState, seat)
        const crossed = spaces.find((id) => id !== spaceId)
        assertExists(crossed, 'R-3.8-H1 A second space to leave out')
        const merchant = merchantOf(session, seat, spaceId)
        const press = {
            cross: () => session.declineBoardTarget(spaceTarget(crossed)),
            money: () => pressTarget(session, merchant),
            moneyCross: () => session.declineBoardTarget(merchant)
        }
        const left = () => session.boardOffer.previews?.map((preview) => preview.spaceId) ?? []
        const moneyOffered = () => chipOf(session.boardOffer, merchant) !== undefined
        return { turn, session, spaceId, spaces, crossed, press, left, moneyOffered }
    }

    it.each([
        ['a cross, then Money', ['cross', 'money'], true],
        ["a cross, then Money's cross", ['cross', 'moneyCross'], false],
        ['Money, then a cross', ['money', 'cross'], true]
    ] as const)('R-3.8.3, R-3.8-H1 %s: each keeps the other', async (_, order, money) => {
        const { turn, session, spaceId, spaces, crossed, press, left, moneyOffered } =
            await moneyAndCross()
        for (const each of order) {
            await press[each]()
            flushSync()
        }
        expect(left()).not.toContain(crossed)
        expect(moneyOffered()).toBe(false)
        expect(host?.sent.size).toBe(0)

        await pressTarget(session, spaceTarget(spaceId))
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Influence,
            spaceIds: spaces.filter((id) => id !== crossed),
            ...(money ? { moneyIsInfluence: spaceId } : {})
        })
        if (!money) {
            expect(sentBy(turn)).not.toHaveProperty('moneyIsInfluence')
        }
    })

    it('R-3.8.3, R-3.8-H1 Undo takes back the latest of Money and a cross alone, in either order', async () => {
        const first = await moneyAndCross()
        await first.press.cross()
        await first.press.money()
        flushSync()
        await first.session.undo()
        expect(first.moneyOffered()).toBe(true)
        expect(first.left()).not.toContain(first.crossed)
        await first.session.undo()
        expect(first.left()).toContain(first.crossed)
        expect(first.session.turn.card).toBe('influence')

        const second = await moneyAndCross()
        await second.press.money()
        await second.press.cross()
        flushSync()
        await second.session.undo()
        expect(second.left()).toContain(second.crossed)
        expect(second.moneyOffered()).toBe(false)
        await second.session.undo()
        expect(second.moneyOffered()).toBe(true)
        expect(second.session.turn.card).toBe('influence')
        expect(host?.sent.size).toBe(0)
    })

    it('R-3.8 with no choice open, a press on a lit space sends every marker', async () => {
        const turn = await table(['influence', 'tax'])
        const { session } = turn
        pickCard(session, 'influence')
        const [preview] = session.boardOffer.previews ?? []
        assertExists(preview, "R-3.8 The pawn's space previews its marker")
        expect(preview.declines).toBe(false)
        await pressTarget(session, preview.target)
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Influence })
        expect(sentBy(turn)).not.toHaveProperty('spaceIds')
    })
})

describe('R-3.6 Migrate', () => {
    async function atMigrate(extra?: (state: HydratedFeudumGameState, seat: string) => void) {
        const turn = await table(['migrate', 'tax'], (state, { seat }) => {
            giveGood(state, seat, 'food')
            extra?.(state, seat)
            state.recomputeRanks()
        })
        pickCard(turn.session, 'migrate')
        return turn
    }

    it('S13 onto the board: a space with its food lights at once, then the character; Undo takes it back', async () => {
        const turn = await atMigrate()
        const { session, seat } = turn
        const { pawnsOff, spaces } = migrateOffers(session.gameState, seat)
        expect(session.turn.flow?.rows).toEqual([])
        expect(noteless(session, pawnTarget(seat, 1))).toBe(true)
        const [spaceId] = spaces
        const target = spaceTarget(spaceId)
        expect(noteless(session, target)).toBe(true)
        expect(session.turn.flow?.line).toBeUndefined()

        await pressTarget(session, target)
        expect(session.turn.flow?.popup?.cost).toEqual([{ kind: 'good', good: 'food', count: 1 }])
        const choices = session.turn.flow?.popup?.choices
        assertExists(choices, 'The space opens a popup')
        expect(choices.map(({ art }) => art?.kind === 'die' && art.guild)).toEqual([
            'farmer',
            'merchant',
            'alchemist',
            'knight',
            'noble',
            'monk'
        ])
        const monk = rowLabelled(choices, /^Monk, /)
        expect(monk.art).toMatchObject({ kind: 'die', guild: 'monk' })
        expect(monk.label).toMatch(/^Monk, (master|journeyman|apprentice|no rank)$/)
        expect(monk.note).toBeUndefined()

        await pressTarget(session, target)
        expect(session.turn.value('space')).toBeDefined()

        await pressPopup(session, /^Monk, /)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Migrate,
            pawn: pawnsOff[0],
            onto: { character: 'monk', spaceId }
        })
        expect(sentBy(turn)).not.toHaveProperty('distantKin')
        expect(session.turn.hasManual).toBe(false)
        const before = turn.host.actions.length
        expect(session.undoableAction).toBeDefined()
        await session.undo()
        await settled(session)
        expect(turn.host.actions.length).toBeLessThan(before)
        expect(session.gameState.getPlayerState(seat).played).toEqual([])
    })

    it('S13 R-3.6.2 Distant Kin: a starting space lights at once, and its press declares it', async () => {
        const turn = await atMigrate((state, seat) => {
            state.getPlayerState(seat).pawns[0].character = 'alchemist'
        })
        const { session, seat } = turn
        const { spaces, distantKinSpaces } = migrateOffers(session.gameState, seat)
        expect(distantKinSpaces.length).toBeGreaterThan(0)
        expect(session.turn.flow?.rows).toEqual([])
        for (const spaceId of [...distantKinSpaces, ...spaces]) {
            expect(noteless(session, spaceTarget(spaceId))).toBe(true)
        }

        const [kin] = distantKinSpaces
        await pressTarget(session, spaceTarget(kin))
        await pressPopup(session, /^Farmer, /)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Migrate,
            distantKin: true,
            onto: { character: 'farmer', spaceId: kin }
        })
    })

    it('S14 off the board: a press on a lit map pawn sends', async () => {
        const turn = await atMigrate()
        const { session, seat } = turn
        const target = pawnTarget(seat, 1)
        expect(noteless(session, target)).toBe(true)
        await pressTarget(session, target)
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Migrate, pawn: 1, onto: 'off' })
    })

    it('S14 R-3.6.1 every pawn on the map: no space lights, the line is "No pawn in supply.", each may go off', async () => {
        const turn = await atMigrate((state, seat) => {
            const home = state.getPlayerState(seat).pawns[0].spaceId
            assertExists(home, 'R-1.4.7 The first pawn stands on the map')
            addPawn(state, seat, 'merchant', home)
            addPawn(state, seat, 'monk', home)
        })
        const { session, seat } = turn
        expect(session.turn.flow?.rows).toEqual([])
        expect(session.turn.flow?.line).toBe('No pawn in supply.')
        expect(session.turn.flow?.picks.map(({ target }) => target)).toEqual([
            pawnTarget(seat, 1),
            pawnTarget(seat, 2),
            pawnTarget(seat, 3)
        ])
        await pressTarget(session, pawnTarget(seat, 3))
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Migrate, pawn: 3, onto: 'off' })
    })
})

describe('S48 R-4.4-H1 a payment short of a good: a tile pays', () => {
    async function shortOfFood(tiles: number, arrange?: Parameters<typeof table>[1]) {
        let held: TileId[] = []
        const turn = await table(['migrate', 'tax'], (state, dealt) => {
            const { seat } = dealt
            returnGoods(state, seat)
            arrange?.(state, dealt)
            held = Array.from({ length: tiles }, () => giveTile(state, seat))
        })
        const { session } = turn
        pickCard(session, 'migrate')
        const glows = () => tilesGlowing(session)
        if (tiles > 0) {
            expect(glows()).toEqual([])
            await pressTarget(session, firstPick(session))
        }
        const press = (tileId: TileId) => pressTile(session, tileId)
        return { ...turn, held, glows, press }
    }
    const shorts = (session: FeudumGameSession) =>
        session.boardPopup?.cost?.map((piece) => 'short' in piece && piece.short === true)

    it('the space opens the characters, dark, their food ringed short, and every tile glows', async () => {
        const { session, held, glows } = await shortOfFood(2)
        expect(session.boardPopup?.choices).toHaveLength(6)
        expect(session.boardPopup?.choices.every(({ press, waits }) => !press && waits)).toBe(true)
        expect(shorts(session)).toEqual([true])
        expect(glows()).toEqual(held)
        expect(tilePays(session, held[0])?.label).toBe(`${tileName(held[0])} tile pays 1 food`)
        expect(session.turn.flow?.rows).toEqual([])
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turnPanel?.primary).toBeUndefined()
        expect(session.ownPlate?.cells.some(({ kind, pays }) => kind !== 'tile' && pays)).toBe(
            false
        )

        await session.pressPopupChoice(firstPopup(session))
        expect(session.turn.value('character')).toBeUndefined()
        expect(host?.sent.size).toBe(0)
    })

    it('a tile pays, the other glows no more, and a face sends the Migrate with it', async () => {
        const turn = await shortOfFood(2)
        const { session, held, glows, press } = turn
        await press(held[1])
        expect(tilePays(session, held[1])?.brings).toBe('food')
        expect(tilePays(session, held[0])).toBeUndefined()
        expect(shorts(session)).toEqual([false])
        expect(session.boardPopup?.choices.every(({ press, waits }) => press && !waits)).toBe(true)
        expect(host?.sent.size).toBe(0)

        await press(held[1])
        expect(glows()).toEqual(held)
        expect(session.turn.value('cover')).toBeUndefined()

        await press(held[1])
        await pressPopup(session, /^Monk, /)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Migrate,
            onto: { character: 'monk' },
            wildTiles: [{ tileId: held[1], good: 'food' }]
        })
    })

    it('Undo takes back the tile, then the space', async () => {
        const { session, held, press } = await shortOfFood(2)
        await press(held[0])
        await session.undo()
        expect(session.turn.value('cover')).toBeUndefined()
        expect(session.turn.value('space')).toBeDefined()
        await session.undo()
        expect(session.turn.value('space')).toBeUndefined()
        expect(session.turn.value('card')).toBe('migrate')
    })

    it('another space keeps no tile of the last', async () => {
        // R-3.6 A space with the seat's marker lets a pawn in too.
        const { session, held, press } = await shortOfFood(1, (state, { seat }) => {
            ruleTown(state, seat)
        })
        await press(held[0])
        const other = session.turn.flow?.picks.find(
            ({ target }) =>
                target.startsWith('space:') && target !== session.turn.flow?.popup?.anchor
        )
        assertExists(other, 'R-3.6 Another space is lit')
        session.boardPopup?.close?.()
        flushSync()
        await pressTarget(session, other.target)
        expect(session.turn.value('space')).toBe(other.target.slice('space:'.length))
        expect(session.turn.value('cover')).toBeUndefined()
        expect(tilePays(session, held[0])?.brings).toBeUndefined()
    })

    it('R-3.3 as the second of two cards the face waits for its send: the tile that paid keeps its good and its press, and the send spends it', async () => {
        let held: TileId[] = []
        const turn = await table(
            ['tax', 'migrate', 'guild'],
            (state, { seat }) => {
                returnGoods(state, seat)
                ruleTown(state, seat)
                held = [giveTile(state, seat), giveTile(state, seat)]
            },
            { pouchGood: 'sulfur' }
        )
        const { session } = turn
        await playTwoCards(session, 'tax', 'migrate')
        await pressTarget(session, firstPick(session))
        await pressTile(session, held[1])
        await pressPopup(session, /^Monk, /)
        expect(allSentBy(turn)).toHaveLength(1)
        expect(session.turnPanel?.primary?.enabled).toBe(true)
        expect(tilePays(session, held[1])).toMatchObject({ brings: 'food' })
        expect(tilePays(session, held[0])).toBeUndefined()

        await pressTile(session, held[1])
        expect(session.turn.value('character')).toBeUndefined()
        expect(tilesGlowing(session)).toEqual(held)

        await pressTile(session, held[1])
        await pressPopup(session, /^Monk, /)
        await session.sendTurnCard()
        await settled(session)
        expect(sentBy(turn, 1)).toMatchObject({
            type: ActionType.Migrate,
            wildTiles: [{ tileId: held[1], good: 'food' }]
        })
    })

    it('S61 a step back through the history shows nothing of the tile staged; on the way back the tile is the seat’s still, its card put down as any pick is', async () => {
        const { session, seat, held, press } = await shortOfFood(2)
        await press(held[1])
        expect(tilePays(session, held[1])?.brings).toBe('food')

        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.isViewingHistory).toBe(true)
        expect(session.ownPlate?.cells.filter(({ pays }) => pays)).toEqual([])
        expect(session.boardPopup).toBeUndefined()

        session.history.goToEnd()
        await settled(session)
        expect(session.isViewingHistory).toBe(false)
        expect(host?.sent.size).toBe(0)
        expect(session.gameState.getPlayerState(seat).regionTiles).toEqual(held)
        expect(session.turn.card).toBeUndefined()

        pickCard(session, 'migrate')
        await pressTarget(session, firstPick(session))
        expect(session.turn.value('cover')).toBeUndefined()
        expect(tilesGlowing(session)).toEqual(held)
    })

    it('a lone tile pays only when pressed', async () => {
        const { session, held, glows } = await shortOfFood(1)
        expect(session.turn.entry('cover')).toBeUndefined()
        expect(glows()).toEqual(held)
        expect(host?.sent.size).toBe(0)
    })

    it('without a tile no space lights and nothing is said; its pawn on the map may still go off', async () => {
        const turn = await shortOfFood(0)
        const { session, seat } = turn
        expect(session.turn.flow?.rows).toEqual([])
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turn.flow?.picks.map(({ target }) => target)).toEqual([pawnTarget(seat, 1)])
        await pressTarget(session, pawnTarget(seat, 1))
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Migrate, pawn: 1, onto: 'off' })
    })

    it('without a tile or a pawn on the map, the mode closes with its reason and leaves the Forfeit', async () => {
        const turn = await table(['migrate', 'tax'], (state, { seat }) => {
            returnGoods(state, seat)
            for (const pawn of state.getPlayerState(seat).pawns) {
                delete pawn.character
                delete pawn.spaceId
            }
        })
        const { session } = turn
        pickCard(session, 'migrate')
        expect(session.turnPanel?.forfeitOnly).toBe(true)
        expect(session.turnPanel?.fact).toBe('Migrating onto the board needs 1 food.')
    })
})

describe('R-3.9 Improve', () => {
    async function ruling(kind: 'town' | 'farm' | 'outpost', extra?: Parameters<typeof table>[1]) {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(['improve', 'tax'], (state, context) => {
            spaceId = emptySpace(state, kind)
            placeMarker(state, context.seat, spaceId)
            state.recomputeRanks()
            extra?.(state, context)
        })
        return { ...turn, spaceId }
    }

    it('S15 to a feudum: the tab, the popup of feudum discs; the pick sends, its tile revealed', async () => {
        const turn = await ruling('town', (state, { seat }) => {
            giveSeal(state, seat)
        })
        const { session, spaceId } = turn
        pickCard(session, 'improve')
        const target = spaceTarget(spaceId)
        expect(chipLabels(session, target)).toEqual(['town to feudum · 1 seal'])
        expect(chipOf(session.boardOffer, target)?.tone).toBe('cost-tab')
        expect(chipOf(session.boardOffer, target)?.art).toEqual([
            { kind: 'seal' },
            { kind: 'step' },
            { kind: 'disc', location: 'feudum' }
        ])

        await pressTarget(session, target)
        expect(session.turn.flow?.popup?.anchor).toBe(target)
        expect(session.turn.flow?.popup?.cost).toEqual([{ kind: 'seal', count: 1 }])
        expect(rowLabelled(session.turn.flow?.popup?.choices, 'Monk feudum').art).toEqual({
            kind: 'disc',
            location: 'feudum',
            guild: 'monk'
        })
        await pressPopup(session, 'Monk feudum')
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Improve,
            spaceId,
            feudumGuild: 'monk'
        })
        expect(session.undoableAction).toBeUndefined()
    })

    it('R-3.9.1 the tray holds no line: the tab on each space says its step', async () => {
        const { session } = await ruling('town', (state, { seat }) => {
            giveSeal(state, seat)
        })
        pickCard(session, 'improve')
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turnPanel?.primary).toBeUndefined()
    })

    it('R-3.9-H1 farm to town: the tab draws an iron and the town; the popup shows each town disc with its back', async () => {
        const turn = await ruling('farm', (state, { seat }) => {
            giveGood(state, seat, 'iron')
        })
        const { session, spaceId } = turn
        pickCard(session, 'improve')
        const target = spaceTarget(spaceId)
        expect(chipLabels(session, target)).toEqual(['farm to town · 1 iron'])
        expect(chipOf(session.boardOffer, target)?.art).toEqual([
            { kind: 'good', good: 'iron' },
            { kind: 'step' },
            { kind: 'disc', location: 'town' }
        ])

        await pressTarget(session, target)
        const popup = session.turn.flow?.popup
        expect(popup?.heading).toBeUndefined()
        expect(popup?.pictures).toBe(true)
        expect(popup?.cost).toEqual([{ kind: 'good', good: 'iron', count: 1 }])
        expect(popup?.choices.map(({ label, art }) => ({ label, art }))).toEqual([
            {
                label: 'Town disc, back: farm',
                art: { kind: 'disc', location: 'town', back: 'farm' }
            },
            {
                label: 'Town disc, back: outpost',
                art: { kind: 'disc', location: 'town', back: 'outpost' }
            }
        ])
        await pressPopup(session, 'Town disc, back: outpost')
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Improve, spaceId })
    })

    it('S16 epoch I, the top tile later: no stack lights, the pick sends, and Undo is offered', async () => {
        const turn = await ruling('town', (state, { seat }) => {
            giveSeal(state, seat)
            for (const stack of Object.values(state.regionStacks)) {
                stack.reverse()
            }
        })
        const { session, spaceId } = turn
        pickCard(session, 'improve')
        expect(chipLabels(session, spaceTarget(spaceId))).toEqual(['town to feudum · 1 seal'])

        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turn.flow?.picks.some(({ target }) => target.startsWith('stack:'))).toBe(
            false
        )
        await pressPopup(session, 'Monk feudum')
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Improve, spaceId })
        expect(session.undoableAction).toBeDefined()
    })

    it('S16 epoch III, the top tile IV: stacks with an earlier tile light with a 0 badge; the press sends', async () => {
        const turn = await ruling('town', (state, { seat }) => {
            giveSeal(state, seat)
            state.epoch = 'track.epoch.iii'
            reverseHomeStack(state, seat)
        })
        const { session, spaceId } = turn
        pickCard(session, 'improve')
        await pressTarget(session, spaceTarget(spaceId))
        await pressPopup(session, 'Monk feudum')
        expect(session.turn.flow?.line).toBeUndefined()
        const picks = session.turn.flow?.picks
        assertExists(picks, 'The Monk opens the tile pick')
        const [stackPick] = picks
        expect(stackPick.target.startsWith('stack:')).toBe(true)
        expect(stackPick.notes).toEqual([
            { kind: 'gain', label: 'no vp', costTab: true, art: [{ kind: 'badge', count: 0 }] }
        ])
        expect(session.turnPanel?.primary).toBeUndefined()

        await pressTarget(session, stackPick.target)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Improve,
            fallbackRegion: stackPick.target.replace('stack:', '')
        })
        expect(session.undoableAction).toBeUndefined()
    })

    it('R-3.9.1 reselecting the space clears the guild it opened', async () => {
        const { session, spaceId } = await ruling('town', (state, { seat }) => {
            giveSeal(state, seat)
            state.epoch = 'track.epoch.iii'
            reverseHomeStack(state, seat)
        })
        pickCard(session, 'improve')
        await pressTarget(session, spaceTarget(spaceId))
        await pressPopup(session, 'Monk feudum')
        expect(session.turn.value('guild')).toBe('monk')
        await session.undo()
        expect(session.turn.value('guild')).toBeUndefined()
        expect(session.turn.value('space')).toBe(spaceId)
    })

    it('R-4.3-H3 short of a good a tile could bring: the place is lit, its press sends nothing, and the tile glows', async () => {
        const turn = await ruling('outpost', (state, { seat }) => {
            returnGoods(state, seat)
            giveTile(state, seat)
        })
        const { session, spaceId } = turn
        pickCard(session, 'improve')
        expect(session.turnPanel?.fact).toBeUndefined()
        expect(session.turnPanel?.flow?.picks.map(({ target }) => target)).toEqual([
            spaceTarget(spaceId)
        ])
        await pressTarget(session, spaceTarget(spaceId))
        expect(sentBy(turn)).toBeUndefined()
        expect(tilesGlowing(session)).toHaveLength(1)
    })

    it('R-4.3-H3 short of a good and holding no tile: Forfeit and the reason, with no how-to', async () => {
        const turn = await ruling('outpost', (state, { seat }) => returnGoods(state, seat))
        pickCard(turn.session, 'improve')
        expect(turn.session.turnPanel?.fact).toBe('Improving an outpost to a farm needs a wood.')
        expect(turn.session.turnPanel?.modes).toEqual([])
    })
})

describe('R-3.9.3 TendLandscape', () => {
    async function asSerf(tiles: number) {
        let spaceId: SpaceId = 'space.desert.1'
        let held: TileId[] = []
        const turn = await table(['improve', 'tax'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            placeMarker(state, other, spaceId)
            placeMarker(state, seat, spaceId)
            state.recomputeRanks()
            giveGood(state, seat, 'wood')
            held = Array.from({ length: tiles }, () => giveTile(state, seat))
        })
        return { ...turn, spaceId, held }
    }

    it('S17 the serf space, then its popup of tiles; the Collect chip sends', async () => {
        const turn = await asSerf(2)
        const { session, spaceId, held } = turn
        pickCard(session, 'improve')
        expect(session.turn.mode).toBe(ActionType.TendLandscape)
        expect(session.turn.flow?.rows).toEqual([])
        expect(session.turn.flow?.picks.map(({ target }) => target)).toEqual([spaceTarget(spaceId)])
        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turn.flow?.popup?.cost).toEqual([{ kind: 'good', good: 'wood', count: 1 }])
        expect(session.turn.flow?.popup?.choices).toHaveLength(2)
        const second = session.turn.flow?.popup?.choices.find(({ label }) =>
            label.endsWith(`${tileName(held[1])} tile`)
        )
        assertExists(second, 'The popup offers the second tile')
        await session.pressTurnChoice(second)
        flushSync()
        expect(session.turn.flow?.popup).toBeUndefined()
        expect(chipLabels(session, spaceTarget(spaceId))[0]).toMatch(
            /^Collect \d+ .* · 1 to the ruler$/
        )
        await pressTarget(session, spaceTarget(spaceId))
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.TendLandscape,
            tileId: held[1],
            spaceId,
            collect: true
        })
    })

    it('a lone tile stays a press: the popup offers it, and the cross after it sends', async () => {
        const turn = await asSerf(1)
        const { session, spaceId, held } = turn
        pickCard(session, 'improve')
        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turn.entry('tile')).toBeUndefined()
        expect(session.turn.flow?.popup?.choices).toHaveLength(1)
        const [tile] = session.turn.flow?.popup?.choices ?? []
        assertExists(tile, 'The lone tile is offered')
        await session.pressTurnChoice(tile)
        flushSync()
        expect(session.turn.entry('tile')).toEqual({ value: held[0], source: 'manual' })
        expect(session.turnPanel?.primary).toBeUndefined()
        await session.declineBoardTarget(spaceTarget(spaceId))
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.TendLandscape,
            tileId: held[0],
            spaceId,
            collect: false
        })
    })

    it('R-4.3-H3 short of the wood, with a tile, the special is not drawn', async () => {
        const turn = await table(['improve', 'tax'], (state, { seat }) => {
            const spaceId = emptySpace(state, 'town')
            placeMarker(state, seat, spaceId)
            state.recomputeRanks()
            giveSeal(state, seat)
            returnGoods(state, seat)
            giveTile(state, seat)
        })
        pickCard(turn.session, 'improve')
        expect(turn.session.turn.mode).toBe(ActionType.Improve)
        expect(
            turn.session.turn.flow?.picks.some(({ notes }) =>
                (notes ?? []).some(({ label }) => label.endsWith('· 1 wood'))
            )
        ).toBe(false)
    })
})

describe('R-3.10 Explore, R-3.12 Tax, R-3.14.1 Defend: one press', () => {
    it('S18 the card press draws at once, with no primary and no confirm; no Undo after', async () => {
        const turn = await table(['explore', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'outpost'))
            buildFeudum(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
        })
        const { session, seat } = turn
        const { drawCount } = exploreOffer(session.gameState, seat) ?? { drawCount: 0 }
        expect(drawCount).toBe(3)
        await session.playFromHand('explore')
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Explore, revealsInfo: true })
        expect(session.gameState.machineState).toBe(MachineState.KeepingWrits)
        expect(session.undoableAction).toBeUndefined()
        expect(session.writFan?.writs).toHaveLength(3)
    })

    it('S24 Defend in turn: the card press plays it, with no Forfeit offered', async () => {
        const turn = await table(['defend', 'tax'])
        const { session } = turn
        pickCard(session, 'defend')
        expect(session.turn.sendsNow).toBeDefined()
        expect(session.turnPanel?.primary).toBeUndefined()
        expect(session.turnPanel?.forfeit).toBeUndefined()
    })

    it('S24 with no second card on offer, the hand press plays Defend at once', async () => {
        const turn = await table(['defend', 'tax'])
        await turn.session.playTurnCard('defend')
        await turn.session.waitForVisibleTransitionSettled()
        const sent = sentBy(turn)
        expect(sent).toMatchObject({ type: ActionType.PlayDefend })
        expect(sent).not.toHaveProperty('secondCard')
    })

    it('S24 R-3.3 two cards declared on the pouch: Defend waits raised, and the second card sends it with the declaration', async () => {
        const turn = await table(['defend', 'tax', 'guild'], undefined, { pouchGood: 'sulfur' })
        const { session } = turn
        session.pressTwoCards()
        await session.playFromHand('defend')
        flushSync()
        expect(host?.sent.size).toBe(0)
        expect(session.turnPanel?.raised).toBe('defend')
        expect(session.turn.card).toBeUndefined()

        await session.playFromHand('guild')
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.PlayDefend, secondCard: true })
        expect(session.turnPanel?.slot).toEqual(['defend', 'guild'])
    })

    it('S24 R-3.3 with a pouch sulfur and no declaration, the press plays Defend alone at once', async () => {
        const turn = await table(['defend', 'tax'], undefined, { pouchGood: 'sulfur' })
        const { session } = turn
        await session.playFromHand('defend')
        await session.waitForVisibleTransitionSettled()
        const sent = sentBy(turn)
        expect(sent).toMatchObject({ type: ActionType.PlayDefend })
        expect(sent).not.toHaveProperty('secondCard')
    })

    it('S24 a lone Defend, picked for the seat, still waits for its press; no Forfeit', async () => {
        const turn = await table(['defend'])
        const { session } = turn
        expect(session.turn.card).toBe('defend')
        expect(session.turn.sendsNow).toBeUndefined()
        expect(session.turnPanel?.primary).toEqual({
            label: 'Play Defend · +1 vp',
            enabled: true,
            ready: true
        })
        expect(session.turnPanel?.forfeit).toBeUndefined()
        await session.sendTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.PlayDefend })
    })

    it('R-3.2 another card still offers Forfeit', async () => {
        const turn = await table(['tax', 'defend'])
        const { session } = turn
        pickCard(session, 'tax')
        expect(session.turnPanel?.forfeit).toBe('Forfeit')
    })
})

describe('R-3.11 Harvest', () => {
    async function ruledFarm(extra?: Parameters<typeof table>[1]) {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(['harvest', 'tax'], (state, context) => {
            spaceId = emptySpace(state, 'farm')
            placeMarker(state, context.seat, spaceId)
            noFarmer(state, context.seat)
            extra?.(state, context)
        })
        return { ...turn, spaceId }
    }

    it('S20 favours: the farm press opens two rows, the beads named on the second; its press sends', async () => {
        const turn = await ruledFarm((state, { seat }) => {
            giveBead(state, seat)
            giveBead(state, seat)
        })
        const { session, spaceId } = turn
        pickCard(session, 'harvest')
        expect(chipLabels(session, spaceTarget(spaceId))[0]).toMatch(/^Harvest \d+$/)
        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turn.flow?.popup?.rows).toBe(true)
        expect(session.turn.flow?.popup?.choices.map(({ art }) => art?.kind)).toEqual([
            'harvest',
            'harvest'
        ])
        rowLabelled(
            session.turn.flow?.popup?.choices,
            /^Favours: \d+ onto the farm, \d+ to you, beads turn to seals$/
        )
        expect(host?.sent.size).toBe(0)
        await pressPopup(session, /^Favours/)
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Harvest, mode: 'favours', spaceId })
        expect(session.undoableAction).toBeUndefined()
    })

    it('S21 with a Farmer pawn: the farm press sends the inspect; no Undo of the Harvest', async () => {
        const turn = await ruledFarm((state, { seat }) => {
            state.getPlayerState(seat).pawns[0].character = 'farmer'
            state.recomputeRanks()
        })
        const { session, spaceId } = turn
        pickCard(session, 'harvest')
        await pressTarget(session, spaceTarget(spaceId))
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Harvest, mode: 'inspect' })
        expect(session.undoableAction).toBeUndefined()
    })

    it('S20 a plain harvest names the farm and its total', async () => {
        const turn = await ruledFarm()
        const { session, spaceId } = turn
        pickCard(session, 'harvest')
        await pressTarget(session, spaceTarget(spaceId))
        rowLabelled(session.turn.flow?.popup?.choices, /^Harvest \d+ onto the farm$/)
        await pressPopup(session, /^Harvest \d+ onto the farm$/)
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Harvest, mode: 'plain', spaceId })
    })
})

describe('R-3.13 Conquer and Starve', () => {
    async function facing(otherCards: ActionCardKind[], played = false) {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'knight', spaceId)
                addPawn(state, other, 'knight', spaceId)
                state.recomputeRanks()
                if (played) {
                    state.getPlayerState(other).played.push({ kind: 'defend', use: 'regular' })
                }
            },
            { otherCards }
        )
        return { ...turn, spaceId }
    }

    function otherPawn(turn: TurnTable, spaceId: SpaceId): BoardTarget {
        const n = arranged(
            turn.host,
            (state) =>
                state.getPlayerState(turn.other).pawns.find(({ spaceId: on }) => on === spaceId)?.n
        )
        if (!n) {
            throw new Error('The other seat has a pawn there')
        }
        return pawnTarget(turn.other, n)
    }

    const actionsOf = (turn: TurnTable) => turn.host.actions.length

    it('S32, R-X.2 asks: the tab; a press stages the target, the sword sends, and Undo is offered until the answer', async () => {
        const turn = await facing(['tax', 'guild'])
        const { session, spaceId, other } = turn
        const target = otherPawn(turn, spaceId)
        pickCard(session, 'conquer')
        expect(chipLabels(session, target)[0]).toMatch(
            /^Conquer .+'s \w+: attack \d+ against defence \d+$/
        )
        expect(chipOf(session.boardOffer, target)?.tone).toBe('tab')
        expect(session.turn.flow?.line).toBeUndefined()
        expect(session.turn.flow?.spoken).toBe('Choose a place.')
        const before = actionsOf(turn)
        await pressTarget(session, target)
        expect(actionsOf(turn)).toBe(before)
        expect(session.boardOffer.targets.get(target)?.role).toBe('picked')
        expect(chipOf(session.boardOffer, target)).toBeUndefined()
        expect(session.boardFight?.send).toMatchObject({ label: 'Conquer', broken: false })
        expect(session.turnPanel?.forfeit).toBe('Forfeit')
        await session.sendFight()
        await session.waitForVisibleTransitionSettled()
        expect(turn.host.actions.slice(before).map(({ type }) => type)).toEqual([
            ActionType.Conquer
        ])
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Conquer,
            spaceId,
            target: { kind: 'pawn', playerId: other }
        })
        expect(sentBy(turn)?.revealsInfo).toBeFalsy()
        expect(session.gameState.machineState).toBe(MachineState.AwaitingDefence)
        expect(session.undoableAction).toBeDefined()
    })

    it('S35 no ask: a lone target still takes two presses; the sword sends, and Undo is offered', async () => {
        const turn = await facing(['tax', 'guild'], true)
        const { session, spaceId } = turn
        pickCard(session, 'conquer')
        const before = actionsOf(turn)
        await pressTarget(session, otherPawn(turn, spaceId))
        expect(actionsOf(turn)).toBe(before)
        await session.sendFight()
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Conquer, spaceId })
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
        expect(session.undoableAction).toBeDefined()
    })

    it('R-3.13.1 Undo before the send takes back the staged target and no Action', async () => {
        const turn = await facing(['tax', 'guild'])
        const { session, spaceId } = turn
        const target = otherPawn(turn, spaceId)
        pickCard(session, 'conquer')
        const before = actionsOf(turn)
        await pressTarget(session, target)
        await session.undo()
        flushSync()
        expect(actionsOf(turn)).toBe(before)
        expect(session.boardOffer.targets.get(target)?.role).toBe('lit')
        expect(session.boardFight).toBeUndefined()
        expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
    })

    it("R-3.13.1 another target's press moves the stage to it; still one Action on the send", async () => {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(['conquer', 'tax', 'move'], (state, { seat, other }) => {
            spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'knight', spaceId)
            addPawn(state, other, 'knight', spaceId)
            addPawn(state, other, 'farmer', spaceId)
            state.recomputeRanks()
        })
        const { session, other } = turn
        const [first, second] = arranged(turn.host, (state) =>
            state
                .getPlayerState(other)
                .pawns.filter((pawn) => pawn.spaceId === spaceId)
                .map((pawn) => pawnTarget(other, pawn.n))
        )
        assertExists(first, 'A knight to attack')
        assertExists(second, 'A farmer to attack')
        pickCard(session, 'conquer')
        const before = actionsOf(turn)
        await pressTarget(session, first)
        await pressTarget(session, second)
        expect(session.boardOffer.targets.get(second)?.role).toBe('picked')
        expect(session.boardOffer.targets.get(first)?.role).toBe('lit')
        expect(session.boardFight?.tally.target).toBe(second)
        expect(actionsOf(turn)).toBe(before)
        await session.sendFight()
        expect(turn.host.actions.slice(before).map(({ type }) => type)).toEqual([
            ActionType.Conquer
        ])
    })

    async function starving(otherCards: ActionCardKind[], played = false, knight = false) {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(
            ['conquer', 'tax', 'move'],
            (state, { seat, other }) => {
                spaceId = emptySpace(state, 'outpost')
                addPawn(state, seat, 'noble', spaceId)
                if (knight) {
                    addPawn(state, other, 'knight', spaceId)
                }
                placeMarker(state, seat, spaceId)
                placeMarker(state, other, spaceId)
                state.recomputeRanks()
                returnGoods(state, other)
                giveGood(state, other, 'food')
                if (played) {
                    state.getPlayerState(other).played.push({ kind: 'defend', use: 'regular' })
                }
            },
            { otherCards }
        )
        return { ...turn, spaceId }
    }

    it('S38, R-X.2 starve that asks: the dashed tab; a press stages it, the Noble chip sends, and Undo is offered until the answer', async () => {
        const turn = await starving(['defend', 'tax'])
        const { session, spaceId, other } = turn
        const target = markerTarget(spaceId, other, 'serf')
        pickCard(session, 'conquer')
        expect(session.turnPanel?.modes.map(({ label }) => label)).toEqual(['Conquer'])
        expect(chipLabels(session, target)).toEqual(['Starve the People'])
        expect(session.boardOffer.targets.get(target)).toMatchObject({ dashed: true })
        const before = actionsOf(turn)
        await pressTarget(session, target)
        expect(actionsOf(turn)).toBe(before)
        expect(session.starveSend?.target).toBe(target)
        expect(session.boardFight).toBeUndefined()
        await session.sendStarve()
        await session.waitForVisibleTransitionSettled()
        expect(turn.host.actions.slice(before).map(({ type }) => type)).toEqual([
            ActionType.StarveThePeople
        ])
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.StarveThePeople,
            spaceId,
            targetPlayerId: other,
            role: 'serf'
        })
        expect(session.gameState.machineState).toBe(MachineState.AwaitingImmunity)
        expect(session.undoableAction).toBeDefined()
    })

    it('R-3.14-H1 a starve that cannot be answered: the Noble chip sends', async () => {
        const turn = await starving(['tax', 'guild'], true)
        const { session, spaceId, other } = turn
        const target = markerTarget(spaceId, other, 'serf')
        pickCard(session, 'conquer')
        await pressTarget(session, target)
        await session.sendStarve()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.StarveThePeople })
    })

    it('R-3.13 both kinds lit at once: the staged target decides the Action; the own marker is never lit', async () => {
        const turn = await starving(['tax', 'guild'], true, true)
        const { session, spaceId, other, seat } = turn
        const serf = markerTarget(spaceId, other, 'serf')
        const knight = otherPawn(turn, spaceId)
        pickCard(session, 'conquer')
        expect(session.boardOffer.targets.get(serf)?.role).toBe('lit')
        expect(session.boardOffer.targets.get(knight)?.role).toBe('lit')
        expect(
            session.boardOffer.targets.get(markerTarget(spaceId, seat, 'subject'))?.role
        ).not.toBe('lit')
        await pressTarget(session, serf)
        expect(session.starveSend?.target).toBe(serf)
        expect(session.starveSend?.chip).toMatchObject({
            art: [{ kind: 'pawn', character: 'noble' }, { kind: 'starved' }]
        })
        await pressTarget(session, knight)
        expect(session.starveSend).toBeUndefined()
        expect(session.boardFight?.tally.target).toBe(knight)
        const before = actionsOf(turn)
        await session.sendFight()
        expect(turn.host.actions.slice(before).map(({ type }) => type)).toEqual([
            ActionType.Conquer
        ])
    })
})

describe('R-3.15 Repeat and Déjà Vu', () => {
    async function afterMoveAndExplore(extra?: Parameters<typeof table>[1]) {
        return table(['repeat', 'tax'], (state, context) => {
            state
                .getPlayerState(context.seat)
                .played.push(
                    { kind: 'move', use: 'regular' },
                    { kind: 'explore', use: 'regular' },
                    { kind: 'conquer', use: 'forfeited' }
                )
            ruleOutpost(state, context.seat)
            extra?.(state, context)
        })
    }

    it("S23 with Repeat in the slot the hand's place holds the round's cards in play order: x2 and Déjà Vu lit, Conquer dark", async () => {
        const { session } = await afterMoveAndExplore()
        await session.playFromHand('repeat')
        flushSync()
        const hand = session.bottomHand
        assertExists(hand?.replaying, 'Repeat shows the cards played this round')
        expect(hand.cards.map(({ kind }) => kind)).toEqual(['move', 'explore', 'conquer'])
        expect(hand.replaying.lit).toEqual(['move', 'explore'])
        expect(hand.replaying.dejaVu).toEqual(['explore'])
        expect(session.turnPanel?.slot).toEqual(['repeat'])
        expect(session.playedControls?.forfeit).toBe('Forfeit')
        expect(session.turn.entry('replay')).toBeUndefined()
    })

    it('S23 the tray holds no replay rows and no Déjà Vu note', async () => {
        const { session } = await afterMoveAndExplore()
        await session.playFromHand('repeat')
        flushSync()
        expect(session.turnPanel).not.toHaveProperty('replays')
    })

    it('S23 a lit x2 card picks the replay: it stands beside Repeat, its stages follow with the repeat', async () => {
        const turn = await afterMoveAndExplore()
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('move')
        flushSync()
        expect(session.bottomHand).toBeUndefined()
        expect(session.turnPanel?.slot).toEqual(['repeat', 'move'])
        expect(session.turn.mode).toBe(ActionType.Move)
        expect(session.turn.cardInput).toEqual({ asRepeat: 'repeat' })
        expect(sentBy(turn)).toBeUndefined()

        await session.undo()
        flushSync()
        expect(session.turnPanel?.slot).toEqual(['repeat'])
        expect(session.bottomHand?.replaying?.lit).toEqual(['move', 'explore'])
    })

    it('S23 a dark card is no press', async () => {
        const turn = await afterMoveAndExplore()
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('conquer')
        flushSync()
        expect(session.turn.entry('replay')).toBeUndefined()
        expect(sentBy(turn)).toBeUndefined()
    })

    it('S23 Déjà Vu: the card stands in the slot with its chip and cross, opening nothing, sending nothing', async () => {
        const turn = await afterMoveAndExplore()
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('explore')
        flushSync()
        expect(session.turnPanel?.slot).toEqual(['repeat', 'explore'])
        expect(session.playedControls?.dejaVu).toEqual({ label: 'Déjà Vu · 1 saltpeter' })
        expect(session.turn.mode).toBeUndefined()
        expect(sentBy(turn)).toBeUndefined()
    })

    it("S23 Déjà Vu's cross puts the card back in the fan", async () => {
        const turn = await afterMoveAndExplore()
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('explore')
        flushSync()
        session.declineDejaVu()
        flushSync()
        expect(session.turnPanel?.slot).toEqual(['repeat'])
        expect(session.bottomHand?.replaying?.lit).toEqual(['move', 'explore'])
        expect(sentBy(turn)).toBeUndefined()
    })

    it("S23 Explore by Déjà Vu: the chip's press sends the one Action, the deal", async () => {
        const turn = await afterMoveAndExplore()
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('explore')
        flushSync()
        await session.payDejaVu()
        await session.waitForVisibleTransitionSettled()
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ type: ActionType.Explore, asRepeat: 'deja-vu' })
        ])
    })

    it('S23 Migrate by Déjà Vu: the chip stages the payment, the card picks follow, the last press sends', async () => {
        const turn = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'migrate', use: 'regular' })
        })
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('migrate')
        flushSync()
        expect(session.turn.mode).toBeUndefined()
        await session.payDejaVu()
        flushSync()
        expect(sentBy(turn)).toBeUndefined()
        expect(session.turn.mode).toBe(ActionType.Migrate)
        expect(session.playedControls?.dejaVu).toBeUndefined()
        expect(session.turn.cardInput).toEqual({ asRepeat: 'deja-vu' })
        await session.pressTurnTarget(firstPick(session))
        await session.pressTurnChoice(firstPopup(session))
        await session.waitForVisibleTransitionSettled()
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ type: ActionType.Migrate, asRepeat: 'deja-vu' })
        ])
    })

    it('R-3.15.2, R-4.3-H3 Migrate by Déjà Vu, its saltpeter from a tile: a pawn on the board may go off', async () => {
        const turn = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'migrate', use: 'regular' })
            returnGoods(state, seat)
            giveTile(state, seat)
        })
        const { session, seat } = turn
        const { pawns, regionTiles } = session.gameState.getPlayerState(seat)
        const standing = pawns.find(({ spaceId }) => spaceId)
        assertExists(standing, 'A pawn stands on the board')
        const pawn = pawnTarget(seat, standing.n)
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('migrate')
        flushSync()
        await session.payDejaVu()
        flushSync()
        await pressTile(session, regionTiles[0])
        expect(roleOf(session.boardOffer, pawn)).toBe('lit')
        await pressTarget(session, pawn)
        if (allSentBy(turn).length === 0) {
            await pressTarget(session, pawn)
        }
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({
                type: ActionType.Migrate,
                pawn: standing.n,
                onto: 'off',
                asRepeat: 'deja-vu',
                wildTiles: [{ tileId: regionTiles[0], good: 'saltpeter' }]
            })
        ])
    })

    it('S23 Tax by Déjà Vu with no Reinforcements: the chip is the press that sends the one Tax', async () => {
        const turn = await table(['repeat', 'move'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'tax', use: 'regular' })
            ruleTown(state, seat)
            state.recomputeRanks()
        })
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        expect(session.bottomHand?.replaying?.dejaVu).toEqual(['tax'])
        await session.replayFromHand('tax')
        flushSync()
        expect(sentBy(turn)).toBeUndefined()
        await session.payDejaVu()
        await session.waitForVisibleTransitionSettled()
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ type: ActionType.Tax, asRepeat: 'deja-vu' })
        ])
    })

    it("S23 Tax by Déjà Vu with a Knight: the chip stages the payment, the Knight's chip sends the one Tax", async () => {
        const turn = await table(['repeat', 'move'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'tax', use: 'regular' })
            addPawn(state, seat, 'knight', ruleTown(state, seat))
            state.recomputeRanks()
        })
        const { session, seat } = turn
        await session.playFromHand('repeat')
        flushSync()
        await session.replayFromHand('tax')
        flushSync()
        await session.payDejaVu()
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toBeUndefined()
        expect(session.turn.mode).toBe(ActionType.Tax)
        expect(session.playedControls?.dejaVu).toBeUndefined()
        const knight = session.gameState
            .getPlayerState(seat)
            .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)
        assertExists(knight, 'A Knight pawn stands on the board')
        const target = pawnTarget(seat, knight.n)
        expect(roleOf(session.boardOffer, target)).toBe('lit')
        expect(chipOf(session.boardOffer, target)?.art).toEqual([{ kind: 'marker', count: 1 }])
        await pressTarget(session, target)
        await session.waitForVisibleTransitionSettled()
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ type: ActionType.Tax, asRepeat: 'deja-vu', collect: true })
        ])
    })

    it('R-4.3-H3 no saltpeter and a tile: the Déjà Vu card is lit, its chip rings the saltpeter, and its press sends nothing', async () => {
        const turn = await afterMoveAndExplore((state, { seat }) => {
            returnGoods(state, seat)
            giveTile(state, seat)
        })
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        expect(session.bottomHand?.replaying?.lit).toEqual(['move', 'explore'])
        await session.replayFromHand('explore')
        flushSync()
        expect(session.playedControls?.dejaVu).toEqual({
            label: 'Déjà Vu · 1 saltpeter, short',
            short: true
        })
        await session.payDejaVu()
        await session.waitForVisibleTransitionSettled()
        expect(tilesGlowing(session)).toHaveLength(1)
        expect(sentBy(turn)).toBeUndefined()
    })

    it('R-3.15-H1 a card forfeited this round is lit', async () => {
        const { session } = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'move', use: 'forfeited' })
        })
        await session.playFromHand('repeat')
        flushSync()
        expect(session.bottomHand?.replaying?.lit).toEqual(['move'])
    })

    it('R-3.15 nothing to replay: the card stands with its Forfeit chip alone and no words, sent as the Repeat itself', async () => {
        const turn = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'defend', use: 'regular' })
        })
        const { session } = turn
        await session.playFromHand('repeat')
        flushSync()
        expect(session.turnPanel?.forfeitOnly).toBe(true)
        expect(session.turnPanel?.fact).toBeUndefined()
        expect(session.playedControls).toEqual({ forfeit: 'Forfeit' })
        expect(session.bottomHand?.replaying?.lit).toEqual([])
        await session.forfeitTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(allSentBy(turn)).toEqual([
            expect.objectContaining({ type: ActionType.ForfeitCard, kind: 'repeat' })
        ])
    })

    it('a lone replay stands lit in the fan, not picked for the seat, and Undo takes Repeat back', async () => {
        const { session } = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'move', use: 'regular' })
        })
        await session.playFromHand('repeat')
        flushSync()
        expect(session.turn.entry('replay')).toBeUndefined()
        expect(session.bottomHand?.replaying?.lit).toEqual(['move'])
        await session.undo()
        expect(session.turn.card).toBeUndefined()
    })
})

interface FlowCase {
    readonly name: string
    readonly card: ActionCardKind
    readonly arrange: (state: HydratedFeudumGameState, turn: TurnTable) => void
    readonly reach: (session: FeudumGameSession) => Promise<void>
    readonly stages: readonly (keyof TurnDraftValues)[]
}

const FlowCases: readonly FlowCase[] = [
    {
        name: 'Migrate (R-3.6)',
        card: 'migrate',
        // R-4.4-H1
        arrange: (state, { seat }) => {
            returnGoods(state, seat)
            giveTile(state, seat)
            giveTile(state, seat)
        },
        reach: async (session) => {
            await session.pressTurnTarget(firstPick(session))
            await pressTile(session, tilesGlowing(session)[0])
        },
        stages: ['space', 'cover']
    },
    {
        name: 'Improve (R-3.9)',
        card: 'improve',
        arrange: (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'town'))
            state.recomputeRanks()
            giveSeal(state, seat)
        },
        reach: async (session) => {
            await session.pressTurnTarget(firstPick(session))
        },
        stages: ['space']
    },
    {
        name: 'TendLandscape (R-3.9.3)',
        card: 'improve',
        arrange: (state, { seat, other }) => {
            const spaceId = emptySpace(state, 'outpost')
            placeMarker(state, other, spaceId)
            placeMarker(state, seat, spaceId)
            state.recomputeRanks()
            giveGood(state, seat, 'wood')
            giveTile(state, seat)
            giveTile(state, seat)
        },
        reach: async (session) => {
            await session.pressTurnTarget(firstPick(session))
            await session.pressTurnChoice(firstPopup(session))
        },
        stages: ['space', 'tile']
    },
    {
        name: 'Harvest (R-3.11)',
        card: 'harvest',
        arrange: (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'farm'))
            noFarmer(state, seat)
        },
        // R-X.2
        reach: async (session) => {
            await session.pressTurnTarget(firstPick(session))
        },
        stages: ['space']
    },
    {
        name: 'Conquer (R-3.13)',
        card: 'conquer',
        arrange: (state, { seat, other }) => {
            const spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'knight', spaceId)
            addPawn(state, other, 'knight', spaceId)
            state.recomputeRanks()
        },
        // R-3.13.1
        reach: async (session) => {
            await pressTarget(session, firstPick(session))
        },
        stages: ['target']
    },
    {
        name: 'Influence (R-3.8.3)',
        card: 'influence',
        arrange: (state, { seat, other }) => {
            const spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'merchant', spaceId)
            placeMarker(state, other, spaceId)
            state.recomputeRanks()
        },
        reach: async (session) => {
            await session.pressTurnTarget(firstPick(session))
        },
        stages: ['influence']
    },
    {
        name: 'StarveThePeople (R-3.13.2)',
        card: 'conquer',
        arrange: (state, { seat, other }) => {
            const spaceId = emptySpace(state, 'outpost')
            addPawn(state, seat, 'noble', spaceId)
            placeMarker(state, seat, spaceId)
            placeMarker(state, other, spaceId)
            state.recomputeRanks()
        },
        // R-3.13.2
        reach: async (session) => {
            await pressTarget(session, firstPick(session))
        },
        stages: ['target']
    },
    {
        name: 'Repeat (R-3.15)',
        card: 'repeat',
        arrange: (state, { seat }) => {
            state
                .getPlayerState(seat)
                .played.push(
                    { kind: 'move', use: 'regular' },
                    { kind: 'influence', use: 'regular' }
                )
            ruleOutpost(state, seat)
        },
        // Influence waits on its spaces.
        reach: async (session) => {
            await session.replayFromHand('influence')
        },
        stages: ['replay']
    },
    {
        name: 'Tax (R-3.12)',
        card: 'tax',
        arrange: (state, { seat }) => {
            ruleTown(state, seat)
        },
        reach: () => Promise.resolve(),
        stages: []
    },
    {
        name: 'Explore (R-3.10)',
        card: 'explore',
        arrange: (state, { seat }) => {
            ruleOutpost(state, seat)
        },
        reach: () => Promise.resolve(),
        stages: []
    }
]

describe.each(FlowCases)('TurnDraft minimum tests: $name', ({ card, arrange, reach, stages }) => {
    async function reached() {
        const turn = await table([card, 'guild', 'move'], (state, context) => {
            arrange(state, context)
        })
        const { session } = turn
        pickCard(session, card)
        await reach(session)
        flushSync()
        for (const stage of stages) {
            expect(session.turn.value(stage)).toBeDefined()
        }
        expect(host?.sent.size).toBe(0)
        return turn
    }

    it('setting an earlier stage clears every later one', async () => {
        const { session } = await reached()
        pickCard(session, 'guild')
        expect(session.turn.card).toBe('guild')
        for (const stage of stages) {
            expect(session.turn.value(stage)).toBeUndefined()
        }
    })

    it('Undo with a manual stage pops the highest and takes no Action back', async () => {
        const turn = await reached()
        const { session } = turn
        const actions = turn.host.actions.length
        for (let press = stages.length - 1; press >= 0; press -= 1) {
            expect(session.hasLocalSelection).toBe(true)
            await session.undo()
            expect(session.turn.value(stages[press])).toBeUndefined()
            if (press > 0) {
                expect(session.turn.value(stages[press - 1])).toBeDefined()
            }
        }
        await session.undo()
        expect(session.turn.card).toBeUndefined()
        expect(session.hasLocalSelection).toBe(false)
        expect(turn.host.actions.length).toBe(actions)
    })

    it('reselecting: the same card pressed again unpicks it and all it opened', async () => {
        const { session } = await reached()
        pickCard(session, card)
        expect(session.turn.card).toBeUndefined()
        for (const stage of stages) {
            expect(session.turn.value(stage)).toBeUndefined()
        }
    })
})

describe('TurnDraft minimum tests: the shared cases (R-X.2)', () => {
    it('Undo with only an auto stage falls through to the Action undo', async () => {
        const { session } = await table(['conquer'])
        expect(session.turn.entry('card')?.source).toBe('auto')
        expect(session.hasLocalSelection).toBe(false)
        expect(session.turn.localSelection.undo()).toBe(false)
    })

    it('Undo reaches the Action once the lone card is all that is left', async () => {
        const turn = await table(
            ['tax', 'conquer'],
            (state, { seat }) => {
                ruleTown(state, seat)
            },
            { pouchGood: 'sulfur' }
        )
        const { session, seat } = turn
        session.pressTwoCards()
        pickCard(session, 'tax')
        await session.sendTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(session.turn.entry('card')).toEqual({ value: 'conquer', source: 'auto' })
        expect(session.hasLocalSelection).toBe(false)

        await session.undo()
        await settled(session)
        expect(session.gameState.getPlayerState(seat).played).toEqual([])
        expect(session.turn.card).toBeUndefined()
    })

    it('R-3.11 a farm reselected moves the popup to it', async () => {
        let farms: SpaceId[] = []
        const { session } = await table(['harvest', 'guild'], (state, { seat }) => {
            farms = emptySpaces(state, 'farm').slice(0, 2)
            for (const spaceId of farms) {
                placeMarker(state, seat, spaceId)
            }
            noFarmer(state, seat)
        })
        pickCard(session, 'harvest')
        await pressTarget(session, spaceTarget(farms[0]))
        expect(session.turn.flow?.popup?.anchor).toBe(spaceTarget(farms[0]))
        await session.pressBoardTarget(spaceTarget(farms[0]))
        flushSync()
        expect(session.turn.flow?.popup).toBeUndefined()
        await pressTarget(session, spaceTarget(farms[1]))
        expect(session.turn.value('space')).toBe(farms[1])
        expect(session.turn.value('harvest')).toBeUndefined()
        expect(session.turn.flow?.popup?.anchor).toBe(spaceTarget(farms[1]))
    })

    it('a stage the order lacks throws', () => {
        const draft = new StagedDraft<TurnDraftValues>(
            TurnStageOrder.filter((stage) => stage !== 'cover')
        )
        expect(() => {
            draft.set('cover', [])
        }).toThrow(/does not exist in stage order/)
    })
})

describe("TurnDraft: the hand's last card, picked for the seat (contract: The played card's controls)", () => {
    function farmersOnOutposts(state: HydratedFeudumGameState, seat: string): SpaceId[] {
        const spaces = emptySpaces(state, 'outpost').slice(0, 2)
        for (const spaceId of spaces) {
            addPawn(state, seat, 'farmer', spaceId)
        }
        spendMarkers(state, seat, 1, spaces)
        return spaces
    }

    it('R-3.6 the last card, Migrate: a space, then a character, sends it; no tick', async () => {
        const turn = await table(['migrate'], (state, { seat }) => {
            giveGood(state, seat, 'food')
            state.getPlayerState(seat).pawns[0].character = 'alchemist'
            state.recomputeRanks()
        })
        const { session, seat } = turn
        expect(session.turn.entry('card')).toEqual({ value: 'migrate', source: 'auto' })
        const { pawnsOff, spaces, distantKinSpaces } = migrateOffers(session.gameState, seat)
        expect(spaces.length + distantKinSpaces.length).toBeGreaterThan(1)
        const [spaceId] = spaces

        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turnPanel?.primary).toBeUndefined()
        expect(host?.sent.size).toBe(0)

        await pressPopup(session, /^Monk, /)
        expect(sentBy(turn)).toMatchObject({
            type: ActionType.Migrate,
            pawn: pawnsOff[0],
            onto: { character: 'monk', spaceId }
        })
    })

    it('R-3.8 the last card, Influence: the space press sends it; no tick', async () => {
        let spaces: SpaceId[] = []
        const turn = await table(['influence'], (state, { seat }) => {
            spaces = farmersOnOutposts(state, seat)
        })
        const { session } = turn
        expect(session.turn.entry('card')).toEqual({ value: 'influence', source: 'auto' })
        expect(session.turnPanel?.primary).toBeUndefined()

        await pressTarget(session, spaceTarget(spaces[0]))
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Influence, spaceIds: [spaces[0]] })
    })

    it('R-3.3 the second of two cards keeps its tick: the space press does not send', async () => {
        let spaces: SpaceId[] = []
        const turn = await table(
            ['tax', 'influence', 'guild'],
            (state, { seat }) => {
                ruleTown(state, seat)
                spaces = farmersOnOutposts(state, seat)
            },
            { pouchGood: 'sulfur' }
        )
        const { session } = turn
        await playTwoCards(session, 'tax', 'influence')
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Tax, secondCard: true })
        expect(session.turn.entry('card')).toEqual({ value: 'influence', source: 'auto' })

        await pressTarget(session, spaceTarget(spaces[0]))
        expect(allSentBy(turn)).toHaveLength(1)
        expect(session.turnPanel?.primary?.enabled).toBe(true)
    })

    it('R-3.9.1 a lone feudum guild inside the last card is picked for the seat: the tick waits', async () => {
        let spaceId: SpaceId = 'space.desert.1'
        const turn = await table(['improve'], (state, { seat }) => {
            spaceId = ruleTown(state, seat)
            giveSeal(state, seat)
            for (const guild of GuildIds.filter((one) => one !== 'monk')) {
                let left = discChoices(state, 'feudum', guild)
                while (left.length > 0) {
                    const ids = left.map(({ discId }) => discId)
                    state.supply.discs = state.supply.discs.filter((id) => !ids.includes(id))
                    left = discChoices(state, 'feudum', guild)
                }
            }
        })
        const { session } = turn
        expect(session.turn.entry('card')).toEqual({ value: 'improve', source: 'auto' })
        await pressTarget(session, spaceTarget(spaceId))
        expect(session.turn.entry('guild')).toEqual({ value: 'monk', source: 'auto' })
        expect(session.turnPanel?.primary?.enabled).toBe(true)
        expect(host?.sent.size).toBe(0)
    })

    it('R-3.12 the last card, Tax, with nothing on the board to press: the tick sends it', async () => {
        const turn = await table(['tax'], (state, { seat }) => {
            ruleTown(state, seat)
        })
        const { session } = turn
        expect(session.turn.entry('card')).toEqual({ value: 'tax', source: 'auto' })
        expect(session.turn.sendsNow).toBeUndefined()
        expect(session.turnPanel?.primary?.enabled).toBe(true)
        await session.sendTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(sentBy(turn)).toMatchObject({ type: ActionType.Tax })
    })
})

describe('TurnDraft: stacked stages (R-1.1, R-4.4-H1)', () => {
    async function short() {
        let spaces: SpaceId[] = []
        const turn = await table(['influence', 'tax'], (state, { seat }) => {
            // R-1.1 Two markers for three spaces.
            spaces = emptySpaces(state, 'outpost').slice(0, 2)
            for (const spaceId of spaces) {
                addPawn(state, seat, 'farmer', spaceId)
            }
            spendMarkers(state, seat, 2, spaces)
        })
        pickCard(turn.session, 'influence')
        return { ...turn, spaces }
    }

    it('Undo pops the latest press and keeps the earlier ones', async () => {
        const { session, spaces } = await short()
        await pressTarget(session, spaceTarget(spaces[0]))
        await pressTarget(session, spaceTarget(spaces[0]))
        expect(session.turn.value('influence')).toEqual({ spaces: [] })
        await session.undo()
        expect(session.turn.value('influence')).toEqual({ spaces: [spaces[0]] })
        await session.undo()
        expect(session.turn.value('influence')).toBeUndefined()
        expect(session.turn.card).toBe('influence')
    })

    it('a push clears every later stage, and Undo pops an open later stage first', async () => {
        const { session, spaces } = await short()
        session.turn.set('mode', ActionType.Influence)
        session.turn.set('space', spaces[0])
        await session.turn.stack('influence', { spaces: [spaces[1]] })
        expect(session.turn.value('space')).toBeUndefined()
        expect(session.turn.value('mode')).toBe(ActionType.Influence)
        session.turn.set('space', spaces[1])
        await session.undo()
        expect(session.turn.value('space')).toBeUndefined()
        expect(session.turn.value('influence')).toEqual({ spaces: [spaces[1]] })
    })

    it('the keep rule: it ends with the displayed state, on every transition kind', async () => {
        const turn = await table(['tax', 'guild'], (state, { seat }) => {
            ruleTown(state, seat)
            giveTile(state, seat)
            giveTile(state, seat)
        })
        const { host: tableHost, seat, session } = turn
        const tiles = () => session.gameState.getPlayerState(seat).regionTiles
        pickCard(session, 'tax')
        const spend = () => ({ type: ActionType.SpendRegionTile, tileId: tiles()[0], good: 'food' })

        tableHost.sendUnheard(seat, spend())
        await tableHost.reconcile(seat)
        expect(session.turn.card).toBeUndefined()

        pickCard(session, 'tax')
        await tableHost.send(seat, spend())
        await settled(session)
        expect(session.turn.card).toBeUndefined()

        pickCard(session, 'tax')
        await session.forfeitTurnCard()
        await session.waitForVisibleTransitionSettled()
        expect(session.turn.card).toBeUndefined()
    })
})

describe('TurnDraft: who has it (R-X.1; contract: Coexistence and precedence)', () => {
    it('another seat has no panel, no draft, and no outline of a private choice', async () => {
        const turn = await table(['harvest', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
        })
        const watching = await turn.host.openSeat(turn.other)
        expect(watching.turnPanel).toBeUndefined()
        watching.pressTurnCard('harvest')
        expect(watching.turn.hasManual).toBe(false)
        expect(watching.boardOffer.targets.size).toBe(0)
        expect(watching.boardOffer.dimsRest).toBe(false)
    })

    it('History View shows no choices, a press does nothing, and it does not come back', async () => {
        const turn = await table(['harvest', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
        })
        const { session } = turn
        pickCard(session, 'harvest')
        expect(session.boardOffer.dimsRest).toBe(true)

        await session.history.goToPreviousAction()
        await settled(session)
        expect(session.turnPanel).toBeUndefined()
        expect(session.turn.selection).toEqual({})
        expect(session.boardOffer.dimsRest).toBe(false)
        session.pressTurnCard('harvest')
        await session.pressTurnTarget(stackTarget('desert'))
        await session.forfeitTurnCard()
        expect(host?.sent.size).toBe(0)

        session.history.goToEnd()
        await settled(session)
        expect(session.turn.card).toBeUndefined()
        expect(session.turnPanel?.cards.length).toBe(2)
    })

    it('a dimmed map element does nothing; a target the flow does not name, nothing', async () => {
        const { session } = await table(['harvest', 'tax'], (state, { seat }) => {
            placeMarker(state, seat, emptySpace(state, 'farm'))
            state.recomputeRanks()
        })
        pickCard(session, 'harvest')
        await session.pressTurnTarget(stackTarget('desert'))
        expect(session.turn.value('space')).toBeUndefined()
    })
})
