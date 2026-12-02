import { Hydratable, PlayerState } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Discipline, SCHOLARS_PER_DISCIPLINE } from '../definition/discipline.js'
import { Color } from '@tabletop/common'

export type PlayerTile = Type.Static<typeof PlayerTile>
export const PlayerTile = Type.Object({})

export type BridgesPlayerState = Type.Static<typeof BridgesPlayerState>
export const BridgesPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            pieces: Type.Record(Type.Enum(Discipline), Type.Number()),
            score: Type.Number()
        })
    ])
)

export const BridgesPlayerStateValidator = Compile(BridgesPlayerState)

export class HydratedBridgesPlayerState
    extends Hydratable<typeof BridgesPlayerState>
    implements BridgesPlayerState
{
    declare playerId: string
    declare color: Color
    declare pieces: Record<Discipline, number>
    declare score: number

    constructor(data: BridgesPlayerState) {
        super(data, BridgesPlayerStateValidator)
    }

    hasPiece(masterType: Discipline) {
        return this.pieces[masterType] > 0
    }

    removePiece(masterType: Discipline) {
        if (this.pieces[masterType] === 0) {
            throw Error(`Player ${this.playerId} has no ${masterType} to remove`)
        }

        this.pieces[masterType]--
    }

    addPiece(masterType: Discipline) {
        this.pieces[masterType]++

        if (this.pieces[masterType] > SCHOLARS_PER_DISCIPLINE) {
            throw Error(`Player ${this.playerId} has too many ${masterType} pieces`)
        }
    }
}
