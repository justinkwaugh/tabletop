import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import { brandOf, type Brand } from '../components/brands.js'
import { Dimension, Specs } from '../components/dimensions.js'
import { StationType } from '../components/stations.js'
import { Factory, FactoryLayout } from './factory.js'
import { BuildOrder } from './order.js'

export enum BuildStatus {
    Planning = 'planning',
    Submitted = 'submitted',
    // Someone ahead took a tile this plan needs, so its player has to change it.
    Returned = 'returned',
    Built = 'built'
}

export type HorselessPlayerState = Type.Static<typeof HorselessPlayerState>
export const HorselessPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            factory: Factory,
            building: Type.Enum(BuildStatus),
            order: Visibility.protect(Type.Optional(BuildOrder), {
                policy: Visibility.Policy.Owner
            }),
            research: Specs,
            assembly: Type.Integer(),
            gantt: Type.Integer(),
            wealth: Type.Integer(),
            playedCards: Type.Array(Type.String())
        })
    ])
)

export const HorselessProjectedPlayerState = Visibility.createProjectionSchema(HorselessPlayerState)
export type HorselessProjectedPlayerState = Type.Static<typeof HorselessProjectedPlayerState>
const HorselessProjectedPlayerStateValidator = Compile(HorselessProjectedPlayerState)

export class HydratedHorselessPlayerState
    extends Hydratable<typeof HorselessProjectedPlayerState>
    implements HorselessProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare factory: Factory
    declare building: BuildStatus
    declare order?: BuildOrder
    declare research: Specs
    declare assembly: number
    declare gantt: number
    declare wealth: number
    declare playedCards: string[]

    constructor(data: HorselessProjectedPlayerState) {
        super(data, HorselessProjectedPlayerStateValidator)
    }

    get brand(): Brand {
        return brandOf(this.color)
    }

    layout(): FactoryLayout {
        return new FactoryLayout(this.factory)
    }

    countOf(type: StationType): number {
        return this.factory.stations.filter((station) => station.type === type).length
    }

    level(dimension: Dimension): number {
        return this.research[dimension]
    }
}
