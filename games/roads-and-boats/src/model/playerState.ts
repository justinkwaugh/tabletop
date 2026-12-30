import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlanStanding, PlayerState } from '@tabletop/common'
import { SUBJECTS, Subject } from '../components/research.js'
import { PlaceId } from './land.js'
import { Phase } from './phases.js'
import { TileId } from './tiles.js'

// What a player has decided about the wonder by the time they are done with the building phase.
export type WonderChoice = Type.Static<typeof WonderChoice>
export const WonderChoice = Type.Object({
    skipWonder: Type.Optional(Type.Literal(true)),
    // The order of play stands for the wonder too, so nobody waits for the player there.
    letsOrderStand: Type.Optional(Type.Literal(true))
})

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
            plansAhead: Type.Optional(Type.Enum(PlanStanding)),
            // Has planned after the production, and so let the order of play stand until the wonder.
            // Others may have gone by that already, whatever becomes of the plan.
            keepsOrder: Type.Optional(Type.Literal(true)),
            // Is done with the building phase by plan, once nobody can bring anything to build with.
            passesBuilding: Type.Optional(WonderChoice),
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
    declare keepsOrder?: true
    declare passesBuilding?: WonderChoice
    declare skipsWonder: boolean
    declare bricksBought: number
    declare debt: number

    constructor(data: RoadsAndBoatsPlayerState) {
        super(data, RoadsAndBoatsPlayerStateValidator)
    }

    knows(subject: Subject): boolean {
        return this.research.includes(subject)
    }

    // In one order, whichever comes first, so that a plan does not hold up other research.
    learn(subject: Subject) {
        const including = (known: readonly Subject[]) =>
            SUBJECTS.filter((one) => one === subject || known.includes(one))
        this.research = including(this.research)
        this.freshResearch = including(this.freshResearch)
    }

    startTurn(phase: Phase) {
        this.skipsWonder = false
        delete this.plansAhead
        delete this.keepsOrder
        this.startPhase(phase)
        this.freshResearch = []
        this.bricksBought = 0
    }

    startPhase(phase: Phase) {
        this.phase = phase
        if (this.skipsWonder) delete this.plansAhead
        const isAsked = phase === Phase.Wonder
        if (isAsked && this.plansAhead) this.plansAhead = PlanStanding.CalledBack
        this.acceptsOrder = false
        this.begun = false
        delete this.passesBuilding
        this.stopWaiting()
    }

    leaveWonder() {
        this.skipsWonder = true
        delete this.plansAhead
    }

    keepOrder() {
        this.keepsOrder = true
        this.acceptsOrder = true
    }

    // Once somebody has set a new order the player can ask about that one like anybody else.
    get letsOrderStand(): boolean {
        return this.keepsOrder === true && this.acceptsOrder
    }

    // After a failure the phase stays open for the player to see it. A plan that is played out leaves
    // nothing behind in production, which then ends by itself, and whose order alone it let stand.
    endPlan(isFailure: boolean) {
        this.plansAhead = PlanStanding.CalledBack
        if (isFailure) this.begun = true
        else if (this.phase === Phase.Production) delete this.plansAhead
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
