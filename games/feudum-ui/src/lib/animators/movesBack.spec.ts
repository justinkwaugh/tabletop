import { afterEach, describe, expect, it } from 'vitest'
import { addPawn } from '@tabletop/feudum/testing'
import { ActionSource, assertExists, type Point } from '@tabletop/common'
import {
    ActionType,
    HydratedFeudumGameState,
    Routes,
    type Move,
    type MoveStep,
    type SpaceId,
    type VesselType
} from '@tabletop/feudum'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { atPlayingCards } from '$lib/testing/turnTable.js'
import { spaceGeometry, vesselTokenAt } from '$lib/utils/boardGeometry.js'
import { pointAlong } from '$lib/utils/pointAlong.js'
import {
    placedPieces,
    planDirect,
    routeWalk,
    type BoardChange,
    type BoardMotion,
    type MotionTarget
} from './boardPlan.js'
import { planMoveBack } from './movesBack.js'

const UndoSeconds = 0.2

let host: FeudumHost | undefined
afterEach(() => {
    host?.close()
    host = undefined
})

function twoRoads(state: HydratedFeudumGameState) {
    const held = new Set(Object.values(state.monsters).map(({ spaceId }) => spaceId))
    const free = Routes.filter(
        ({ medium, a, b }) => medium === 'road' && !held.has(a) && !held.has(b)
    )
    for (const first of free) {
        const second = free.find(
            ({ id, a, b }) =>
                id !== first.id &&
                (a === first.b || b === first.b) &&
                a !== first.a &&
                b !== first.a
        )
        if (second) {
            return {
                first,
                second,
                start: first.a,
                middle: first.b,
                end: second.a === first.b ? second.b : second.a
            }
        }
    }
    throw new Error('R-1.2.3 Two roads meet')
}

type Roads = ReturnType<typeof twoRoads>

interface Stand {
    readonly spaceId: SpaceId
    readonly vessel?: VesselType
}

async function undoneMove(
    pawns: (roads: Roads) => readonly { before: Stand; after: Stand }[],
    arrange?: (after: HydratedFeudumGameState, roads: Roads) => void
) {
    const table = await atPlayingCards(['move'])
    host = table.host
    const { seat } = table
    table.host.edit((state) => {
        for (const pawn of state.getPlayerState(seat).pawns) {
            delete pawn.spaceId
        }
        state.recomputeRanks()
    })
    const roads = twoRoads(hydrated(table.host.state))
    const stands = pawns(roads)
    const at = (which: 'before' | 'after') => {
        const state = hydrated(table.host.state)
        for (const stand of stands) {
            addPawn(state, seat, 'farmer', stand[which].spaceId)
        }
        const placed = state.getPlayerState(seat).pawns.filter(({ spaceId }) => spaceId)
        placed.forEach((pawn, index) => {
            const { vessel } = stands[index][which]
            if (vessel) {
                pawn.vessel = vessel
            }
        })
        return state
    }
    const change: BoardChange = { from: at('after'), to: at('before') }
    arrange?.(change.from, roads)
    const pieces = change.to
        .getPlayerState(seat)
        .pawns.filter(({ spaceId }) => spaceId)
        .map(({ n }) => ({ kind: 'pawn' as const, playerId: seat, n }))
    const move = (fields: Pick<Move, 'steps' | 'metadata'>): Move => ({
        id: 'action',
        gameId: 'game',
        source: ActionSource.User,
        type: ActionType.Move,
        playerId: seat,
        ...fields
    })
    return { change, roads, pieces, move, keys: pieces.map(({ n }) => `pawn:${seat}:${n}`) }
}

type Scene = Awaited<ReturnType<typeof undoneMove>>

interface More {
    readonly step?: Partial<MoveStep>
    readonly record?: { readonly vessel?: VesselType; readonly left?: VesselType }
}

function overBoth(
    { roads, pieces: [piece], move }: Scene,
    [one, two]: readonly [More, More] = [{}, {}]
): Move {
    const { first, second, start, middle, end } = roads
    return move({
        steps: [
            { piece, to: middle, medium: 'road', ...one.step },
            { piece, to: end, medium: 'road', ...two.step }
        ],
        metadata: {
            steps: [
                { routeId: first.id, from: start, ...one.record },
                { routeId: second.id, from: middle, ...two.record }
            ]
        }
    })
}

