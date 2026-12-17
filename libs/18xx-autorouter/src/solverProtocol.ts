import * as Type from 'typebox'
import type { RunningGauge, TrackGauge } from '@tabletop/18xx'

export type SolverStop = {
    token: boolean
    blocked: boolean
    city: boolean
    town: boolean
    hex: number
    endpoint: boolean
    allowed: boolean
    groups: number[]
}
export type SolverArc = {
    from: number | null
    to: number | null
    next: number[]
    resources: number[]
    junctions: number[]
    path: number
    hex: number
    terminal: boolean
    /** A route runs along the arc only from a stop at or after one of its company's stations. */
    departs_terminal: boolean
    crossings: number
    /** Hex sides crossed that count toward a counting train's distance, as 1848's gauge changes. */
    counted_crossings?: number
    /** The path's gauge on the wire: a running gauge, or dual. */
    gauge: RunningGauge | TrackGauge
}
export type SolverTrain = {
    id: string
    distance: number
    /** What a hex side costs on a connection whose track is standard, narrow, or dual throughout. */
    crossing_costs: [number, number, number]
    /** What each counted crossing a connection makes costs the train's distance. */
    counted_crossing_cost?: number
    /** Stops one of which each of the train's routes must call at. */
    required_stops?: boolean[]
    /** What a route earns by how many hexes of the marked stops it calls at, from none. */
    stop_count_bonus?: { stops: boolean[]; amounts: number[] }
    requires_city: boolean
    visit_costs: number[]
    revenues: number[]
    first_bonus: number[]
    paying_stop_limit: number | null
    /** Stops called at without counting toward the train, which pay outside the paying limit. */
    uncounted?: boolean[]
    /** Tokened-out cities the train may run through on its own allowance, which pay it nothing. */
    blocked_passes?: number
    require_paying_token: boolean
    bonuses_along_route: boolean
    major_limit: number | null
    connection_bonuses: {
        from: (number | null)[]
        to: (number | null)[]
        ends_only: boolean
        /** Stops the route must also call at, one of each mask's, for the bonus. */
        requires?: boolean[][]
    }[]
    interconnections: { from: number[]; to: number[]; amount: number }[]
    allowed_stops: boolean[]
    /** The stops the train may pass without calling at them. */
    optional: boolean[]
    /** The stops the train's routes may begin or end at, of those the stops allow; all unless given. */
    ends?: boolean[]
    /** The train calls only at its route's two ends, passing every stop between them. */
    ends_only?: boolean
    /** The most off-boards the train's route may include. */
    offboard_limit?: number
    /** What calling at each stop pays the treasury beside the route's revenue. */
    subsidies: number[]
    fleet?: {
        paying: boolean[]
        limited: boolean[]
        paying_limit: number | null
        hex_subsidy: number
        /** Stops that pay the train whatever other trains count there; none unless given. */
        repeats?: boolean[]
        freight: 'required' | 'optional' | null
    }
}
export type SolverFleet = {
    shared_track: boolean
    pay_once: boolean
    payment_groups: number[]
    connectivity: { root: number | null; stops: boolean[] } | null
    minimum_cities: number
    coordinates: { q: number; r: number }[]
    bonus_per_hex: number
    end_rates: number[]
    offboard_distance: boolean
    /** Off-boards worth the best of a route's other stops, an off-board's value multiplied. */
    matched_ends?: { stops: boolean[]; offboard_multiple: number }
}
export type SolverProblem = {
    version: number
    stops: SolverStop[]
    arcs: SolverArc[]
    trains: SolverTrain[]
    resource_count: number
    junction_count: number
    group_count: number
    hex_bonuses: number[]
    longest_route_bonus_per_stop: number
    minimum_cities_and_towns: number
    /** A route may not leave a hex and enter it again. */
    no_reentry: boolean
    /** The hexes, by index, a route may not leave and enter again, when not every hex. */
    no_reentry_hexes?: boolean[]
    /** How many blocked cities or towns the company's routes may run through, all together. */
    blocked_passes: number
    /** The most of the company's routes that may stop in each of these stop groups. */
    group_route_limits?: { group: number; routes: number }[]
    budget_ms: number
    /**
     * The time the search's stages are paced for, where the time left to it is not the time it
     * was planned with: one of several searches under one limit takes the same course whatever
     * the others left it.
     */
    pace_ms?: number
    memory_budget_bytes: number
    fleet?: SolverFleet
    /**
     * Asks for every subsidy level of the run: the run earning most revenue, then each earning
     * most revenue with more subsidy than the last. Only an additive fleet's.
     */
    subsidy_levels?: boolean
}
const Index = Type.Integer({ minimum: 0 })
const Time = Type.Number({ minimum: 0 })
const SolverRoutes = Type.Array(
    Type.Object({
        train: Index,
        connections: Type.Array(Type.Object({ from: Index, to: Index, paths: Type.Array(Index) })),
        extension: Type.Array(Index),
        /** The passable stops the route passes, where it is one level's of several. */
        passed: Type.Optional(Type.Array(Index))
    })
)
export const SolverSolution = Type.Object({
    revenue: Index,
    subsidy: Index,
    routes: SolverRoutes,
    /** Each subsidy level's run, the least subsidy first, where levels were asked for. */
    levels: Type.Optional(
        Type.Array(
            Type.Object({
                revenue: Index,
                subsidy: Index,
                routes: SolverRoutes,
                exhaustive: Type.Boolean()
            })
        )
    ),
    exhaustive: Type.Boolean(),
    path_exhaustive: Type.Boolean(),
    combination_exhaustive: Type.Boolean(),
    candidates: Type.Array(Index),
    memory_limited: Type.Boolean(),
    expansions: Index,
    connections: Index,
    compile_ms: Time,
    path_ms: Time,
    combination_ms: Time
})
export type SolverSolution = Type.Static<typeof SolverSolution>
export const SolverError = Type.Object({ error: Type.String() })
