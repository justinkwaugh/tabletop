import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    type AnswerAttack,
    type CombatRecord,
    type CommitAttack,
    epochNumber,
    HydratedFeudumGameState,
    type FeudumGameState,
    isMove,
    type Move,
    MonsterIds,
    type NourishPawns,
    type SpaceId,
    Spaces,
    type StarveThePeople
} from '@tabletop/feudum'
import {
    asPlayer,
    asStored,
    perspectivesOf,
    processedOf,
    realGames,
    recordFor,
    transitionsOf
} from '@tabletop/feudum/testing'
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'
import { ActionSamples } from '$lib/testing/actionSamples.js'
import { aggregateHistory, isHistoryGroup } from '$lib/utils/actionAggregator.js'
import { combatOf } from './fightRow.js'
import { stepMarks, type GonePiece } from './stepMarks.js'
import { stepPicture, stepShown } from './stepShown.js'

/** Told by their goods alone: the map's new ones, a farm's sent on, and a harvest's shared out. */
const Undrawn: ReadonlySet<string> = new Set([
    ActionType.ReplenishMap,
    ActionType.GuildAction,
    ActionType.ChooseFavours
])

/** Wherever in the records, but not in what an Undo needs. */
function spacesNamed(actions: readonly GameAction[]): Set<string> {
    const told = actions.map((action) => ({ ...action, undoPatch: undefined }))
    return new Set(JSON.stringify(told).match(/space\.[a-z]+\.\d/g) ?? [])
}

const nameOf = (piece: GonePiece): string =>
    piece.kind === 'monster' ? `${piece.monster}` : `${piece.playerId} ${piece.kind}`

/** Read from the state and not from any record. */
function standing(state: FeudumGameState): Map<SpaceId, string[]> {
    const on = new Map<SpaceId, string[]>(Spaces.map(({ id }) => [id, []]))
    for (const { playerId, pawns } of state.players) {
        for (const { spaceId } of pawns) {
            if (spaceId) {
                on.get(spaceId)?.push(`${playerId} pawn`)
            }
        }
    }
    for (const monster of MonsterIds) {
        const { spaceId } = state.monsters[monster]
        if (spaceId) {
            on.get(spaceId)?.push(monster)
        }
    }
    for (const { id } of Spaces) {
        const { ruler, serf } = state.spaces[id]
        on.get(id)?.push(
            ...(ruler ? [`${ruler.playerId} marker`] : []),
            ...(ruler?.subject ? [`${ruler.playerId} marker`] : []),
            ...(serf ? [`${serf.playerId} marker`] : [])
        )
    }
    return on
}

function lost(before: readonly string[], after: readonly string[]): string[] {
    const left = [...after]
    return before.filter((name) => {
        const at = left.indexOf(name)
        if (at >= 0) {
            left.splice(at, 1)
        }
        return at < 0
    })
}

describe('R-X.2 Whole games at 2 to 5 seats, each step’s marks', () => {
    it.each(realGames().map((walk) => ({ walk, seats: walk.game.players.length })))(
        '$seats seats, from every seat and a watcher: a ring on each space the step’s rows draw, once, and no mark elsewhere',
        ({ walk }) => {
            const final = new HydratedFeudumGameState(walk.final)
            const table = { rounds: final.roundManager.series, epoch: epochNumber(final) }
            const kinds = new Set<string>()
            for (const perspective of perspectivesOf(walk)) {
                const viewerId = perspective.kind === 'player' ? perspective.playerId : undefined
                const seen = processedOf(walk).map((action) => recordFor(action, perspective, walk))
                seen.forEach((action, index) => {
                    const step = stepShown(
                        aggregateHistory(seen.slice(0, index + 1), table),
                        action.index
                    )
                    const picture = step && stepPicture(step, { viewerId })
                    if (!step || !picture) {
                        return
                    }
                    const { actions } = step.told
                    const { spaces, arrows, seat } = stepMarks(
                        actions,
                        picture.spaces,
                        step.playerId
                    )
                    const ringed = spaces.map(({ spaceId }) => spaceId)
                    expect(seat).toBe(step.playerId)
                    expect(ringed).toEqual([...new Set(ringed)])
                    const fought = actions.flatMap((each) => combatOf(each)?.spaceId ?? [])
                    const drawn = picture.rows.flatMap(({ parts }) =>
                        parts.flatMap((part) => (part.kind === 'space' ? [part.spaceId] : []))
                    )
                    expect(new Set(ringed), action.type).toEqual(new Set([...drawn, ...fought]))
                    if (!actions.some(({ type }) => Undrawn.has(type))) {
                        expect(new Set(ringed), action.type).toEqual(spacesNamed(actions))
                    }
                    for (const { from, to } of arrows) {
                        expect(ringed).toContain(from)
                        expect(ringed).toContain(to)
                    }
                    if (ringed.length > 0) {
                        kinds.add(action.type)
                    }
                    if (step.playerId) {
                        expect(spaces.every((space) => space.seat === step.playerId)).toBe(true)
                    }
                })
            }
            expect(kinds.size).toBeGreaterThan(8)
        }
    )

    it.each(realGames().map((walk) => ({ walk, seats: walk.game.players.length })))(
        '$seats seats: what the record says left a space is what stood there before and is gone after',
        ({ walk }) => {
            const told: Record<string, number> = {}
            for (const { action, before, after } of transitionsOf(walk)) {
                const [then, now] = [standing(before), standing(after)]
                const all = Spaces.map(({ id }) => id)
                const { spaces, arrows } = stepMarks([action], all)
                const walkedOff = isMove(action)
                    ? new Set(arrows.map(({ from }) => from))
                    : new Set<SpaceId>()
                for (const { spaceId, gone } of spaces) {
                    const went = lost(then.get(spaceId) ?? [], now.get(spaceId) ?? [])
                    if (walkedOff.has(spaceId)) {
                        expect(gone).toEqual([])
                        continue
                    }
                    expect(gone.map(nameOf).toSorted(), `${action.type} at ${spaceId}`).toEqual(
                        went.toSorted()
                    )
                    for (const { kind } of gone) {
                        told[kind] = (told[kind] ?? 0) + 1
                    }
                }
            }
            expect(told.pawn).toBeGreaterThan(0)
        }
    )
})

