import { flushSync } from 'svelte'
import { showLocation } from '@tabletop/feudum/testing'
import {
    ActionType,
    Goods,
    returnGoodToHaversack,
    Spaces,
    type ActionCardKind,
    type Character,
    type Good,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abandonVessel, giveMonster, giveVessel, sellOut } from '@tabletop/feudum/testing'
import { primaryLabels } from '$lib/testing/actionPanelView.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { allSentBy, declineTarget, pickCard, pressTarget, undo } from '$lib/testing/sessionSteps.js'
import { atPlayingCards, type TurnTable } from '$lib/testing/turnTable.js'
import {
    chipOf,
    declinesOf,
    monsterTarget,
    pawnTarget,
    pilferTarget,
    roleOf,
    spaceTarget,
    wayTarget
} from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

/** R-1.4 The goods setup dealt go back, so a spec's pilfers are only those it arranges. */
function clearGoods(state: HydratedFeudumGameState) {
    for (const { id } of Spaces) {
        const { goods } = state.spaces[id]
        for (const good of Goods) {
            returnGoodToHaversack(state, good, goods[good])
            goods[good] = 0
        }
    }
}

async function table(
    cards: readonly ActionCardKind[],
    arrange?: (state: HydratedFeudumGameState, turn: TurnTable) => void
): Promise<TurnTable & { session: FeudumGameSession }> {
    const turn = await atPlayingCards(cards)
    host = turn.host
    turn.host.edit((state) => {
        clearGoods(state)
        arrange?.(state, turn)
        state.recomputeRanks()
    })
    return { ...turn, session: await turn.host.openSeat(turn.seat) }
}

/** R-3.7.1 */
function stand(
    state: HydratedFeudumGameState,
    playerId: string,
    ...pawns: readonly (SpaceId | readonly [SpaceId, Character])[]
): void {
    state.getPlayerState(playerId).pawns.forEach((pawn, index) => {
        const entry = pawns.at(index)
        if (index >= pawns.length || !entry) {
            delete pawn.spaceId
            delete pawn.character
            return
        }
        pawn.spaceId = typeof entry === 'string' ? entry : entry[0]
        pawn.character = typeof entry === 'string' ? 'farmer' : entry[1]
    })
}

/** R-1.4.4 */
function goodOn(state: HydratedFeudumGameState, spaceId: SpaceId, good: Good = 'iron') {
    showLocation(state, spaceId, 'outpost')
    state.supply.haversack[good] -= 1
    state.spaces[spaceId].goods[good] += 1
}

function moves(turn: TurnTable): number {
    return allSentBy(turn).filter(({ type }) => type === ActionType.Move).length
}

async function pressDone(session: FeudumGameSession) {
    await session.pressPlayedDone()
    flushSync()
}

async function pressPopup(session: FeudumGameSession, label: string) {
    const choice = session.boardPopup?.choices.find((each) => each.label === label)
    if (!choice) {
        throw new Error(`No popup choice ${label}`)
    }
    await session.pressPopupChoice(choice)
    flushSync()
}