const isPiece = (target: MotionTarget, piece: string) =>
    'piece' in target && target.piece === piece && !('part' in target)

const walksOf = (motions: readonly BoardMotion[], piece: string) =>
    motions.filter(({ target, path }) => isPiece(target, piece) && path)

const ofToken = (motions: readonly BoardMotion[], id: string) =>
    motions.filter(({ target }) => 'token' in target && target.token === id)

function passes({ path, at, duration }: BoardMotion, point: Point): number {
    assertExists(path, 'It has a way')
    const samples = Array.from({ length: 1001 }, (_, index) => {
        const t = index / 1000
        const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
        const { x, y } = pointAlong(path, eased)
        return { time: at + duration * t, off: Math.hypot(x - point.x, y - point.y) }
    })
    return samples.toSorted((a, b) => a.off - b.off)[0].time
}

const there: (roads: Roads) => readonly { before: Stand; after: Stand }[] = ({ start, end }) => [
    { before: { spaceId: start }, after: { spaceId: end } }
]

describe('Contract, Animation plan (Undo): a sent Move runs back along its road', () => {
    it('R-3.7.1 two steps: one run, the last road first, each the other way, inside 200 ms', async () => {
        const scene = await undoneMove(there)
        const { change, roads, keys } = scene
        const { motions, tokens } = planMoveBack(change, overBoth(scene))
        const walks = walksOf(motions, keys[0])
        expect(walks).toHaveLength(1)
        expect(walks[0].at).toBe(0)
        expect(walks[0].duration).toBeLessThanOrEqual(UndoSeconds)
        const { centre } = spaceGeometry(roads.middle)
        expect(walks[0].path).toEqual([
            placedPieces(change.from).get(keys[0])?.point,
            ...routeWalk(roads.second.id, roads.middle).toReversed(),
            centre,
            centre,
            ...routeWalk(roads.first.id, roads.start).toReversed(),
            placedPieces(change.to).get(keys[0])?.point
        ])
        expect(tokens).toEqual(planDirect(change).tokens)
    })

    it('a Move whose record has no road, and any other Action undone, goes straight as it did', async () => {
        const scene = await undoneMove(there)
        const { change, move, pieces, roads } = scene
        const unrecorded = move({ steps: [{ piece: pieces[0], to: roads.end, medium: 'road' }] })
        const direct = planDirect(change)
        expect(planMoveBack(change, unrecorded)).toEqual(direct)
        expect(planMoveBack(change, undefined)).toEqual(direct)
        expect(planMoveBack(change, { ...unrecorded, type: ActionType.Migrate })).toEqual(direct)
    })

    it('R-3.7.1 two pieces’ steps go back one after the other, the last pressed first', async () => {
        const { change, roads, pieces, keys, move } = await undoneMove(({ start, middle, end }) => [
            { before: { spaceId: start }, after: { spaceId: middle } },
            { before: { spaceId: middle }, after: { spaceId: end } }
        ])
        const { motions } = planMoveBack(
            change,
            move({
                steps: [
                    { piece: pieces[0], to: roads.middle, medium: 'road' },
                    { piece: pieces[1], to: roads.end, medium: 'road' }
                ],
                metadata: {
                    steps: [
                        { routeId: roads.first.id, from: roads.start },
                        { routeId: roads.second.id, from: roads.middle }
                    ]
                }
            })
        )
        const [early] = walksOf(motions, keys[1])
        const [late] = walksOf(motions, keys[0])
        expect(early.at).toBe(0)
        expect(late.at).toBeCloseTo(early.at + early.duration, 6)
        expect(late.at + late.duration).toBeLessThanOrEqual(UndoSeconds)
    })

    it('R-4.2.3 a ferry goes back under its pawn over its own way alone', async () => {
        const scene = await undoneMove(there)
        const { change, roads, keys } = scene
        const { tokens, motions } = planMoveBack(
            change,
            overBoth(scene, [{}, { step: { ferry: true } }])
        )
        const ferry = tokens.find(({ face }) => face.kind === 'ferry')
        assertExists(ferry, 'The ferry is drawn')
        const own = ofToken(motions, ferry.id)
        const [walk] = walksOf(motions, keys[0])
        expect(own.find(({ path }) => path)).toMatchObject({
            at: walk.at,
            duration: walk.duration,
            path: walk.path
        })
        const shows = own.filter(({ opacity }) => opacity !== undefined)
        expect(shows.map(({ opacity }) => opacity)).toEqual([1, 0])
        expect(shows[0].at).toBe(0)
        const middle = passes(walk, spaceGeometry(roads.middle).centre)
        expect(Math.abs(shows[1].at - middle)).toBeLessThan(0.002)
    })

    it.each([
        ['ferry', [{ step: { ferry: true } }, {}]],
        [
            'vessel',
            [
                { step: { vessel: 'board' }, record: { vessel: 'ship' } },
                { record: { left: 'ship' } }
            ]
        ]
    ] satisfies readonly (readonly [string, readonly [More, More]])[])(
        'R-4.2.2, R-4.2.3 a %s ridden on the first step alone is not seen before that step goes back',
        async (kind, steps) => {
            const scene = await undoneMove(there)
            const { change, roads, keys } = scene
            const { tokens, motions } = planMoveBack(change, overBoth(scene, steps))
            const [walk] = walksOf(motions, keys[0])
            const middle = passes(walk, spaceGeometry(roads.middle).centre)
            expect(middle).toBeGreaterThan(0.02)
            const drawn = tokens.filter(({ face }) => face.kind === kind)
            expect(drawn.length).toBeGreaterThan(0)
            for (const { id } of drawn) {
                const [shown] = ofToken(motions, id).filter(({ opacity }) => opacity !== undefined)
                expect(shown.opacity).toBe(1)
                expect(shown.at).toBeGreaterThan(middle - 0.002)
            }
        }
    )

    it.each(['place', 'board'] as const)(
        'R-4.2.2 a ship taken up by "%s" on the last step rides back over it, and gets off where it got on',
        async (vessel) => {
            const scene = await undoneMove(({ start, end }) => [
                { before: { spaceId: start }, after: { spaceId: end, vessel: 'ship' } }
            ])
            const { change, roads, keys } = scene
            const { tokens, motions } = planMoveBack(
                change,
                overBoth(scene, [{}, { step: { vessel }, record: { vessel: 'ship' } }])
            )
            const [off] = motions.filter(({ target }) => 'part' in target)
            expect(off).toMatchObject({
                target: { piece: keys[0], part: 'rides' },
                opacity: 0,
                duration: 0
            })
            const [walk] = walksOf(motions, keys[0])
            const middle = passes(walk, spaceGeometry(roads.middle).centre)
            expect(Math.abs(off.at - middle)).toBeLessThan(0.002)
            const back = tokens.filter(({ face }) => face.kind === 'vessel')
            expect(back.map(({ place }) => place)).toEqual(
                vessel === 'board' ? [vesselTokenAt(roads.middle, 'ship')] : []
            )
        }
    )

    it('R-4.2.2 a ship left on the way is taken up again there, and bears its pawn home', async () => {
        const scene = await undoneMove(
            ({ start, end }) => [
                { before: { spaceId: start, vessel: 'ship' }, after: { spaceId: end } }
            ],
            (after, { middle }) => {
                after.spaces[middle].vessels.ship = 1
            }
        )
        const { change, roads, keys } = scene
        const { tokens, motions } = planMoveBack(
            change,
            overBoth(scene, [{ record: { vessel: 'ship' } }, { record: { left: 'ship' } }])
        )
        const [ship] = tokens.filter(({ face }) => face.kind === 'vessel')
        const own = ofToken(motions, ship.id)
        const [walk] = walksOf(motions, keys[0])
        const middle = passes(walk, spaceGeometry(roads.middle).centre)
        const shows = own.filter(({ opacity }) => opacity !== undefined)
        expect(shows.map(({ opacity }) => opacity)).toEqual([1])
        expect(Math.abs(shows[0].at - middle)).toBeLessThan(0.002)
        const home = walk.path?.at(-1)
        assertExists(home, 'The pawn comes home')
        expect(own.find(({ path }) => path)?.path?.at(-1)).toEqual({
            x: home.x,
            y: home.y + 1 + 42 / 2
        })
        expect(motions).toContainEqual(
            expect.objectContaining({
                target: { piece: `vessel:${roads.middle}:ship` },
                opacity: 0,
                at: shows[0].at
            })
        )
    })
})
