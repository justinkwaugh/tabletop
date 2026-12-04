import type { Discipline, HydratedBridgesGameState } from '@tabletop/bridges-of-shangri-la'
import { DisciplinesByDepth, type Rank } from './geometry.js'
import { spanKey, Spans, type Span } from './spans.js'

export type BoardScholars = {
    key: string
    village: number
    discipline: Discipline
    playerId: string
    student: boolean
}

// A slot's scholars are keyed by their player too, so a rival's arrival is a new piece.
export function scholarsKey(village: number, discipline: Discipline, playerId: string): string {
    return `${village}-${discipline}-${playerId}`
}

export function boardScholars(state: HydratedBridgesGameState): BoardScholars[] {
    return state.board.villages.flatMap((village, index) =>
        DisciplinesByDepth.flatMap((discipline) => {
            const space = village.spaces[discipline]
            return space
                ? [
                      {
                          key: scholarsKey(index, discipline, space.playerId),
                          village: index,
                          discipline,
                          playerId: space.playerId,
                          student: space.student
                      }
                  ]
                : []
        })
    )
}

export type BoardToken = {
    key: string
    scholarsKey: string
    village: number
    discipline: Discipline
    playerId: string
    rank: Rank
}

export function tokenKey(scholars: string, rank: Rank): string {
    return `${scholars}-${rank}`
}

export function boardTokens(state: HydratedBridgesGameState): BoardToken[] {
    return boardScholars(state).flatMap(({ key, village, discipline, playerId, student }) => {
        const ranks: Rank[] = student ? ['master', 'student'] : ['master']
        return ranks.map((rank) => ({
            key: tokenKey(key, rank),
            scholarsKey: key,
            village,
            discipline,
            playerId,
            rank
        }))
    })
}

export type BoardBridge = { key: string; span: Span }

export function boardBridges(state: HydratedBridgesGameState): BoardBridge[] {
    return Spans.filter(({ villages: [a, b] }) =>
        state.board.villages[a].neighbors.includes(b)
    ).map((span) => ({ key: spanKey(span.villages), span }))
}

export function peacefulVillages(state: HydratedBridgesGameState): number[] {
    return state.board.villages.flatMap((village, index) => (village.stone ? [index] : []))
}
