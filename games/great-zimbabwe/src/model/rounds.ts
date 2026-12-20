import * as Type from 'typebox'
import { GameResult } from '@tabletop/common'
import { ENGAI_INCOME, GodId } from '../components/gods.js'
import type { CultureTurn, HydratedZimbabweGameState } from './gameState.js'
import { startGenerosity } from './generosity.js'
import { winnerOf } from './requirements.js'

export enum Phase {
    Generosity = 'generosity',
    Culture = 'culture'
}

export function startRound(state: HydratedZimbabweGameState) {
    state.rounds.startRound(state.actionCount)
    state.phases.startPhase(Phase.Generosity, state.actionCount)
    startGenerosity(state)
}

function newTurn(): CultureTurn {
    return {
        cardChosen: false,
        specialistsUsed: [],
        monumentsBuilt: [],
        craftsmenPlaced: [],
        monumentsRaised: [],
        started: false
    }
}

export function startCulture(state: HydratedZimbabweGameState) {
    state.phases.endPhase(state.actionCount)
    state.phases.startPhase(Phase.Culture, state.actionCount)
    state.turnManager.restartTurnOrder(state.actionCount)
    state.turn = newTurn()
}

export function startNextTurn(state: HydratedZimbabweGameState) {
    const { playerId } = state.turnManager.endTurn(state.actionCount)
    if (playerId === state.turnManager.turnOrder.at(-1)) {
        state.turn = undefined
        return
    }
    state.turnManager.startNextTurn(state.actionCount)
    state.turn = newTurn()
}

export type Revenue = Type.Static<typeof Revenue>
export const Revenue = Type.Object({
    playerId: Type.String(),
    fromCards: Type.Integer({ minimum: 0 }),
    income: Type.Integer({ minimum: 0 }),
    // Cattle of the income that Engai gives.
    fromEngai: Type.Optional(Type.Integer({ minimum: 1 }))
})

export function highestMonument(state: HydratedZimbabweGameState, playerId: string): number {
    return state.monuments
        .filter((monument) => monument.playerId === playerId)
        .reduce((highest, monument) => Math.max(highest, monument.level), 0)
}

export function engaiIncome(state: HydratedZimbabweGameState, playerId: string): number {
    return state.adores(playerId, GodId.Engai) ? ENGAI_INCOME : 0
}

export function incomeOf(state: HydratedZimbabweGameState, playerId: string): number {
    return highestMonument(state, playerId) + engaiIncome(state, playerId)
}

export function cattleOnCards(state: HydratedZimbabweGameState, playerId: string): number {
    const cards = [...state.technologies, ...state.specialists, ...state.gods]
    return cards
        .filter((card) => card.playerId === playerId)
        .reduce((total, card) => total + card.cattle, 0)
}

export function collectRevenues(state: HydratedZimbabweGameState): Revenue[] {
    const revenues = state.players.map((player) => ({
        playerId: player.playerId,
        fromCards: cattleOnCards(state, player.playerId),
        income: incomeOf(state, player.playerId),
        ...(engaiIncome(state, player.playerId) > 0
            ? { fromEngai: engaiIncome(state, player.playerId) }
            : {})
    }))
    for (const card of [...state.technologies, ...state.specialists, ...state.gods]) card.cattle = 0
    for (const revenue of revenues) {
        state.getPlayerState(revenue.playerId).cattle += revenue.fromCards + revenue.income
    }
    return revenues
}

export function compareMythologies(state: HydratedZimbabweGameState): string | undefined {
    const winnerId = winnerOf(state)
    state.phases.endPhase(state.actionCount)
    state.rounds.endRound(state.actionCount)
    if (winnerId !== undefined) {
        state.winningPlayerIds = [winnerId]
        state.result = GameResult.Win
        state.activePlayerIds = []
        return winnerId
    }
    state.used = {}
    return undefined
}
