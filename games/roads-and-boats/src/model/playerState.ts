import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState } from '@tabletop/common'
import { Subject } from '../components/research.js'
import { PlaceId } from './land.js'
import { Phase } from './phases.js'
import { TileId } from './tiles.js'

export type RoadsAndBoatsPlayerState = Type.Static<typeof RoadsAndBoatsPlayerState>
export const RoadsAndBoatsPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            home: Type.Optional(PlaceId),
            research: Type.Array(Type.Enum(Subject)),
            freshResearch: Type.Array(Type.Enum(Subject)),
            transportersMade: Type.Integer(),
            offersMade: Type.Integer(),
            phase: Type.Enum(Phase),
            acceptsOrder: Type.Boolean(),
            // Has done something in this phase.
            begun: Type.Boolean(),
            waitingFor: Type.Array(Type.String()),
            waitingOn: Type.Array(TileId),
            skipsWonder: Type.Boolean(),
            bricksBought: Type.Integer(),
            debt: Type.Integer()
        })
    ])
)

const RoadsAndBoatsPlayerStateValidator = Compile(RoadsAndBoatsPlayerState)

export class HydratedRoadsAndBoatsPlayerState
    extends Hydratable<typeof RoadsAndBoatsPlayerState>
    implements RoadsAndBoatsPlayerState
{
    declare playerId: string
    declare color: Color
    declare home?: PlaceId
    declare research: Subject[]
    declare freshResearch: Subject[]
    declare transportersMade: number
    declare offersMade: number
    declare phase: Phase
    declare acceptsOrder: boolean
    declare begun: boolean
    declare waitingFor: string[]
    declare waitingOn: TileId[]
    declare skipsWonder: boolean
    declare bricksBought: number
    declare debt: number

    constructor(data: RoadsAndBoatsPlayerState) {
        super(data, RoadsAndBoatsPlayerStateValidator)
    }

    knows(subject: Subject): boolean {
        return this.research.includes(subject)
    }

    startTurn(phase: Phase) {
        this.startPhase(phase)
        this.freshResearch = []
        this.skipsWonder = false
        this.bricksBought = 0
    }

    startPhase(phase: Phase) {
        this.phase = phase
        this.acceptsOrder = false
        this.begun = false
        this.stopWaiting()
    }

    waitFor(playerIds: readonly string[], tiles: readonly TileId[]) {
        this.waitingFor = [...playerIds]
        this.waitingOn = [...tiles]
    }

    stopWaiting() {
        this.waitFor([], [])
    }

    nextOfferId(): string {
        this.offersMade += 1
        return `${this.playerId}#${this.offersMade}`
    }
}