function reachOf(session: FeudumGameSession, spaceId: SpaceId): number | undefined {
    return session.boardOffer.targets.get(spaceTarget(spaceId))?.reach
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const Inland: SpaceId = 'space.desert.3'
const RoadEnd: SpaceId = 'space.desert.1'
const Junction: SpaceId = 'space.desert.4'
const TwoOut: SpaceId = 'space.forest.3'
const ThreeOut: SpaceId = 'space.badlands.1'
const ThreeOutToo: SpaceId = 'space.forest.2'
const Elsewhere: SpaceId = 'space.island.4'
const StrandedAtSea: SpaceId = 'space.sea.3'

describe('R-3.7.1 Move leaves the tray: its choices stand on the board and the played card', () => {
    it('no Move line, rows or primary in the tray; pips, Forfeit, then Done on the card', async () => {
        const { session, seat } = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        pickCard(session, 'move')
        expect(session.turnPanel?.onCard).toBe(true)
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
        expect(primaryLabels(session.actionPanel)).toEqual([])
        expect(session.playedControls).toEqual({
            forfeit: 'Forfeit',
            steps: { allowance: 2, left: 2 }
        })
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
        expect(session.playedControls).toEqual({
            done: 'Done',
            steps: { allowance: 2, left: 1 }
        })
        await undo(session)
        expect(session.playedControls).toEqual({
            forfeit: 'Forfeit',
            steps: { allowance: 2, left: 2 }
        })
    })
})

describe('R-3.7.1 reach: one step bright, two and three fainter with their count', () => {
    async function threeSteps() {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere, 'space.island.3')
        })
        pickCard(turn.session, 'move')
        await pressTarget(turn.session, pawnTarget(turn.seat, 1))
        return turn
    }

    it('the picked piece lights every space it reaches in the steps left, each with its count', async () => {
        const { session } = await threeSteps()
        expect(reachOf(session, RoadEnd)).toBe(1)
        expect(reachOf(session, Junction)).toBe(1)
        expect(reachOf(session, TwoOut)).toBe(2)
        expect(reachOf(session, ThreeOut)).toBe(3)
        expect(reachOf(session, ThreeOutToo)).toBe(3)
        for (const spaceId of [RoadEnd, Junction, TwoOut, ThreeOut, ThreeOutToo]) {
            expect(roleOf(session.boardOffer, spaceTarget(spaceId))).toBe('lit')
        }
        expect(reachOf(session, Inland)).toBeUndefined()
        expect(session.boardOffer.reachRoutes).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ from: Inland, to: Junction, medium: 'road', far: false }),
                expect.objectContaining({ from: Junction, to: TwoOut, medium: 'road', far: true }),
                expect.objectContaining({ from: TwoOut, to: ThreeOut, medium: 'road', far: true })
            ])
        )
    })

    it('a far space stages each of its steps on one press; spending the last, it sends them', async () => {
        const turn = await threeSteps()
        await pressTarget(turn.session, spaceTarget(ThreeOut))
        await settled(turn.session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            steps: [{ to: Junction }, { to: TwoOut }, { to: ThreeOut }]
        })
    })

    it('with steps left after a far press, the reach shrinks to them', async () => {
        const turn = await threeSteps()
        const { session, seat } = turn
        await pressTarget(session, spaceTarget(TwoOut))
        expect(moves(turn)).toBe(0)
        expect(session.playedControls?.steps).toEqual({ allowance: 3, left: 1 })
        expect(reachOf(session, ThreeOut)).toBe(1)
        expect(reachOf(session, Inland)).toBeUndefined()
        expect(session.boardOffer.staged).toEqual([
            { target: pawnTarget(seat, 1), from: Inland, to: TwoOut }
        ])
        await undo(session)
        expect(session.move.value('steps')).toBeUndefined()
        expect(session.boardOffer.staged ?? []).toEqual([])
    })
})

describe('R-3.7.1 which press sends: the one that completes the Move', () => {
    it('Done sends when nothing is left after it: one Move', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, Elsewhere)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(moves(turn)).toBe(0)
        await pressDone(session)
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({
            type: ActionType.Move,
            steps: [{ to: RoadEnd }]
        })
    })

    it('the step that spends the last step sends, with nothing after it', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland)
        })
        const { session } = turn
        pickCard(session, 'move')
        expect(moves(turn)).toBe(0)
        expect(session.move.entry('piece')?.source).toBe('auto')
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(moves(turn)).toBe(1)
    })

    it('R-3.7-H3 with nothing able to move, a Move card offers only Forfeit: no tick, no zero-step send', async () => {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            // A pawn at sea with no vessel to leave by counts a step, and has no way to take it.
            stand(state, seat, StrandedAtSea)
        })
        const { session } = turn
        pickCard(session, 'move')
        expect(session.turn.entry('card')?.source).toBe('manual')
        expect(session.movePanel).toBeUndefined()
        expect(session.boardOffer.targets.size).toBe(0)
        expect(session.playedControls).toEqual({ forfeit: 'Forfeit' })
        expect(moves(turn)).toBe(0)
    })

    it('R-3.7-H3 with nothing able to move, a Repeat offers no Move replay, so no zero-step send', async () => {
        const turn = await table(['repeat', 'tax'], (state, { seat }) => {
            state.getPlayerState(seat).played.push({ kind: 'move', use: 'regular' })
            stand(state, seat, StrandedAtSea)
        })
        const { session } = turn
        pickCard(session, 'repeat')
        expect(session.turn.mode).toBeUndefined()
        expect(session.movePanel).toBeUndefined()
        expect(session.playedControls?.send).toBeUndefined()
        expect(session.playedControls?.forfeit).toBe('Forfeit')
    })

    it("a Move as the hand's last card, picked for the seat, is the seat's own: the last step sends", async () => {
        const turn = await table(['move'], (state, { seat }) => {
            stand(state, seat, Inland)
        })
        const { session } = turn
        expect(session.turn.entry('card')?.source).toBe('auto')
        expect(session.playedControls?.send).toBeUndefined()
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(session.playedControls?.send).toBeUndefined()
    })
})

