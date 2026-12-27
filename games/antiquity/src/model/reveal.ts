import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { BuildingType, LIMITED_BUILDINGS } from '../components/buildings.js'
import { addGoods, countGoods } from '../components/goods.js'
import { CityReport, noWork } from './cityPlan.js'
import { piecesIn } from './estate.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'
import { returnOffer } from './trade.js'

export type CityReveal = Type.Static<typeof CityReveal>
export const CityReveal = Type.Object({
    playerId: Type.String(),
    report: CityReport,
    manned: Type.Array(Type.Enum(BuildingType)),
    idleMen: Type.Integer(),
    withdrawn: Type.Array(Type.Enum(BuildingType))
})

export type RevealReport = Type.Static<typeof RevealReport>
export const RevealReport = Type.Object({
    players: Type.Array(CityReveal),
    famineBefore: Type.Integer(),
    famineAfter: Type.Integer()
})

// The last pieces of a kind go by the order of play (the designer): whoever comes later loses the
// newest of theirs and has the cost back.
function withdrawExcess(
    player: HydratedAntiquityPlayerState,
    left: Map<BuildingType, number>
): BuildingType[] {
    const { plan } = player
    if (!plan) return []
    const withdrawn: BuildingType[] = []
    for (const type of LIMITED_BUILDINGS) {
        for (const { buildingId, payment } of plan.work.built) {
            const building = plan.estate.building(buildingId)
            if (building.type !== type) continue
            const available = left.get(type)
            assertExists(available, `The supply of ${type} is counted`)
            const pieces = piecesIn(building)
            if (pieces <= available) {
                left.set(type, available - pieces)
                continue
            }
            plan.estate.buildings = plan.estate.buildings.filter(({ id }) => id !== buildingId)
            plan.work.built = plan.work.built.filter((record) => record.buildingId !== buildingId)
            addGoods(plan.estate.goods, countGoods(payment))
            withdrawn.push(type)
        }
    }
    return withdrawn
}

export function revealCities(state: HydratedAntiquityGameState): RevealReport {
    for (const offer of [...state.offers]) returnOffer(state, offer)
    const left = new Map(state.limitedSupplies().map(({ type, left: count }) => [type, count]))
    const famineBefore = state.famine
    const players = state.contenders().map((player): CityReveal => {
        const withdrawn = withdrawExcess(player, left)
        const report = player.plan?.report() ?? noWork()
        if (player.plan) player.estate = player.plan.estate
        player.plan = undefined
        const count = (type: BuildingType) =>
            report.built.filter((building) => building.type === type).length
        state.famine = Math.max(0, state.famine - count(BuildingType.Fountain))
        state.cathedralsBuilt += count(BuildingType.Cathedral)
        return {
            playerId: player.playerId,
            report,
            manned: player.estate.buildings
                .filter((building) => building.manned)
                .map((building) => building.type),
            idleMen: state.men(player).free,
            withdrawn
        }
    })
    return { players, famineBefore, famineAfter: state.famine }
}

export type OrderReport = Type.Static<typeof OrderReport>
export const OrderReport = Type.Object({
    before: Type.Array(Type.String()),
    after: Type.Array(Type.String()),
    travellers: Type.Record(Type.String(), Type.Integer())
})

export function travellersOf(player: HydratedAntiquityPlayerState): number {
    return player.cities.buildings.filter(
        ({ type, manned }) =>
            manned && (type === BuildingType.CartShop || type === BuildingType.Explorer)
    ).length
}

export function setOrderOfPlay(state: HydratedAntiquityGameState): OrderReport {
    const before = [...state.turnManager.turnOrder]
    const travellers = Object.fromEntries(
        before.map((playerId) => [playerId, travellersOf(state.getPlayerState(playerId))])
    )
    const count = (playerId: string) => travellers[playerId] ?? 0
    const after = before.toSorted((a, b) => count(a) - count(b))
    state.turnManager.turnOrder = after
    return { before, after: [...after], travellers }
}
