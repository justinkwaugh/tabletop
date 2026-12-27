import { GameResult } from '@tabletop/common'
import { EMPIRES, Empire } from '../components/empires.js'
import { CONNECTIONS, REGIONS } from '../components/regions.js'
import { Capability, Headline } from '../components/khyberKnives.js'
import { TOPPLES, isTopple } from '../components/cards.js'
import type { Rules } from '../definition/gameConfig.js'
import type { HydratedPaxGameState, PaxProjectedState } from './gameState.js'
import { FinaleReason } from './gameState.js'
import { influence, leaders, ratings, supremeEmpire } from './influence.js'
import { lapsingCards } from './market.js'
import type { HydratedPaxPlayerState } from './playerState.js'
import { TaskKind, type Task } from './tasks.js'

export const SOLE_LOYALIST_BONUS = 2

// Rule I1.4: a point for each influence in the supreme empire, and two more for its only loyalist.
export function victoryPoints(state: HydratedPaxGameState, empire: Empire): Record<string, number> {
    const loyal = state.loyalPlayers(empire)
    return Object.fromEntries(
        state.players.map((player) => {
            const bonus = loyal.length === 1 && loyal[0] === player ? SOLE_LOYALIST_BONUS : 0
            return [player.playerId, influence(state, player, empire) + bonus]
        })
    )
}

function finish(
    state: HydratedPaxGameState,
    reason: FinaleReason,
    score: (player: HydratedPaxPlayerState) => number,
    empire?: Empire
) {
    const ranked = ratings(state.players, score)
    const winners = leaders(ranked)
    state.finale = {
        reason,
        ...(empire ? { empire } : {}),
        standings: ranked.map((rating) => ({
            playerId: rating.player.playerId,
            score: rating.score,
            stars: rating.stars,
            rupees: rating.rupees
        }))
    }
    state.winningPlayerIds = winners.map((player) => player.playerId)
    state.result = winners.length === 1 ? GameResult.Win : GameResult.Draw
}

// Rule H4.2: one cube and one cylinder of each color stay on each region and connection, and
// every Afghan cylinder.
function thinOut(state: HydratedPaxGameState) {
    const spared = state.players.filter((player) =>
        player.commands(Capability.LogisticalInnovations)
    )
    for (const empire of EMPIRES) {
        if (empire === Empire.Afghan) continue
        if (spared.some((player) => player.loyalty === empire)) continue
        for (const region of REGIONS) {
            state.addArmies(region, empire, -Math.max(0, state.armies(region, empire) - 1))
        }
        for (const connection of CONNECTIONS) {
            state.addRoads(connection, empire, -Math.max(0, state.roads(connection, empire) - 1))
        }
    }
    for (const player of state.players) {
        if (spared.includes(player)) continue
        const { playerId } = player
        for (const region of REGIONS) {
            state.addTribes(region, playerId, -Math.max(0, state.tribes(region, playerId) - 1))
        }
    }
}

function clearUnits(state: HydratedPaxGameState) {
    state.units = { armies: {}, roads: {}, tribes: {} }
    for (const player of state.players) for (const card of player.tableau) card.spies = []
}

// Rule J7.3.1: a purge and a honeymoon take every capability still asleep, and what a Headline had
// put in force until this Topple ends once they are over.
function turnPage(state: HydratedPaxGameState) {
    for (const player of state.players) {
        const kept = player.capabilities ?? []
        state.discards.push(...kept.flatMap(({ cardId, awake }) => (awake ? [] : [cardId])))
        if (player.capabilities) player.capabilities = kept.filter(({ awake }) => awake)
    }
    if (state.headlines?.some(({ cardId }) => cardId !== Headline.BadWeather)) {
        state.tasks.push({ kind: TaskKind.Aftermath })
    }
}

function inTurnAfter(
    state: HydratedPaxGameState,
    playerId: string,
    kind: TaskKind.Keep | TaskKind.Recall
) {
    const tasks = state.playersAfter(playerId).flatMap((id): Task[] => [
        { kind, playerId: id },
        { kind: TaskKind.Shed, playerId: id }
    ])
    state.tasks.unshift(...tasks)
}

// Every Topple that was bought or slipped away is among the discards.
export function topplesGone(state: Pick<PaxProjectedState, 'discards'>): number {
    return state.discards.filter(isTopple).length
}

// Whether the next Topple to be bought or to slip away is the last.
function isLast(state: HydratedPaxGameState): boolean {
    return topplesGone(state) === TOPPLES.length - 1
}

// Whether the last Topple would slip off the market if the turn ended now, and the game end with it.
export function endTurnEndsGame(state: HydratedPaxGameState): boolean {
    const lapsing = lapsingCards(state.market).filter(({ card }) => isTopple(card.cardId))
    return lapsing.length > 0 && topplesGone(state) + lapsing.length === TOPPLES.length
}

// Whether a Topple bought now would end the game, given the empire it would find supreme.
export function toppleEndsGame(
    state: HydratedPaxGameState,
    rules: Rules,
    empire: Empire | undefined
): boolean {
    if (isLast(state)) return true
    return empire !== undefined && (!rules.nationBuilding || empire === state.lastSupreme)
}

// Rules H1–H5 and I1: what a bought Topple does. The game is over once the state has a finale.
export function resolveTopple(
    state: HydratedPaxGameState,
    rules: Rules,
    cardId: number,
    buyerId: string
): { empire?: Empire; points?: Record<string, number> } {
    const empire = supremeEmpire(state)
    const ends = toppleEndsGame(state, rules, empire)
    const points = rules.nationBuilding && empire ? victoryPoints(state, empire) : undefined
    const resolved = { ...(empire ? { empire } : {}), ...(points ? { points } : {}) }
    state.lastSupreme = empire
    state.discards.push(cardId)
    if (points) for (const player of state.players) player.points += points[player.playerId]

    if (rules.nationBuilding) {
        if (ends) {
            finish(state, FinaleReason.Points, (player) => player.points, empire)
        } else if (empire) {
            clearUnits(state)
            inTurnAfter(state, buyerId, TaskKind.Recall)
            turnPage(state)
        } else {
            thinOut(state)
            inTurnAfter(state, buyerId, TaskKind.Keep)
            turnPage(state)
        }
        return resolved
    }
    if (empire) {
        finish(state, FinaleReason.Supremacy, (player) => influence(state, player, empire), empire)
    } else if (ends) {
        finish(state, FinaleReason.LastToppleFailed, () => 0)
    } else {
        thinOut(state)
        inTurnAfter(state, buyerId, TaskKind.Keep)
    }
    return resolved
}

// Rule F1: a Topple that slips off the market has no effect, but the last one ends the game.
export function lapseTopple(state: HydratedPaxGameState, rules: Rules, cardId: number) {
    const last = isLast(state)
    state.discards.push(cardId)
    if (!last) return
    if (rules.nationBuilding) finish(state, FinaleReason.Points, (player) => player.points)
    else finish(state, FinaleReason.LastToppleFailed, () => 0)
}