describe('R-3.7.3 Godspeed: a chip and a cross beside each monk', () => {
    const MonkAt: SpaceId = 'space.desert.4'
    const MonkToo: SpaceId = 'space.forest.2'

    async function twoMonks(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland, [MonkAt, 'monk'], [MonkToo, 'monk'])
            arrange?.(state, seat)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        await pressTarget(session, pawnTarget(seat, 1))
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressDone(session)
        return turn
    }

    it('each monk is lit with its own chip, the word alone, and a cross', async () => {
        const { session, seat } = await twoMonks()
        for (const n of [2, 3] as const) {
            const monk = pawnTarget(seat, n)
            expect(roleOf(session.boardOffer, monk)).toBe('lit')
            expect(declinesOf(session.boardOffer, monk)).toBe(true)
            expect(chipOf(session.boardOffer, monk)).toMatchObject({
                label: 'Godspeed',
                art: [{ kind: 'word', word: 'Godspeed' }]
            })
        }
        expect(roleOf(session.boardOffer, spaceTarget(TwoOut))).not.toBe('lit')
    })

    it("the monk's press lights its one-step spaces; the space press sends, with no pilfer", async () => {
        const turn = await twoMonks()
        const { session, seat } = turn
        await pressTarget(session, pawnTarget(seat, 2))
        expect(roleOf(session.boardOffer, pawnTarget(seat, 2))).toBe('picked')
        expect(reachOf(session, TwoOut)).toBe(1)
        expect(reachOf(session, ThreeOut)).toBeUndefined()
        expect(moves(turn)).toBe(0)
        await pressTarget(session, spaceTarget(TwoOut))
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({ godspeed: { pawn: 2, to: TwoOut } })
    })

    it("the pressed monk's chip and cross go, the other's stay, no space says it; pressed again, they come back", async () => {
        const { session, seat } = await twoMonks()
        const [pressed, other] = [pawnTarget(seat, 2), pawnTarget(seat, 3)]
        await pressTarget(session, pressed)
        const { boardOffer: offer } = session
        expect(chipOf(offer, pressed)).toBeUndefined()
        expect(declinesOf(offer, pressed)).toBe(false)
        expect(chipOf(offer, other)).toMatchObject({ label: 'Godspeed' })
        expect(declinesOf(offer, other)).toBe(true)
        const said = [...offer.targets].filter(([target, { chip }]) => chip && target !== other)
        expect(said).toEqual([])

        await pressTarget(session, pressed)
        expect(chipOf(session.boardOffer, pressed)).toMatchObject({ label: 'Godspeed' })
        expect(declinesOf(session.boardOffer, pressed)).toBe(true)
    })

    it.each([2, 3] as const)(
        'a cross on either monk, here %i, turns Godspeed down for both, and the pilfer comes next',
        async (n) => {
            const turn = await twoMonks((state) => {
                goodOn(state, RoadEnd, 'wood')
            })
            const { session, seat } = turn
            await declineTarget(session, pawnTarget(seat, n))
            for (const monk of [pawnTarget(seat, 2), pawnTarget(seat, 3)]) {
                expect(chipOf(session.boardOffer, monk)).toBeUndefined()
                expect(roleOf(session.boardOffer, monk)).not.toBe('lit')
            }
            expect(roleOf(session.boardOffer, pilferTarget(RoadEnd, 'space', 'wood'))).toBe('lit')
            expect(moves(turn)).toBe(0)
        }
    )

    it('the cross turns Godspeed down and, with no pilfer, sends', async () => {
        const turn = await twoMonks()
        await declineTarget(turn.session, pawnTarget(turn.seat, 3))
        await settled(turn.session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).not.toHaveProperty('godspeed')
    })

    it('with a pilfer to follow, the Godspeed step stages and the pilfer sends', async () => {
        const turn = await twoMonks((state) => {
            goodOn(state, TwoOut, 'wood')
        })
        const { session, seat } = turn
        await pressTarget(session, pawnTarget(seat, 2))
        await pressTarget(session, spaceTarget(TwoOut))
        expect(moves(turn)).toBe(0)
        const wood = pilferTarget(TwoOut, 'space', 'wood')
        expect(chipOf(session.boardOffer, wood)).toMatchObject({
            label: 'Pilfer wood',
            art: [{ kind: 'good', good: 'wood' }, { kind: 'word' }]
        })
        await pressTarget(session, wood)
        await settled(session)
        expect(moves(turn)).toBe(1)
    })
})

