import * as Type from 'typebox'
import {
    assertExists,
    BaseConfigurator,
    ConfigOptionType,
    type GameConfig,
    type GameConfigOptions
} from '@tabletop/common'

export enum Length {
    Standard = 'Standard',
    Short = 'Short'
}

// Cards put back in the box unseen at the start: at least three, or 25 for a shorter game.
const SET_ASIDE: Record<Length, number> = {
    [Length.Standard]: 3,
    [Length.Short]: 25
}

export type ZarcanaGameConfig = Type.Static<typeof ZarcanaGameConfig>
export const ZarcanaGameConfig = Type.Object({
    length: Type.Optional(Type.Enum(Length)),
    extraCards: Type.Optional(Type.Boolean())
})

export const ZarcanaGameConfigOptions: GameConfigOptions = [
    {
        id: 'length',
        type: ConfigOptionType.List,
        name: 'Game length',
        description:
            'How many cards are put back in the box unseen at the start: three as the rules give, or 25 for a shorter game.',
        default: Length.Standard,
        options: [
            {
                name: 'Standard',
                value: Length.Standard,
                description: 'Three cards are set aside unseen.'
            },
            {
                name: 'Short',
                value: Length.Short,
                description: '25 cards are set aside unseen, so the deck runs out sooner.'
            }
        ],
        alwaysShow: true
    },
    {
        id: 'extraCards',
        type: ConfigOptionType.Boolean,
        name: 'The Gateway and the Doppelganger',
        description:
            'Two cards many tarot decks carry besides the 78: the Gateway teleports a pyramid to another territory, and the Doppelganger has the power and value of the last card discarded.',
        default: false
    }
]

export class ZarcanaConfigurator extends BaseConfigurator {
    schema = ZarcanaGameConfig
    options = ZarcanaGameConfigOptions
}

export function lengthFromConfig(config: GameConfig): Length {
    if (config.length === undefined) return Length.Standard
    const found = Object.values(Length).find((known) => known === config.length)
    assertExists(found, `Unknown game length ${String(config.length)}`)
    return found
}

export function setAsideCount(config: GameConfig): number {
    return SET_ASIDE[lengthFromConfig(config)]
}

export function extraCardsFromConfig(config: GameConfig): boolean {
    if (config.extraCards === undefined) return false
    if (typeof config.extraCards !== 'boolean') {
        throw Error(`Unknown extra cards setting ${String(config.extraCards)}`)
    }
    return config.extraCards
}
