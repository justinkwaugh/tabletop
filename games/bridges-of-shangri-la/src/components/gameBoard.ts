import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable } from '@tabletop/common'
import { Discipline } from '../definition/discipline.js'
import { HydratedVillage, Village } from './village.js'

export type Placement = Type.Static<typeof Placement>
export const Placement = Type.Object({
    masterType: Type.Enum(Discipline),
    village: Type.Number()
})

export type BridgesGameBoard = Type.Static<typeof BridgesGameBoard>
export const BridgesGameBoard = Type.Object({
    villages: Type.Array(Village)
})

export const BridgesGameBoardValidator = Compile(BridgesGameBoard)

export class HydratedBridgesGameBoard
    extends Hydratable<typeof BridgesGameBoard>
    implements BridgesGameBoard
{
    declare villages: HydratedVillage[]

    constructor(data: BridgesGameBoard) {
        super(data, BridgesGameBoardValidator)
        this.villages = data.villages.map((village) => new HydratedVillage(village))
    }

    hasVillage(villageIndex: number) {
        return villageIndex >= 0 && villageIndex < this.villages.length
    }

    numVillagesOccupiedByPlayer(playerId: string) {
        return this.villages.filter((village) => village.numberOfMastersForPlayer(playerId) > 0)
            .length
    }

    numMastersForPlayer(playerId: string) {
        return this.villages.reduce(
            (acc, village) => acc + village.numberOfMastersForPlayer(playerId),
            0
        )
    }

    numStudentsForPlayer(playerId: string) {
        return this.villages.reduce(
            (total, village) => total + village.numberOfStudentsForPlayer(playerId),
            0
        )
    }
}

export function bridgeCount(board: BridgesGameBoard): number {
    return board.villages.reduce((sum, village) => sum + village.neighbors.length, 0) / 2
}