describe('R-3.7.4 pilfers: chip and cross each; the press that completes sends', () => {
    async function pilfers(...goods: readonly Good[]) {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Inland)
            for (const good of goods) {
                goodOn(state, RoadEnd, good)
            }
        })
        pickCard(turn.session, 'move')
        await pressTarget(turn.session, spaceTarget(RoadEnd))
        return turn
    }

    it('each good offered has its chip and cross; a cross closes its own, the last cross sends', async () => {
        const turn = await pilfers('iron', 'wood')
        const { session } = turn
        const iron = pilferTarget(RoadEnd, 'space', 'iron')
        const wood = pilferTarget(RoadEnd, 'space', 'wood')
        for (const target of [iron, wood]) {
            expect(roleOf(session.boardOffer, target)).toBe('lit')
            expect(declinesOf(session.boardOffer, target)).toBe(true)
        }
        await declineTarget(session, iron)
        expect(moves(turn)).toBe(0)
        expect(roleOf(session.boardOffer, iron)).not.toBe('lit')
        expect(roleOf(session.boardOffer, wood)).toBe('lit')
        await declineTarget(session, wood)
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).not.toHaveProperty('pilfer')
    })

    it('taking one sends the Move with it', async () => {
        const turn = await pilfers('iron', 'wood')
        await pressTarget(turn.session, pilferTarget(RoadEnd, 'space', 'wood'))
        await settled(turn.session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({ pilfer: { resource: 'wood' } })
    })

    it('a lone sulfur that could go in the barrel still asks, and the answer sends', async () => {
        const turn = await pilfers('sulfur')
        const { session } = turn
        const sulfur = pilferTarget(RoadEnd, 'space', 'sulfur')
        await pressTarget(session, sulfur)
        expect(moves(turn)).toBe(0)
        expect(session.boardPopup?.anchor).toBe(sulfur)
        await pressPopup(session, 'Into the barrel')
        await settled(session)
        expect(moves(turn)).toBe(1)
        expect(allSentBy(turn).at(-1)).toMatchObject({ pilfer: { sulfurToBarrel: true } })
    })
})

