import {
    isAloft,
    type HydratedRoadsAndBoatsGameState,
    type Transporter
} from '@tabletop/roads-and-boats'
import type { Arrangement, Pile, Standing } from '$lib/map/arrangement.js'
import { distance, type Point } from '$lib/map/geometry.js'

type State = HydratedRoadsAndBoatsGameState

export type Traveler = {
    readonly id: string
    readonly stand: Standing
    readonly from: Point
    readonly to: Point
    readonly fromScale: number
    readonly leaves: boolean
}

export type Settling = {
    readonly key: string
    readonly from: Point
    readonly to: Point
    readonly fromScale: number
}

export type Growth = { readonly key: string; readonly center: Point; readonly isNew: boolean }

export type BoardChange = {
    readonly travelers: readonly Traveler[]
    readonly settling: readonly Settling[]
    readonly grown: readonly Growth[]
    readonly built: readonly string[]
}

export const standKey = (stand: Pick<Standing, 'key'>) => `stand ${stand.key}`
export const travelerKey = (id: string) => `traveler ${id}`
export const pileKey = (pile: Pick<Pile, 'key'>) => `pile ${pile.key}`
export const buildingKey = (id: string) => `building ${id}`
export const bridgeKey = (id: string) => `bridge ${id}`
export const wallKey = (edge: string) => `wall ${edge}`
export const brickKey = (index: number) => `brick ${index}`

export function standOf(
    { standing }: Arrangement,
    { id, aboard }: Transporter
): Standing | undefined {
    const wanted = aboard ?? id
    return standing.find(({ transporters }) => transporters.some((one) => one.id === wanted))
}

function differs(a: Transporter, b: Transporter): boolean {
    return (
        a.place !== b.place ||
        a.dock !== b.dock ||
        a.aboard !== b.aboard ||
        isAloft(a) !== isAloft(b)
    )
}

export function alone(transporter: Transporter, stand: Standing, state: State): Standing {
    const rider = state.passengerOf(transporter.id)
    return {
        key: transporter.id,
        transporters: [transporter],
        at: stand.at,
        scale: stand.scale,
        ...(stand.aloft ? { aloft: stand.aloft } : {}),
        ...(rider ? { rider } : {})
    }
}

function travelersBetween(
    before: State,
    after: State,
    drawn: Arrangement,
    next: Arrangement
): Traveler[] {
    return before.transporters.flatMap((old) => {
        const now = after.transporters.find(({ id }) => id === old.id)
        if (now && !differs(old, now)) return []
        if (now?.aboard !== undefined && now.aboard === old.aboard) return []
        const from = standOf(drawn, old)
        if (!from) return []
        const to = now && standOf(next, now)
        const leaves = now === undefined || now.aboard !== undefined
        const stand = now && to ? alone(now, to, after) : alone(old, from, before)
        return [
            {
                id: old.id,
                stand,
                from: from.at,
                to: to?.at ?? from.at,
                fromScale: from.scale / stand.scale,
                leaves
            }
        ]
    })
}

function builtBetween(before: State, after: State): string[] {
    const missing = <T>(old: readonly T[], now: readonly T[]) =>
        now.filter((one) => !old.includes(one))
    const strength = new Map(before.walls.map(({ edge, strength }) => [edge, strength]))
    return [
        ...missing(
            before.buildings.map(({ id }) => buildingKey(id)),
            after.buildings.map(({ id }) => buildingKey(id))
        ),
        ...missing(before.bridges.map(bridgeKey), after.bridges.map(bridgeKey)),
        ...after.walls
            .filter((wall) => wall.strength > (strength.get(wall.edge) ?? 0))
            .map(({ edge }) => wallKey(edge)),
        ...after.wonder
            .slice(before.wonder.length)
            .map((_, index) => brickKey(before.wonder.length + index))
    ]
}

type Laid = Pick<Standing, 'at' | 'scale'>

function settlingOf(key: string, from: Laid, to: Laid): Settling[] {
    const fromScale = from.scale / to.scale
    return distance(from.at, to.at) > 1 || fromScale !== 1
        ? [{ key, from: from.at, to: to.at, fromScale }]
        : []
}

export function boardChange(
    before: State,
    after: State,
    drawn: Arrangement,
    next: Arrangement
): BoardChange {
    const travelers = travelersBetween(before, after, drawn, next)
    const underWay = new Set(travelers.map(({ id }) => id))
    const oldPile = new Map(drawn.piles.map((pile) => [pile.key, pile]))
    const shifted = next.standing.flatMap((stand) => {
        const [first] = stand.transporters.filter(({ id }) => !underWay.has(id))
        const from = first && standOf(drawn, first)
        return from ? settlingOf(standKey(stand), from, stand) : []
    })
    const slid = next.piles.flatMap((pile) => {
        const from = oldPile.get(pile.key)
        return from ? settlingOf(pileKey(pile), from, pile) : []
    })
    const made = after.transporters.filter(({ id }) =>
        before.transporters.every((old) => old.id !== id)
    )
    return {
        travelers,
        settling: [...shifted, ...slid],
        grown: [
            ...next.piles
                .filter((pile) => pile.count > (oldPile.get(pile.key)?.count ?? 0))
                .map((pile) => ({
                    key: pileKey(pile),
                    center: pile.at,
                    isNew: !oldPile.has(pile.key)
                })),
            ...next.standing
                .filter(({ transporters }) => made.some((one) => transporters.includes(one)))
                .map((stand) => ({
                    key: standKey(stand),
                    center: stand.at,
                    isNew: stand.transporters.every((one) => made.includes(one))
                }))
        ],
        built: builtBetween(before, after)
    }
}

export function isNothing({ travelers, settling, grown, built }: BoardChange): boolean {
    return [travelers, settling, grown, built].every((list) => list.length === 0)
}
