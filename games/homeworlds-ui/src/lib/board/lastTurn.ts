import type { Point } from '@tabletop/common'
import { PyramidColor } from '@tabletop/homeworlds'
import type { SystemPlacement, TableLayout } from './layout.js'
import type { Lane } from './lanes.js'
import { roundedOutline } from './marks.js'
import {
    systemName,
    turnEntries,
    type ActionEntry,
    type HistoryEntry,
    type SystemName,
    type TurnEntry
} from '$lib/history/historyEntries.js'

export type Route = { from: string; to: string }

// What the latest turn did that still stands on the board, each in the colour of the power used.
export type LastTurn = {
    ships: ReadonlyMap<number, PyramidColor>
    routes: readonly Route[]
    blasts: ReadonlyMap<string, PyramidColor>
}

export const NO_LAST_TURN: LastTurn = { ships: new Map(), routes: [], blasts: new Map() }

function systemKey(name: SystemName): string {
    return name.kind === 'star' ? `star-${name.piece}` : `home-${name.playerId}`
}

function placedSystemKey(system: SystemPlacement): string {
    return systemKey(systemName(system.id, system.homeworldOf))
}

// The latest finished turn, less the ships the turn being played has acted on since and the
// systems it has removed, whose stars may come back as new systems.
export function lastTurnOf(entries: readonly HistoryEntry[]): LastTurn {
    const turns = turnEntries(entries).filter((candidate) => candidate.kind === 'turn')
    const finished = turns.findLast((turn) => turn.ended)
    if (finished === undefined) return NO_LAST_TURN
    const marks = marksOf(finished)
    const since = turns
        .filter((turn) => turn.firstIndex > finished.lastIndex)
        .flatMap((turn) => turn.steps)
    const touched = new Set(since.flatMap(shipsActedOn))
    const gone = new Set(since.flatMap(systemsRemoved).map(systemKey))
    return {
        ships: new Map([...marks.ships].filter(([piece]) => !touched.has(piece))),
        routes: marks.routes.filter((route) => !gone.has(route.from) && !gone.has(route.to)),
        blasts: new Map([...marks.blasts].filter(([key]) => !gone.has(key)))
    }
}

function systemsRemoved(step: ActionEntry): SystemName[] {
    switch (step.kind) {
        case 'move':
        case 'discover':
            return step.abandoned ? [step.from] : []
        case 'sacrifice':
            return step.abandoned && step.at !== undefined ? [step.at] : []
        case 'catastrophe':
            return step.removed ? [step.at] : []
        case 'homeworld':
        case 'build':
        case 'capture':
        case 'trade':
        case 'endTurn':
            return []
    }
}

function shipsActedOn(step: ActionEntry): number[] {
    switch (step.kind) {
        case 'move':
        case 'discover':
        case 'capture':
        case 'trade':
        case 'sacrifice':
            return [step.ship]
        case 'catastrophe':
            return step.ships.map((ship) => ship.piece)
        case 'homeworld':
        case 'build':
        case 'endTurn':
            return []
    }
}

function marksOf(turn: TurnEntry): LastTurn {
    const ships = new Map<number, PyramidColor>()
    const blasts = new Map<string, PyramidColor>()
    let routes: Route[] = []

    const travel = (from: SystemName, to: SystemName) => {
        const route = { from: systemKey(from), to: systemKey(to) }
        routes = [
            ...routes.filter((other) => other.from !== route.from || other.to !== route.to),
            route
        ]
    }
    const removed = (name: SystemName) => {
        const key = systemKey(name)
        routes = routes.filter((route) => route.from !== key && route.to !== key)
        blasts.delete(key)
    }

    for (const step of turn.steps) {
        switch (step.kind) {
            case 'build':
                ships.set(step.piece, PyramidColor.Green)
                break
            case 'move':
                ships.set(step.ship, PyramidColor.Yellow)
                travel(step.from, step.to)
                if (step.abandoned) removed(step.from)
                break
            case 'discover':
                ships.set(step.ship, PyramidColor.Yellow)
                travel(step.from, { kind: 'star', piece: step.star })
                if (step.abandoned) removed(step.from)
                break
            case 'trade':
                ships.delete(step.ship)
                ships.set(step.piece, PyramidColor.Blue)
                break
            case 'capture':
                ships.set(step.ship, PyramidColor.Red)
                break
            case 'sacrifice':
                ships.delete(step.ship)
                if (step.abandoned && step.at !== undefined) removed(step.at)
                break
            case 'catastrophe':
                for (const ship of step.ships) ships.delete(ship.piece)
                if (step.removed) removed(step.at)
                else blasts.set(systemKey(step.at), step.color)
                break
            case 'homeworld':
            case 'endTurn':
                break
        }
    }
    return { ships, routes, blasts }
}

export type PlacedRoute = { key: string; points: readonly Point[]; start: Point; end: Point }
export type PlacedBlast = { id: number; color: PyramidColor; ripples: Point[][] }

// A catastrophe's ripples stand off its system's ring, each further out than the last.
const RIPPLE_GAPS = [4, 8, 12]

// Each route along its lane, from where the ship left to where it arrived.
export function placedRoutes(
    turn: LastTurn,
    layout: TableLayout,
    lanes: readonly Lane[]
): PlacedRoute[] {
    const systems = systemsByKey(layout)
    return turn.routes.flatMap((route): PlacedRoute[] => {
        const from = systems.get(route.from)
        const to = systems.get(route.to)
        if (from === undefined || to === undefined) return []
        const lane = lanes.find(
            (candidate) =>
                (candidate.from.id === from.id && candidate.to.id === to.id) ||
                (candidate.from.id === to.id && candidate.to.id === from.id)
        )
        if (lane === undefined) return []
        const points = lane.from.id === from.id ? lane.points : lane.points.toReversed()
        const start = points[0]
        const end = points.at(-1)
        if (start === undefined || end === undefined) return []
        return [{ key: `${route.from}>${route.to}`, points, start, end }]
    })
}

export function placedBlasts(turn: LastTurn, layout: TableLayout): PlacedBlast[] {
    const systems = systemsByKey(layout)
    return [...turn.blasts].flatMap(([key, color]) => {
        const system = systems.get(key)
        if (system === undefined) return []
        const ripples = RIPPLE_GAPS.map((gap) => roundedOutline(system.outline, gap, 1))
        return [{ id: system.id, color, ripples }]
    })
}

function systemsByKey(layout: TableLayout): Map<string, SystemPlacement> {
    return new Map(layout.systems.map((system) => [placedSystemKey(system), system]))
}