describe('R-4.2 each lit way in its kind, its picture on its route', () => {
    function picturesTo(session: FeudumGameSession, spaceId: SpaceId) {
        return (session.boardOffer.reachRoutes ?? []).flatMap(({ to, picture }) =>
            to === spaceId && picture ? [picture] : []
        )
    }

    function routesTo(session: FeudumGameSession, spaceId: SpaceId) {
        return (session.boardOffer.reachRoutes ?? [])
            .filter(({ to }) => to === spaceId)
            .map(({ medium, far }) => ({ medium, far }))
    }

    function waysOf(session: FeudumGameSession, spaceId: SpaceId) {
        return session.boardOffer.targets.get(spaceTarget(spaceId))?.ways
    }

    const Port: SpaceId = 'space.desert.1'
    const ShipOnly: SpaceId = 'space.badlands.3'
    const TwoWays: SpaceId = 'space.desert.2'

    async function atPort(arrange?: (state: HydratedFeudumGameState, seat: string) => void) {
        const turn = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Port, Elsewhere)
            arrange?.(state, seat)
        })
        pickCard(turn.session, 'move')
        await pressTarget(turn.session, pawnTarget(turn.seat, 1))
        return turn
    }

    it('a road lights its line alone, no chip and no picture; a ship to place shows the vessel on its route, not on the space', async () => {
        const { session } = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
        })
        expect(routesTo(session, Inland)).toEqual([{ medium: 'road', far: false }])
        expect(picturesTo(session, Inland)).toEqual([])
        expect(chipOf(session.boardOffer, spaceTarget(Inland))).toBeUndefined()
        expect(waysOf(session, Inland)).toEqual(['road'])
        expect(routesTo(session, ShipOnly)).toEqual([{ medium: 'ship', far: false }])
        expect(picturesTo(session, ShipOnly)).toEqual([
            {
                target: wayTarget('route.ship.desert-1--badlands-3'),
                art: { kind: 'vessel', vessel: 'ship' },
                label: 'Place your ship',
                ring: false
            }
        ])
        expect(chipOf(session.boardOffer, spaceTarget(ShipOnly))).toBeUndefined()
        expect(waysOf(session, ShipOnly)).toEqual(['ship'])
        expect(roleOf(session.boardOffer, wayTarget('route.ship.desert-1--badlands-3'))).toBe('lit')
    })

    it('the picture is a press for its way: it stages the step the space would', async () => {
        const turn = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
        })
        const { session, seat } = turn
        await pressTarget(session, wayTarget('route.ship.desert-1--badlands-3'))
        expect(session.move.value('steps')).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1 },
                to: ShipOnly,
                medium: 'ship',
                vessel: 'place'
            }
        ])
        expect(moves(turn)).toBe(0)
    })

    it('a ferry shows the shilling with its fare on its route', async () => {
        const { session } = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Junction)
            sellOut(state)
        })
        pickCard(session, 'move')
        expect(routesTo(session, 'space.desert.5')).toEqual([{ medium: 'ferry', far: false }])
        expect(picturesTo(session, 'space.desert.5')).toEqual([
            {
                target: wayTarget('route.ferry.desert-4--desert-5'),
                art: { kind: 'fare', count: 2 },
                label: 'Ferry · 2s',
                ring: false
            }
        ])
        expect(chipOf(session.boardOffer, spaceTarget('space.desert.5'))).toBeUndefined()
    })

    it('two ways to one space: both routes lit in their kinds, both pictures ringed, the space ringed twice', async () => {
        const { session } = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'submersible')
        })
        expect(routesTo(session, TwoWays)).toEqual([
            { medium: 'ship', far: false },
            { medium: 'submersible', far: false }
        ])
        expect(waysOf(session, TwoWays)).toEqual(['ship', 'submersible'])
        expect(picturesTo(session, TwoWays).map(({ art, ring }) => ({ art, ring }))).toEqual([
            { art: { kind: 'vessel', vessel: 'ship' }, ring: true },
            { art: { kind: 'vessel', vessel: 'submersible' }, ring: true }
        ])
    })

    it('two ways to one space: the space opens a popup of the two vessels; a route picture takes its own way', async () => {
        const turn = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'submersible')
        })
        const { session, seat } = turn
        await pressTarget(session, spaceTarget(TwoWays))
        expect(session.boardPopup?.pictures).toBe(true)
        expect(session.boardPopup?.choices.map(({ art }) => art)).toEqual([
            {
                kind: 'vessel',
                vessel: 'ship',
                cost: [{ kind: 'vessel', vessel: 'ship', count: 1 }]
            },
            { kind: 'vessel', vessel: 'submersible' }
        ])
        await undo(session)
        expect(session.boardPopup).toBeUndefined()
        await pressTarget(session, wayTarget('route.submersible.desert-1--desert-2'))
        expect(session.boardPopup).toBeUndefined()
        expect(session.move.value('steps')).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1 },
                to: TwoWays,
                medium: 'submersible',
                vessel: 'board'
            }
        ])
        expect(moves(turn)).toBe(0)
    })

    it('board or place the same kind: one picture, ringed; it and the space ask, the board’s vessel bare and the supply’s with its cost', async () => {
        const turn = await atPort((state, seat) => {
            giveVessel(state, seat, 'ship')
            abandonVessel(state, Port, 'ship')
        })
        const { session, seat } = turn
        expect(waysOf(session, ShipOnly)).toEqual(['ship', 'ship'])
        expect(picturesTo(session, ShipOnly)).toEqual([
            {
                target: wayTarget('route.ship.desert-1--badlands-3'),
                art: { kind: 'vessel', vessel: 'ship' },
                label: 'Ship',
                ring: true
            }
        ])
        await pressTarget(session, wayTarget('route.ship.desert-1--badlands-3'))
        expect(session.boardPopup?.anchor).toBe(spaceTarget(ShipOnly))
        expect(session.boardPopup?.choices.map(({ label, art }) => ({ label, art }))).toEqual([
            { label: 'Board the ship', art: { kind: 'vessel', vessel: 'ship' } },
            {
                label: 'Place your ship',
                art: {
                    kind: 'vessel',
                    vessel: 'ship',
                    cost: [{ kind: 'vessel', vessel: 'ship', count: 1 }]
                }
            }
        ])
        await pressPopup(session, 'Board the ship')
        expect(session.move.value('steps')).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1 },
                to: ShipOnly,
                medium: 'ship',
                vessel: 'board'
            }
        ])
        expect(moves(turn)).toBe(0)
    })

    it('R-4.2.4 a monster’s routes light in their kinds, with no vessel picture', async () => {
        const { session } = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat, Elsewhere)
            state.monsters.behemoth = { playerId: seat, spaceId: 'space.mountain.1' }
        })
        pickCard(session, 'move')
        await pressTarget(session, monsterTarget('behemoth'))
        expect(routesTo(session, 'space.mountain.2')).toContainEqual({
            medium: 'flying-machine',
            far: false
        })
        expect(picturesTo(session, 'space.mountain.2')).toEqual([])
        expect(session.boardOffer.reachRoutes?.some(({ picture }) => picture)).toBe(false)
    })
})

