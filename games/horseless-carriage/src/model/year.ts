import * as Type from 'typebox'
import { GameResult } from '@tabletop/common'
import { StationType } from '../components/stations.js'
import { GANTT_CLOCK, LAST_GANTT } from '../components/tracks.js'
import { Brochure, brochuresOf } from './dealers.js'
import { Timecard, type HydratedHorselessGameState } from './gameState.js'

export type YearReport = Type.Static<typeof YearReport>
export const YearReport = Type.Object({ year: Type.Integer() })

export type OfficeReport = Type.Static<typeof OfficeReport>
export const OfficeReport = Type.Object({
    players: Type.Array(
        Type.Object({
            playerId: Type.String(),
            ganttBefore: Type.Integer(),
            gantt: Type.Integer(),
            clock: Type.Boolean(),
            brochures: Type.Array(Brochure)
        })
    ),
    timecard: Timecard
})

export function printBrochures(state: HydratedHorselessGameState): OfficeReport {
    const players = state.inEngineeringOrder().map((player) => {
        const ganttBefore = player.gantt
        player.gantt = Math.min(LAST_GANTT, ganttBefore + player.countOf(StationType.Planning))
        const clock = ganttBefore < GANTT_CLOCK && player.gantt >= GANTT_CLOCK
        if (clock) state.tick(1)
        return {
            playerId: player.playerId,
            ganttBefore,
            gantt: player.gantt,
            clock,
            brochures: brochuresOf(state, player)
        }
    })
    return { players, timecard: { ...state.timecard } }
}

export type MarketClose = Type.Static<typeof MarketClose>
export const MarketClose = Type.Object({
    year: Type.Integer(),
    wealth: Type.Record(Type.String(), Type.Integer()),
    isLastYear: Type.Boolean(),
    winnerId: Type.Optional(Type.String())
})

export function closeMarket(state: HydratedHorselessGameState): MarketClose {
    state.windows = []
    const { isLastYear } = state
    const report = {
        year: state.year,
        wealth: Object.fromEntries(state.players.map(({ playerId, wealth }) => [playerId, wealth])),
        isLastYear
    }
    if (!isLastYear) return report
    const winner = state.salesOrder
        .map((playerId) => state.getPlayerState(playerId))
        .reduce((best, player) => (player.wealth > best.wealth ? player : best))
    state.result = GameResult.Win
    state.winningPlayerIds = [winner.playerId]
    state.activePlayerIds = []
    return { ...report, winnerId: winner.playerId }
}
