import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, Hydratable, PlayerState, Visibility, assertExists } from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'

export const CEO = 'ceo'

export type Employee = Type.Static<typeof Employee>
export const Employee = Type.Object({
    id: Type.String(),
    type: Type.Enum(EmployeeType),
    // A card a milestone gave for good, on which no salary is ever due.
    unpaid: Type.Optional(Type.Boolean())
})

export type FoodChainPlayerState = Type.Static<typeof FoodChainPlayerState>
export const FoodChainPlayerState = Type.Evaluate(
    Type.Intersect([
        PlayerState,
        Type.Object({
            cash: Type.Integer({ minimum: 0 }),
            employees: Type.Array(Employee),
            // The employees at work this turn, once every structure has been opened.
            working: Type.Array(Type.String()),
            previousWorking: Type.Array(Type.String()),
            // The structure a player has settled on while the others are still choosing.
            structure: Visibility.protect(Type.Optional(Type.Array(Type.String())), {
                policy: Visibility.Policy.Owner
            }),
            goods: Goods,
            milestones: Type.Array(Type.Enum(MilestoneId)),
            // Hires made this turn by each recruiter's id, the CEO's under 'ceo'.
            recruits: Type.Record(Type.String(), Type.Integer({ minimum: 1 })),
            // The employees hired this turn who are still with the chain, in the order hired.
            hired: Type.Array(Type.String()),
            // What the player has earned at dinnertime this turn.
            earned: Type.Integer(),
            reserve: Visibility.protect(Type.Optional(Type.Integer()), {
                policy: Visibility.Policy.Owner
            }),
            // Every chosen reserve card, for a player allowed to look at them.
            reservesSeen: Visibility.protect(Type.Optional(Type.Array(Type.Integer())), {
                policy: Visibility.Policy.Owner
            })
        })
    ])
)

export const FoodChainProjectedPlayerState = Visibility.createProjectionSchema(FoodChainPlayerState)
export type FoodChainProjectedPlayerState = Type.Static<typeof FoodChainProjectedPlayerState>
const FoodChainProjectedPlayerStateValidator = Compile(FoodChainProjectedPlayerState)

export class HydratedFoodChainPlayerState
    extends Hydratable<typeof FoodChainProjectedPlayerState>
    implements FoodChainProjectedPlayerState
{
    declare playerId: string
    declare color: Color
    declare cash: number
    declare employees: Employee[]
    declare working: string[]
    declare previousWorking: string[]
    declare structure?: string[]
    declare goods: Goods
    declare milestones: MilestoneId[]
    declare recruits: Record<string, number>
    declare hired: string[]
    declare earned: number
    declare reserve?: number
    declare reservesSeen?: number[]

    constructor(data: FoodChainProjectedPlayerState) {
        super(data, FoodChainProjectedPlayerStateValidator)
    }

    employee(id: string): Employee {
        const employee = this.employees.find((candidate) => candidate.id === id)
        assertExists(employee, `Player ${this.playerId} has no employee ${id}`)
        return employee
    }

    has(milestone: MilestoneId): boolean {
        return this.milestones.includes(milestone)
    }

    isWorking(employeeId: string): boolean {
        return this.working.includes(employeeId)
    }

    workers(): Employee[] {
        return this.working.map((id) => this.employee(id))
    }

    workersOf(type: EmployeeType): Employee[] {
        return this.workers().filter((employee) => employee.type === type)
    }

    countHire(recruiterId: string) {
        this.recruits[recruiterId] = (this.recruits[recruiterId] ?? 0) + 1
    }

    takeBackHire(recruiterId: string) {
        const made = this.recruits[recruiterId]
        assertExists(made, `${recruiterId} has hired nobody this turn`)
        if (made === 1) delete this.recruits[recruiterId]
        else this.recruits[recruiterId] = made - 1
    }

    hiresMade(): number {
        return Object.values(this.recruits).reduce((total, hires) => total + hires, 0)
    }
}