const SystemSource: ActionSource.System = ActionSource.System

const base = (playerId: string) => ({
    id: 'told',
    gameId: 'game',
    source: ActionSource.User,
    index: 1,
    playerId
})

const step = (to: SpaceId, from: SpaceId) => ({ to, from })

function moved(...hops: readonly { to: SpaceId; from: SpaceId }[]): Move {
    const move = ActionSamples[ActionType.Move]
    if (!isMove(move) || !move.metadata) {
        throw new Error('The sample moves')
    }
    return {
        ...move,
        steps: hops.map(({ to }) => ({ ...move.steps[0], to, medium: 'ship' })),
        metadata: {
            ...move.metadata,
            pilfer: { spaceId: 'space.desert.2' },
            steps: hops.map(({ from }) => ({
                routeId: 'route.ship.sea-1--forest-1',
                from,
                vessel: 'ship',
                character: 'monk'
            }))
        }
    }
}

function pictured(actions: readonly GameAction[]) {
    const [first] = aggregateHistory(
        actions.map((action, index) => ({ ...action, id: `at-${index}`, index })),
        { rounds: [], epoch: 1 }
    ).filter(isHistoryGroup)
    return stepPicture({ told: first }, { viewerId: 'p3' })
}

const marked = (actions: readonly GameAction[], seat?: string) =>
    stepMarks(actions, pictured(actions).spaces, seat)

