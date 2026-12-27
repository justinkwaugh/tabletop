import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable } from '@tabletop/common'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { Estate, HydratedEstate, StorageSize } from './estate.js'

export type BuiltBuilding = Type.Static<typeof BuiltBuilding>
export const BuiltBuilding = Type.Object({
    type: Type.Enum(BuildingType),
    house: Type.Optional(Type.Integer()),
    size: Type.Optional(StorageSize),
    saint: Type.Optional(Type.Enum(Saint)),
    payment: Type.Array(Type.Enum(Good))
})

export type BankDeal = Type.Static<typeof BankDeal>
export const BankDeal = Type.Object({
    give: Type.Array(Type.Enum(Good)),
    take: Type.Enum(Good)
})

export type CityReport = Type.Static<typeof CityReport>
export const CityReport = Type.Object({
    built: Type.Array(BuiltBuilding),
    deals: Type.Array(BankDeal),
    gravesCleared: Type.Integer(),
    razed: Type.Optional(Type.Enum(Saint)),
    rearranged: Type.Boolean()
})

// What a player has done so far. The buildings themselves are in the estate, except a cathedral
// that was both built and razed this round.
export type CityWork = Type.Static<typeof CityWork>
export const CityWork = Type.Object({
    built: Type.Array(
        Type.Object({ buildingId: Type.String(), payment: Type.Array(Type.Enum(Good)) })
    ),
    deals: Type.Array(BankDeal),
    gravesCleared: Type.Integer(),
    razed: Type.Optional(
        Type.Object({
            saint: Type.Enum(Saint),
            paidThisRound: Type.Optional(Type.Array(Type.Enum(Good)))
        })
    ),
    rearranged: Type.Boolean()
})

export type CityPlan = Type.Static<typeof CityPlan>
export const CityPlan = Type.Object({
    estate: Estate,
    work: CityWork,
    freeHousesBelow: Type.Array(Type.Integer()),
    hostedTrade: Type.Optional(Type.Literal(true))
})

const CityPlanValidator = Compile(CityPlan)

export function noWork(): CityWork & CityReport {
    return { built: [], deals: [], gravesCleared: 0, rearranged: false }
}

export class HydratedCityPlan extends Hydratable<typeof CityPlan> implements CityPlan {
    declare estate: HydratedEstate
    declare work: CityWork
    declare freeHousesBelow: number[]
    declare hostedTrade?: true

    constructor(data: CityPlan) {
        super(data, CityPlanValidator)
        this.estate = new HydratedEstate(data.estate)
    }

    built(): BuiltBuilding[] {
        const { built, razed } = this.work
        const standing = built.map(({ buildingId, payment }): BuiltBuilding => {
            const { type, house, size, saint } = this.estate.building(buildingId)
            return {
                type,
                payment: [...payment],
                ...(house !== undefined ? { house } : {}),
                ...(size ? { size: { ...size } } : {}),
                ...(saint ? { saint } : {})
            }
        })
        if (!razed?.paidThisRound) return standing
        const { saint, paidThisRound } = razed
        return [{ type: BuildingType.Cathedral, saint, payment: [...paidThisRound] }, ...standing]
    }

    report(): CityReport {
        const { deals, gravesCleared, razed, rearranged } = this.work
        return {
            built: this.built(),
            deals,
            gravesCleared,
            rearranged,
            ...(razed ? { razed: razed.saint } : {})
        }
    }
}
