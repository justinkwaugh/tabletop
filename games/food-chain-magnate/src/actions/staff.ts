import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert, remove } from '@tabletop/common'
import {
    EmployeeType,
    employeeDefinition,
    nextCards,
    withArticle
} from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { CEO_HIRES, HIRES_FOR_MILESTONE } from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import { ActionType } from '../definition/actions.js'
import { WorkStep, type HydratedFoodChainGameState, type WorkTurn } from '../model/gameState.js'
import { reachMilestone } from '../model/milestones.js'
import { CEO, type Employee, type HydratedFoodChainPlayerState } from '../model/playerState.js'
import { trainerSeats, type TrainerSeat } from '../model/shifts.js'
import { giveEmployee, holdsLimited, newEmployee } from '../model/staff.js'
import {
    availableEmployees,
    discountsUnusedHires,
    hiringCapacity,
    recruiterHires
} from '../model/structure.js'
import {
    MilestonesReached,
    PlayerAction,
    assertNoProblem,
    enterStep,
    milestonesSince,
    rulesIn
} from './shared.js'

export type HireMetadata = Type.Static<typeof HireMetadata>
export const HireMetadata = Type.Object({ milestones: MilestonesReached })

export type Hire = Type.Static<typeof Hire>
export const Hire = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Hire),
            playerId: Type.String(),
            employee: Type.Enum(EmployeeType),
            // The recruiter who hires, by employee id; the CEO when none is named.
            recruiterId: Type.Optional(Type.String()),
            metadata: Type.Optional(HireMetadata)
        })
    ])
)

export const HireValidator = Compile(Hire)

export function isHire(action?: GameAction): action is Hire {
    return action?.type === ActionType.Hire
}

export function hiresLeft(player: HydratedFoodChainPlayerState): number {
    return hiringCapacity(player) - player.hiresMade()
}

export function hiresLeftFor(player: HydratedFoodChainPlayerState, recruiter: string): number {
    const capacity = recruiter === CEO ? CEO_HIRES : recruiterHires(player, recruiter)
    return capacity - (player.recruits[recruiter] ?? 0)
}

// Designer ruling (t2692106, t1564805): hires count against the CEO and the recruiting girls
// before any recruiter whose unused hires lower the salaries.
export function nextRecruiter(player: HydratedFoodChainPlayerState): string | undefined {
    const recruiters = player
        .workers()
        .filter((employee) => (employeeDefinition(employee.type).hires ?? 0) > 0)
        .sort(
            (a, b) =>
                (employeeDefinition(a.type).hires ?? 0) - (employeeDefinition(b.type).hires ?? 0)
        )
        .map((employee) => employee.id)
    return [CEO, ...recruiters].find((recruiter) => hiresLeftFor(player, recruiter) > 0)
}

export function trainingsLeft(player: HydratedFoodChainPlayerState, turn: WorkTurn): number {
    return trainerSeats(player).reduce(
        (total, seat) => total + seat.trainings - (turn.trainingsUsed[seat.id] ?? 0),
        0
    )
}

export class HydratedHire extends HydratableAction<typeof Hire> implements Hire {
    declare type: ActionType.Hire
    declare playerId: string
    declare employee: EmployeeType
    declare recruiterId?: string
    declare metadata?: HireMetadata

