import {
    CRAFTSMAN_TILES_PER_TYPE,
    CRAFTSMEN,
    GODS,
    GU_TECHNOLOGY_REQUIREMENT,
    GodId,
    RESOURCE_NAMES,
    SPECIALISTS,
    TRANSPORT_RANGE,
    technologyCard,
    tilesLeft,
    type HydratedZimbabweGameState,
    type SpecialistId,
    type TechnologyCardId
} from '@tabletop/great-zimbabwe'
import { craftsmanArt, godArt, specialistArt, technologyArt } from './art.js'
import { list, signed } from './describe.js'

export type ShownCard =
    | { kind: 'god'; godId: GodId }
    | { kind: 'specialist'; id: SpecialistId }
    | { kind: 'technology'; cardId: TechnologyCardId }

export type CardFact = {
    label: string
    text: string
    piece?: { art: string; width: number; height: number; count: number; left: number }
}

export type CardSheet = {
    name: string
    art: string
    tall: boolean
    holding: string
    holderId?: string
    facts: CardFact[]
}

function onCard(cattle: number): CardFact[] {
    return cattle > 0
        ? [{ label: 'On card', text: `${cattle} cattle, collected with the revenues` }]
        : []
}

function godSheet(state: HydratedZimbabweGameState, godId: GodId): CardSheet {
    const god = GODS[godId]
    const adored = state.adoredGod(godId)
    return {
        name: god.name,
        art: godArt(godId),
        tall: true,
        holding: 'Adored by',
        holderId: adored?.playerId,
        facts: [
            ...onCard(adored?.cattle ?? 0),
            ...(godId === GodId.Ekwensu && state.ekwensuPlaque !== undefined
                ? [{ label: 'Plaque', text: `${state.ekwensuPlaque} cattle left to spend` }]
                : []),
            { label: 'VR', text: signed(god.requirement) },
            { label: 'Power', text: god.power }
        ]
    }
}

function specialistSheet(state: HydratedZimbabweGameState, id: SpecialistId): CardSheet {
    const specialist = SPECIALISTS[id]
    const held = state.specialists.find((candidate) => candidate.id === id)
    return {
        name: specialist.name,
        art: specialistArt(id),
        tall: true,
        holding: 'Taken by',
        holderId: held?.playerId,
        facts: [
            ...onCard(held?.cattle ?? 0),
            { label: 'VR', text: signed(specialist.requirement) },
            { label: 'Power', text: specialist.power }
        ]
    }
}

function technologySheet(state: HydratedZimbabweGameState, cardId: TechnologyCardId): CardSheet {
    const card = technologyCard(cardId)
    const craftsman = CRAFTSMEN[card.type]
    const held = state.technologies.find((technology) => technology.cardId === cardId)
    const left = tilesLeft(state, card.type)
    const gu = held !== undefined && state.adores(held.playerId, GodId.Gu)
    const from = craftsman.input === undefined ? undefined : CRAFTSMEN[craftsman.input]
    const resource = craftsman.pair
        ? `Two different resources within ${TRANSPORT_RANGE} steps, of ${list(craftsman.pair.map((kind) => RESOURCE_NAMES[kind].toLowerCase()))}`
        : `${RESOURCE_NAMES[craftsman.resource]} within ${TRANSPORT_RANGE} steps`
    return {
        name: `${craftsman.name} technology`,
        art: technologyArt(cardId),
        tall: false,
        holding: 'Held by',
        holderId: held?.playerId,
        facts: [
            ...(held
                ? [
                      {
                          label: 'Price',
                          text:
                              held.price === undefined
                                  ? `Set with the first ${craftsman.name.toLowerCase()} placed`
                                  : `${held.price} cattle a good, paid onto this card`
                      }
                  ]
                : []),
            ...onCard(held?.cattle ?? 0),
            {
                label: 'VR',
                text: gu
                    ? `${signed(GU_TECHNOLOGY_REQUIREMENT)} with Gu, not the printed ${signed(card.requirement)}`
                    : signed(card.requirement)
            },
            {
                label: 'Needs',
                text: from
                    ? `${resource}, and a good from any ${from.name.toLowerCase()}`
                    : resource
            },
            {
                label: 'Tile',
                text: `${craftsman.cost} cattle · ${left} of ${CRAFTSMAN_TILES_PER_TYPE} left`,
                piece: {
                    art: craftsmanArt(card.type, false),
                    width: craftsman.width,
                    height: craftsman.height,
                    count: CRAFTSMAN_TILES_PER_TYPE,
                    left
                }
            },
            { label: 'Scores', text: `${craftsman.victoryPoints} VP for each one on the map` }
        ]
    }
}

export function cardSheet(state: HydratedZimbabweGameState, card: ShownCard): CardSheet {
    switch (card.kind) {
        case 'god':
            return godSheet(state, card.godId)
        case 'specialist':
            return specialistSheet(state, card.id)
        case 'technology':
            return technologySheet(state, card.cardId)
    }
}
