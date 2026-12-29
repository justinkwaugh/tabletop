import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlanStanding, PlayerState } from '@tabletop/common'
import { Subject } from '../components/research.js'
import { PlaceId } from './land.js'
import { Phase, canPlanIn } from './phases.js'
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
            // Lets the order of play stand up to the wonder, and there too for whoever waits.
            plansAhead: Type.Optional(Type.Enum(PlanStanding)),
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
    declare plansAhead?: PlanStanding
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
        this.skipsWonder = false
        this.startPhase(phase)
        this.freshResearch = []
        this.bricksBought = 0
    }

    startPhase(phase: Phase) {
        this.phase = phase
        if (!canPlanIn(phase) || this.skipsWonder) delete this.plansAhead
        const isAsked = phase === Phase.Wonder
        if (isAsked && this.plansAhead) this.plansAhead = PlanStanding.CalledBack
        this.acceptsOrder = !isAsked && this.plansAhead !== undefined
        this.begun = false
        this.stopWaiting()
    }

    leaveWonder() {
        this.skipsWonder = true
        delete this.plansAhead
    }

    waitFor(playerIds: readonly string[], tiles: readonly TileId[]) {
        this.waitingFor = [...playerIds]
        this.waitingOn = [...tiles]
    }

    get isWaiting(): boolean {
        return this.plansAhead === PlanStanding.Waits || this.waitingFor.length > 0
    }

    stopWaiting() {
        this.waitFor([], [])
    }

    nextOfferId(): string {
        this.offersMade += 1
        return `${this.playerId}#${this.offersMade}`
    }
}
