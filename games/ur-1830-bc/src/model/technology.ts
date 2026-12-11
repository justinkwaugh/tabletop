import { assertExists } from '@tabletop/common'
import {
    CREWS_LEAVING_AT,
    CardUse,
    ERAS,
    ERA_DEFINITIONS,
    Era,
    TOKENS_PER_STATE,
    WaterworkKind,
    cardPrice,
    tokenFigure,
    type Figure
} from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import { NationId } from '../components/nations.js'
import { NationStatus, type Crew, type HydratedUrGameState } from './gameState.js'

// Waterworks and digging crews: the most primitive cards must be bought first.
export function availableEra(state: Pick<HydratedUrGameState, 'cardsLeft'>): Era {
    const era = ERAS.find((candidate) => {
        const cards = ERA_DEFINITIONS[candidate].cards
        return cards === undefined || state.cardsLeft[candidate - 1] > 0
    })
    assertExists(era, 'The Millennium stack never runs out')
    return era
}

export function currentCardPrice(state: HydratedUrGameState, use: CardUse): number {
    return cardPrice(availableEra(state), use)
}

export function crewPrice(state: HydratedUrGameState): number {
    return currentCardPrice(state, CardUse.Crew)
}

export function tokensLeft(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    era: Era,
    kind: WaterworkKind
): number {
    const figure = tokenFigure(era, kind)
    const placed = state.waterworks.filter(
        (waterwork) =>
            waterwork.kingdomId === kingdomId &&
            tokenFigure(waterwork.era, waterwork.kind) === figure
    ).length
    return (TOKENS_PER_STATE[figure] ?? 0) - placed
}

export type EraDawn = {
    era: Era
    crewsLeft: { kingdomId: KingdomId; crewId: string }[]
    dissolved: NationId[]
}

// Takes the next card from the stack; the first card of a set starts a new era.
export function drawCard(state: HydratedUrGameState): { era: Era; dawn?: EraDawn } {
    const era = availableEra(state)
    if (ERA_DEFINITIONS[era].cards !== undefined) {
        state.cardsLeft[era - 1] -= 1
    }
    if (era <= state.era) return { era }
    state.era = era
    return { era, dawn: dawnOfEra(state, era) }
}

// Dawn of a new era: old crews leave; at the fourth era every independent nation dissolves.
function dawnOfEra(state: HydratedUrGameState, era: Era): EraDawn {
    const leaving = CREWS_LEAVING_AT[era]
    const crewsLeft: EraDawn['crewsLeft'] = []
    if (leaving !== undefined) {
        for (const kingdom of state.kingdoms) {
            for (const crew of kingdom.crews.filter((candidate) => candidate.era === leaving)) {
                crewsLeft.push({ kingdomId: kingdom.id, crewId: crew.id })
            }
            kingdom.crews = kingdom.crews.filter((crew) => crew.era !== leaving)
        }
    }
    const dissolved: NationId[] = []
    if (era === Era.Four) {
        for (const nation of state.nations) {
            if (nation.status !== NationStatus.Dissolved) {
                dissolveNation(state, nation.id)
                dissolved.push(nation.id)
            }
        }
    }
    return { era, crewsLeft, dissolved }
}

export function dissolveNation(state: HydratedUrGameState, nationId: NationId) {
    const nation = state.nation(nationId)
    nation.status = NationStatus.Dissolved
    delete nation.ownerPlayerId
    delete nation.ownerKingdomId
}

export function hireCrew(state: HydratedUrGameState, kingdomId: KingdomId, era: Era): Crew {
    const crew: Crew = { id: `crew-${state.nextCrewNumber}`, era, dug: false }
    state.nextCrewNumber += 1
    state.kingdom(kingdomId).crews.push(crew)
    return crew
}

export function crewCanals(era: Era): Figure {
    return ERA_DEFINITIONS[era].crew.canals
}

export function ownsEridu(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    const eridu = state.nation(NationId.Eridu)
    return eridu.status === NationStatus.Assimilated && eridu.ownerKingdomId === kingdomId
}

// Canal maintenance: an active state needs a digging crew at the end of its turn, unless it has
// assimilated Eridu.
export function hasMaintenance(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    return state.kingdom(kingdomId).crews.length > 0 || ownsEridu(state, kingdomId)
}
