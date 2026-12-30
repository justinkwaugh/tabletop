import * as Type from 'typebox'
import { totalIn, type Goods } from '../components/goods.js'
import {
    IRRIGATION_BRICK,
    LAST_BRICK,
    ROW_POINTS,
    SOLO_TURNS,
    WONDER_ROWS,
    rowOfBrick,
    startOfRow
} from '../components/wonder.js'
import { Terrain } from '../components/terrain.js'
import { buildersAt } from './access.js'
import { askAboutBoats } from './drought.js'
import { sinkingTiles } from './flood.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land } from './land.js'
import { paidGoods, paymentProblem, sourcesAt, type Payment, type Source } from './payment.js'
import { Phase } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function brickCost(state: State, player: Player): number {
    return state.firstBrickCost + player.bricksBought
}

export function sourcesForWonder(
    state: State,
    player: Player,
    land: Land = state.land()
): Source[] {
    return player.home === undefined
        ? []
        : sourcesAt(state, player.playerId, player.home, land, buildersAt)
}

export function goodsForWonder(state: State, player: Player, land: Land = state.land()): Goods {
    return sourcesForWonder(state, player, land).flatMap(({ goods }) => goods)
}

export function canBuyBrick(state: State, player: Player, land: Land = state.land()): boolean {
    return totalIn(goodsForWonder(state, player, land)) >= brickCost(state, player)
}

export function canLayOn(state: State, player: Player, land: Land = state.land()): boolean {
    return (
        player.phase === Phase.Wonder &&
        !player.skipsWonder &&
        !isWonderComplete(state) &&
        canBuyBrick(state, player, land)
    )
}

export function brickProblem(
    state: State,
    player: Player,
    payment: Payment,
    land: Land = state.land()
): string | undefined {
    if (player.home === undefined) return 'You have no home'
    if (buildersAt(state, player.playerId, player.home, land).length === 0) {
        return 'You have no transporter at home'
    }
    const problem = paymentProblem(state, player.playerId, player.home, payment, land, buildersAt)
    if (problem) return problem
    return totalIn(paidGoods(payment)) === brickCost(state, player)
        ? undefined
        : 'That is not the price'
}

export type Laid = Type.Static<typeof Laid>
export const Laid = Type.Object({
    row: Type.Integer(),
    irrigates: Type.Optional(Type.Literal(true)),
    floods: Type.Optional(Type.Boolean())
})

export function layBrick(state: State, playerId: string | null): Laid {
    const before = state.flooded
    state.wonder.push(playerId)
    const after = state.flooded
    if (after && !before) launchStranded(state)
    const irrigates = state.wonder.length === IRRIGATION_BRICK
    if (irrigates && sinkingTiles(state).length > 0) {
        state.sinking = state.inOrder().map(({ playerId }) => playerId)
    } else if (irrigates) askAboutBoats(state)
    const hasPolders = state.land().tiles.some(({ terrain }) => terrain === Terrain.Polder)
    return {
        row: rowOfBrick(state.wonder.length - 1),
        ...(irrigates ? { irrigates } : {}),
        ...(hasPolders && after !== before ? { floods: after } : {})
    }
}

// Boats docked at a polder lie on it once it floods (&Cetera, Polder).
function launchStranded(state: State) {
    const land = state.land()
    for (const transporter of state.transporters) {
        if (transporter.dock !== undefined && land.isSea(tileOf(transporter.place))) {
            delete transporter.dock
        }
    }
}

export function isWonderComplete(state: State): boolean {
    if (state.solo) return false
    return state.wonder.length >= LAST_BRICK[state.players.length]
}

export function isLastTurn(state: State): boolean {
    return state.solo ? state.turn >= SOLO_TURNS : state.neutralBricks >= state.lastNeutralBrick
}

// Those who play before a player and could still lay a brick, now or with what they bring home.
export function rivalsAtWonder(
    state: State,
    playerId: string,
    land: Land = state.land()
): string[] {
    return state
        .inOrder()
        .slice(0, state.position(playerId))
        .filter((other) => other.phase !== Phase.Wonder || canLayOn(state, other, land))
        .map((other) => other.playerId)
}

export type RowScore = Type.Static<typeof RowScore>
export const RowScore = Type.Object({
    row: Type.Integer(),
    points: Type.Record(Type.String(), Type.Integer())
})

export function wonderScores(state: Pick<State, 'wonder' | 'players'>): RowScore[] {
    const last = state.wonder.length === 0 ? -1 : rowOfBrick(state.wonder.length - 1)
    return WONDER_ROWS.slice(0, last + 1).map((size, row) => {
        const start = startOfRow(row)
        const bricks = state.wonder.slice(start, start + size)
        const colored = bricks.filter((brick) => brick !== null).length
        const points = Object.fromEntries(
            state.players.map(({ playerId }) => {
                const own = bricks.filter((brick) => brick === playerId).length
                return [playerId, colored === 0 ? 0 : Math.floor((own * ROW_POINTS) / colored)]
            })
        )
        return { row, points }
    })
}