    constructor(data: Hire) {
        super(data, HireValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const turn = enterStep(state, this.playerId, WorkStep.Recruit)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        assert(
            employeeDefinition(this.employee).entry && state.inPlay(this.employee),
            'That employee cannot be hired'
        )
        const first = nextRecruiter(player)
        assert(first !== undefined, 'You have no hires left')
        const recruiter = this.recruiterId ?? first
        if (recruiter !== CEO) assert(player.isWorking(recruiter), 'That recruiter is not at work')
        assert(hiresLeftFor(player, recruiter) > 0, 'That recruiter has no hires left')
        assert(
            !sparesSalaries(player, recruiter) || sparesSalaries(player, first),
            'The CEO and the recruiting girls must hire first'
        )
        player.countHire(recruiter)
        if (recruiter !== CEO && player.employee(recruiter).type === EmployeeType.RecruitingGirl) {
            reachMilestone(state, player, MilestoneId.FirstRecruitingGirlUsed, rulesIn(context))
        }
        if (state.stockOf(this.employee) > 0) {
            player.hired.push(giveEmployee(state, player, this.employee).id)
        } else {
            assert(
                nextCards(this.employee, state.cardsInPlay()).length > 0 &&
                    trainingsLeft(player, turn) > turn.mustTrain.length,
                'None of those are left, and you cannot train one this turn'
            )
            const hired = newEmployee(state, this.employee)
            player.employees.push(hired)
            turn.mustTrain.push({ employeeId: hired.id, recruiterId: recruiter })
            player.hired.push(hired.id)
        }
        reachHiringMilestone(state, player, turn, rulesIn(context))
        this.metadata = { milestones: milestonesSince(player, held) }
    }
}

function sparesSalaries(player: HydratedFoodChainPlayerState, recruiter: string): boolean {
    return recruiter !== CEO && discountsUnusedHires(player.employee(recruiter).type)
}

// Cards hired from an empty deck count as hires once they have been trained.
function reachHiringMilestone(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    rules: Rules
) {
    if (player.hiresMade() - turn.mustTrain.length >= HIRES_FOR_MILESTONE) {
        reachMilestone(state, player, MilestoneId.FirstToHireThree, rules)
    }
}

// Several trainers may train the same person in a turn.
export function stacksTrainings(player: HydratedFoodChainPlayerState): boolean {
    return (
        player.has(MilestoneId.FirstToPayTwentyInSalaries) ||
        player.has(MilestoneId.FirstHouseBuilt)
    )
}

export const TrainingStep = Type.Object({
    to: Type.Enum(EmployeeType),
    trainerId: Type.String()
})
export type TrainingStep = Type.Static<typeof TrainingStep>

export type TrainMetadata = Type.Static<typeof TrainMetadata>
export const TrainMetadata = Type.Object({
    from: Type.Enum(EmployeeType),
    milestones: MilestonesReached
})

export type Train = Type.Static<typeof Train>
export const Train = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Train),
            playerId: Type.String(),
            employeeId: Type.String(),
            // One entry for each step up, with the trainer whose training action it uses.
            steps: Type.Array(TrainingStep, { minItems: 1 }),
            metadata: Type.Optional(TrainMetadata)
        })
    ])
)

export const TrainValidator = Compile(Train)

export function isTrain(action?: GameAction): action is Train {
    return action?.type === ActionType.Train
}

export function trainingProblem(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    employeeId: string,
    steps: readonly TrainingStep[]
): string | undefined {
    const employee = player.employees.find((candidate) => candidate.id === employeeId)
    if (!employee) return 'That employee is not yours'
    const atWork = player.isWorking(employeeId)
    if (atWork && !player.has(MilestoneId.FirstLemonadeSold)) {
        return 'Only employees on the beach can be trained'
    }
    if (state.isBusy(employeeId)) return 'A marketeer on a campaign cannot be trained'
    const used = { ...turn.trainingsUsed }
    const trainers = [...(turn.trainedBy[employeeId] ?? [])]
    let type = employee.type
    for (const step of steps) {
        if (!nextCards(type, state.cardsInPlay()).includes(step.to)) {
            const trainee = withArticle(employeeDefinition(type).name)
            return `${trainee.charAt(0).toUpperCase()}${trainee.slice(1)} cannot become ${withArticle(employeeDefinition(step.to).name)}`
        }
        // Someone at work is trained only along the line of their own color (rulebook, First
        // lemonade sold).
        if (
            atWork &&
            employeeDefinition(step.to).department !== employeeDefinition(type).department
        ) {
            return 'Someone at work can only train into a card of the same color'
        }
        const trainer = trainerSeats(player).find((seat) => seat.id === step.trainerId)
        const trainings = trainer?.trainings ?? 0
        if (trainings === 0) return 'That trainer is not at work'
        if ((used[step.trainerId] ?? 0) >= trainings) return 'That trainer has no training left'
        const sharesTrainer = trainers.every((id) => id === step.trainerId)
        if (!sharesTrainer && !stacksTrainings(player)) {
            return 'Only one trainer can train the same person in a turn'
        }
        used[step.trainerId] = (used[step.trainerId] ?? 0) + 1
        trainers.push(step.trainerId)
        type = step.to
    }
    return cardProblem(state, player, type)
}