describe('R-3.7, R-3.2 nothing of the seat’s can move', () => {
    const nothing = (session: FeudumGameSession) =>
        [...session.boardOffer.targets].filter(([, { role }]) => role !== 'dimmed')

    it('the map goes dark, the held pawn shows what holds it, and Forfeit alone is left', async () => {
        const turn = await table(['move', 'tax'], (state, { seat, other }) => {
            stand(state, seat, Inland)
            giveMonster(state, other, 'behemoth', Inland)
        })
        const { session, seat } = turn
        pickCard(session, 'move')
        expect(session.boardOffer.dimsRest).toBe(true)
        expect(nothing(session)).toEqual([])
        const held = pawnTarget(seat, 1)
        expect(chipOf(session.boardOffer, held)).toMatchObject({ label: 'Held by the Behemoth' })
        expect(session.turnPanel).toMatchObject({ forfeitOnly: true, forfeit: 'Forfeit' })
        expect(session.turnPanel?.fact).toBeUndefined()
        expect(session.turnPanel?.spoken).toBe('Nothing of yours can move.')

        session.boardChrome.refuse?.(held)
        flushSync()
        expect(session.boardChrome.refused).toBe(held)
        expect(turn.host.sent.size).toBe(0)
    })

    it('with no pawn on the map at all, the map goes dark and shows nothing', async () => {
        const { session } = await table(['move', 'tax'], (state, { seat }) => {
            stand(state, seat)
        })
        pickCard(session, 'move')
        expect(session.boardOffer.dimsRest).toBe(true)
        expect(session.boardOffer.targets.size).toBe(0)
        expect(session.turnPanel?.spoken).toBe('Nothing of yours can move.')
    })
})
