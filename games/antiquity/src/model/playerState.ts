import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState, Visibility } from '@tabletop/common'
import { CityPlan, HydratedCityPlan, noWork } from './cityPlan.js'
import { Estate, HydratedEstate, copyEstate } from './estate.js'

export type PollutionDuty = Type.Static<typeof PollutionDuty>
export const PollutionDuty = Type.Object({
    amount: Type.Integer(),
    // Players who pollute at the same time share a wave. One who must wait has none.
    wave: Type.Optional(Type.Integer())
})

export type AntiquityPlayerState = Type.Static<typeof AntiquityPlayerState>
export const AntiquityPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            // What everyone can see. While a player builds, their own changes are in `plan`.
            estate: Estate,
            plan: Visibility.protect(Type.Optional(CityPlan), {
                policy: Visibility.Policy.Owner
            }),
            gravesDue: Type.Integer(),
            pollution: Type.Optional(PollutionDuty),
            eliminatedRound: Type.Optional(Type.Integer()),
            offersMade: Type.Optional(Type.Integer())
        })
    ])
)

export const AntiquityProjectedPlayerState = Visibility.createProjectionSchema(AntiquityPlayerState)
export type AntiquityProjectedPlayerState = Type.Static<typeof AntiquityProjectedPlayerState>
const AntiquityProjectedPlayerStateValidator = Compile(AntiquityProjectedPlayerState)

export class HydratedAntiquityPlayerState
    extends Hydratable<typeof AntiquityProjectedPlayerState>
    implements AntiquityProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare estate: HydratedEstate
    declare plan?: HydratedCityPlan
    declare gravesDue: number
    declare pollution?: PollutionDuty
    declare eliminatedRound?: number
    declare offersMade?: number

    constructor(data: AntiquityProjectedPlayerState) {
        super(data, AntiquityProjectedPlayerStateValidator)
        this.estate = new HydratedEstate(data.estate)
        if (data.plan) this.plan = new HydratedCityPlan(data.plan)
    }

    get isEliminated(): boolean {
        return this.eliminatedRound !== undefined
    }

    get hasCities(): boolean {
        return this.estate.cityIds.length > 0
    }

    get cities(): HydratedEstate {
        return this.plan?.estate ?? this.estate
    }

    // Counted for each player, so that Undo of one player's offer leaves the ids of the others' alone.
    nextOfferId(): string {
        this.offersMade = (this.offersMade ?? 0) + 1
        return `${this.playerId}#${this.offersMade}`
    }

    startPlan(): HydratedCityPlan {
        this.plan ??= new HydratedCityPlan({
            estate: copyEstate(this.estate),
            work: noWork(),
            freeHousesBelow: []
        })
        return this.plan
    }
}