function cardProblem(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    type: EmployeeType
): string | undefined {
    if (state.stockOf(type) === 0) return `No ${employeeDefinition(type).name} is left`
    if (holdsLimited(player, type)) return `You can have only one ${employeeDefinition(type).name}`
    if (type === EmployeeType.Cfo && player.has(MilestoneId.FirstToHaveHundred)) {
        return 'You cannot hire a CFO: your CEO already does that job'
    }
    return undefined
}

// A card passed on the way need not be in the stock; the one arrived at must be.
function trainingLengths(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    type: EmployeeType,
    mostSteps: number
): number[] {
    const lengths = new Set<number>()
    const walk = (from: EmployeeType, steps: number) => {
        if (steps > mostSteps) return
        for (const to of nextCards(from, state.cardsInPlay())) {
            if (cardProblem(state, player, to) === undefined) lengths.add(steps)
            walk(to, steps + 1)
        }
    }
    walk(type, 1)
    return [...lengths].sort((a, b) => a - b)
}

export function takesTraining(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    type: EmployeeType,
    trainings: number
): boolean {
    return trainingLengths(state, player, type, trainings).length > 0
}

// Trainings to hand, and the most of them that those on the beach could take between them.
export type TrainingRoom = { trainings: number; taken: number }

// One trainer trains a person in a turn; with the salaries milestone the trainers work as one.
// The search does not count two people wanting the last card of a kind, so `taken` is never
// too low.
function trainingRoom(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    trainingsLeftByTrainer: readonly number[],
    beach: readonly Employee[]
): TrainingRoom {
    const trainings = trainingsLeftByTrainer.reduce((total, left) => total + left, 0)
    const pooled = stacksTrainings(player)
    const trainers = (pooled ? [trainings] : [...trainingsLeftByTrainer]).filter((left) => left > 0)
    const longest = Math.max(0, ...trainers)
    const lengths = beach
        .map((employee) => trainingLengths(state, player, employee.type, longest))
        .filter((steps) => steps.length > 0)
    const known = new Map<string, number>()
    const best = (index: number, left: readonly number[]): number => {
        if (index === lengths.length) return 0
        const key = `${index}:${left.join(',')}`
        const found = known.get(key)
        if (found !== undefined) return found
        let most = best(index + 1, left)
        left.forEach((room, trainer) => {
            if (room === left[trainer - 1]) return
            for (const steps of lengths[index]) {
                if (steps > room) break
                const after = left.with(trainer, room - steps).sort((a, b) => a - b)
                most = Math.max(most, steps + best(index + 1, after))
            }
        })
        known.set(key, most)
        return most
    }
    return {
        trainings,
        taken: best(
            0,
            trainers.sort((a, b) => a - b)
        )
    }
}

export function draftTraining(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    working: readonly string[]
): TrainingRoom {
    const available = availableEmployees(state, player)
    return trainingRoom(
        state,
        player,
        available
            .filter((employee) => working.includes(employee.id))
            .map((employee) => employeeDefinition(employee.type).trainings ?? 0),
        available.filter((employee) => !working.includes(employee.id))
    )
}

export function turnTraining(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): TrainingRoom {
    return trainingRoom(
        state,
        player,
        trainerSeats(player).map((seat) => seat.trainings - (turn.trainingsUsed[seat.id] ?? 0)),
        availableEmployees(state, player).filter(
            (employee) =>
                !player.isWorking(employee.id) || player.has(MilestoneId.FirstLemonadeSold)
        )
    )
}

export type TrainingTarget = { to: EmployeeType; steps: TrainingStep[]; problem?: string }