describe('R-3.7, R-4.8, R-4.10 The marks of one step', () => {
    it('a voyage of three steps that ends in a pilfer: an arrow a step, and no arrow for the pilfer', () => {
        const move = moved(
            step('space.sea.2', 'space.sea.1'),
            step('space.island.3', 'space.sea.2'),
            step('space.desert.2', 'space.island.3')
        )
        const { spaces, arrows } = marked([move])
        expect(arrows).toEqual([
            { from: 'space.sea.1', to: 'space.sea.2' },
            { from: 'space.sea.2', to: 'space.island.3' },
            { from: 'space.island.3', to: 'space.desert.2' }
        ])
        expect(spaces.map(({ spaceId }) => spaceId)).toEqual([
            'space.sea.1',
            'space.sea.2',
            'space.island.3',
            'space.desert.2'
        ])
        expect(spaces.every(({ gone }) => gone.length === 0)).toBe(true)
    })

    it.each([ActionType.Migrate, ActionType.PlaceVessel, ActionType.Improve, ActionType.Harvest])(
        '%s has rings and no arrow',
        (type) => {
            const { spaces, arrows } = marked([ActionSamples[type]])
            expect(spaces.length).toBeGreaterThan(0)
            expect(arrows).toEqual([])
        }
    )

    it('R-3.13.2 a starving takes the starved seat’s marker, in the acting seat’s ring', () => {
        const starving: StarveThePeople = {
            ...base('p1'),
            type: ActionType.StarveThePeople,
            targetPlayerId: 'p2',
            spaceId: 'space.desert.1',
            role: 'serf',
            metadata: { asked: false, starved: { beads: [], rankChanges: [] } }
        }
        const { spaces } = marked([starving], 'p1')
        expect(spaces).toEqual([
            {
                spaceId: 'space.desert.1',
                seat: 'p1',
                gone: [{ kind: 'marker', playerId: 'p2' }]
            }
        ])
    })

    const left = (spaceId: SpaceId, n: 1 | 2 | 3) => ({
        n,
        left: { spaceId, character: 'monk' as const }
    })
    const feeding = (...fed: NonNullable<NourishPawns['metadata']>['fed']) => {
        const nourishing: NourishPawns = {
            id: 'told',
            gameId: 'game',
            source: SystemSource,
            type: ActionType.NourishPawns,
            metadata: { fed, rankChanges: [] }
        }
        return marked([nourishing]).spaces
    }
    const seatFed = (playerId: string, ...returned: ReturnType<typeof left>[]) => ({
        playerId,
        foodFed: [],
        wineFed: [],
        returned
    })

    it('R-4.10.1 a feeding: two pawns one seat lost at one space ring it in that seat’s colour, and two seats’ in the table’s', () => {
        const pawn = (playerId: string) => ({ kind: 'pawn', playerId, character: 'monk' })
        expect(
            feeding(
                seatFed('p1', left('space.forest.1', 1), left('space.forest.1', 2)),
                seatFed('p2', left('space.desert.1', 1)),
                seatFed('p3', left('space.desert.1', 1), left('space.sea.1', 3))
            )
        ).toEqual([
            { spaceId: 'space.forest.1', seat: 'p1', gone: [pawn('p1'), pawn('p1')] },
            { spaceId: 'space.desert.1', gone: [pawn('p2'), pawn('p3')] },
            { spaceId: 'space.sea.1', seat: 'p3', gone: [pawn('p3')] }
        ])
    })

    const combat: CombatRecord = {
        defenderId: 'p2',
        spaceId: 'space.desert.3',
        target: { kind: 'monster', monsterId: MonsterIds[0] },
        defendFlipped: false,
        attack: { pawns: 1, monsters: 0, saltpeter: 0, weapons: 0, serf: 0, total: 1 },
        defence: { pawns: 0, monsters: 1, feudum: 0, subject: 0, defend: 0, total: 1 },
        attackerWins: true,
        vp: 2,
        rankChanges: []
    }
    const fought = (conquered?: CombatRecord['conquered']) => {
        const fight: CommitAttack = {
            ...base('p1'),
            type: ActionType.CommitAttack,
            saltpeter: 0,
            weapons: [],
            metadata: { ...combat, weaponStrengths: [], ...(conquered ? { conquered } : {}) }
        }
        return marked([fight], 'p1').spaces
    }

    it('R-4.8.3 a fight sends home a monster, a pawn, or a feudum’s markers one by one', () => {
        expect(fought({ kind: 'monster', monsterId: MonsterIds[0] })).toEqual([
            {
                spaceId: 'space.desert.3',
                seat: 'p1',
                gone: [{ kind: 'monster', playerId: 'p2', monster: MonsterIds[0] }]
            }
        ])
        const [pawn] = fought({ kind: 'pawn', n: 1, character: 'monk' })
        expect(pawn.gone).toEqual([{ kind: 'pawn', playerId: 'p2', character: 'monk' }])
        const [feudum] = fought({
            kind: 'feudum',
            discId: 'disc.feudum.monk-1',
            markersHome: [
                { playerId: 'p2', count: 2 },
                { playerId: 'p3', count: 1 }
            ]
        })
        expect(feudum.gone.map(nameOf)).toEqual(['p2 marker', 'p2 marker', 'p3 marker'])
    })

    const held: readonly (AnswerAttack | CommitAttack)[] = [
        {
            ...base('p2'),
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true,
            metadata: { vp: 0, combat }
        },
        {
            ...base('p1'),
            type: ActionType.CommitAttack,
            saltpeter: 0,
            weapons: [],
            metadata: { ...combat, weaponStrengths: [] }
        }
    ]
    it.each(held)(
        'R-4.8 a fight held, by $type: its space is the step’s, ringed in the acting seat’s colour, and nothing left it',
        (action) => {
            expect(pictured([action]).spaces).toContain('space.desert.3')
            expect(marked([action], action.playerId).spaces).toEqual([
                { spaceId: 'space.desert.3', seat: action.playerId, gone: [] }
            ])
        }
    )
})

it('R-5-H1 a record kept from the looker has no mark', () => {
    const [walk] = realGames()
    const [{ id }] = walk.game.players
    const every = Spaces.map((space) => space.id)
    const told = (action: GameAction) => asStored({ ...action, undoPatch: undefined })
    const redacted = processedOf(walk)
        .map((action) => ({ mine: recordFor(action, asPlayer(id), walk), action }))
        .filter(({ mine, action }) => !isDeepStrictEqual(told(mine), told(action)))
    expect(redacted.length).toBeGreaterThan(0)
    for (const { mine } of redacted) {
        const { spaces, arrows } = stepMarks([mine], every)
        expect(
            spaces.flatMap(({ gone }) => gone),
            mine.type
        ).toEqual([])
        expect(arrows, mine.type).toEqual([])
    }
})