export function trainingTargets(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    employee: Employee
): TrainingTarget[] {
    const targets: TrainingTarget[] = []
    const walk = (type: EmployeeType, path: EmployeeType[]) => {
        for (const to of nextCards(type, state.cardsInPlay())) {
            const next = [...path, to]
            const trainers = trainersFor(player, turn, employee.id, next.length)
            if (trainers.length === 0) continue
            const steps = next.map((step, index) => ({ to: step, trainerId: trainers[index] }))
            const problem = trainingProblem(state, player, turn, employee.id, steps)
            targets.push({ to, steps, ...(problem ? { problem } : {}) })
            walk(to, next)
        }
    }
    walk(employee.type, [])
    return targets
}

export function trainees(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): Employee[] {
    return player.employees.filter(
        (employee) =>
            !state.isBusy(employee.id) &&
            trainingTargets(state, player, turn, employee).some((target) => !target.problem)
    )
}

export class HydratedTrain extends HydratableAction<typeof Train> implements Train {
    declare type: ActionType.Train
    declare playerId: string
    declare employeeId: string
    declare steps: TrainingStep[]
    declare metadata?: TrainMetadata

    constructor(data: Train) {
        super(data, TrainValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const turn = enterStep(state, this.playerId, WorkStep.Train)
        const player = state.getPlayerState(this.playerId)
        const problem = trainingProblem(state, player, turn, this.employeeId, this.steps)
        assertNoProblem(problem)
        const employee = player.employee(this.employeeId)
        const held = [...player.milestones]
        const from = employee.type
        const borrowed = turn.mustTrain.find((hire) => hire.employeeId === employee.id)
        if (borrowed) remove(turn.mustTrain, borrowed)
        else state.supply[employee.type] = state.stockOf(employee.type) + 1
        const final = this.steps[this.steps.length - 1].to
        state.supply[final] = state.stockOf(final) - 1
        employee.type = final
        const trainers = turn.trainedBy[employee.id] ?? []
        for (const step of this.steps) {
            turn.trainingsUsed[step.trainerId] = (turn.trainingsUsed[step.trainerId] ?? 0) + 1
            trainers.push(step.trainerId)
        }
        turn.trainedBy[employee.id] = trainers
        for (const step of this.steps) {
            const shop = employeeDefinition(step.to).opensCoffeeShop
            if (shop) turn.coffeeShopsDue[shop.ranged ? 'ranged' : 'anywhere'] += 1
        }
        const seats = trainerSeats(player)
        const byTrainer = this.steps.some(
            (step) =>
                seats.find((seat) => seat.id === step.trainerId)?.employee.type ===
                EmployeeType.Trainer
        )
        if (byTrainer) {
            reachMilestone(state, player, MilestoneId.FirstTrainerUsed, rulesIn(context))
        }
        reachMilestone(state, player, MilestoneId.FirstToTrain, rulesIn(context))
        reachHiringMilestone(state, player, turn, rulesIn(context))
        this.metadata = { from, milestones: milestonesSince(player, held) }
    }
}

// The trainer who wastes the fewest training actions comes first.
export function trainersFor(
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    employeeId: string,
    steps: number
): string[] {
    const left = (seat: TrainerSeat) => seat.trainings - (turn.trainingsUsed[seat.id] ?? 0)
    const trainers = trainerSeats(player)
        .filter((seat) => left(seat) > 0)
        .sort((a, b) => left(a) - left(b))
    const already = turn.trainedBy[employeeId] ?? []
    if (stacksTrainings(player)) {
        const chosen: string[] = []
        for (const trainer of trainers) {
            for (let n = left(trainer); n > 0 && chosen.length < steps; n--) {
                chosen.push(trainer.id)
            }
        }
        return chosen.length === steps ? chosen : []
    }
    const [bound] = already
    const candidate = trainers.find(
        (trainer) => (bound === undefined || trainer.id === bound) && left(trainer) >= steps
    )
    return candidate ? Array.from({ length: steps }, () => candidate.id) : []
}
