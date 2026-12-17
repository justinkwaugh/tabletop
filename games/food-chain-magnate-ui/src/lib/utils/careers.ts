import {
    EMPLOYEES,
    employeeDefinition,
    nextCards,
    type EmployeeType,
    type InPlay
} from '@tabletop/food-chain-magnate'
import { DEPARTMENT_ORDER } from './staff.js'

export type CareerNode = { type: EmployeeType; next: CareerNode[] }

export type Rung = { type: EmployeeType; sides: EmployeeType[] }

// A card several cards of one career train into is shown once, beside the career.
export type Joined = { type: EmployeeType; from: EmployeeType[] }

export type Career = { tree: CareerNode; ladder?: Rung[]; joined: Joined[] }

export type CareerChart = {
    careers: Career[]
    ends: EmployeeType[]
    // The careers again, dealt over two columns of about the same height.
    columns: [Career[], Career[]]
}

// The cards a card trains into that train no further share one row; each of the others starts
// a row of its own.
export type Arms = { onward: CareerNode[]; last: EmployeeType[] }

export function armsOf(node: CareerNode): Arms {
    return {
        onward: node.next.filter((kid) => kid.next.length > 0),
        last: node.next.filter((kid) => kid.next.length === 0).map((kid) => kid.type)
    }
}

function rowsOf(node: CareerNode): number {
    const { onward, last } = armsOf(node)
    const rows = onward.reduce((sum, kid) => sum + rowsOf(kid), 0) + (last.length > 0 ? 1 : 0)
    return Math.max(1, rows)
}

function heightOf(career: Career): number {
    return (career.ladder?.length ?? rowsOf(career.tree)) + career.joined.length
}

function deal(careers: readonly Career[]): [Career[], Career[]] {
    const columns: [Career[], Career[]] = [[], []]
    const heights = [0, 0]
    for (const career of careers) {
        const side = heights[1] < heights[0] ? 1 : 0
        columns[side].push(career)
        heights[side] += heightOf(career)
    }
    return columns
}

function grow(type: EmployeeType, inPlay: InPlay, joined: ReadonlySet<EmployeeType>): CareerNode {
    return {
        type,
        next: nextCards(type, inPlay)
            .filter((next) => !joined.has(next))
            .map((next) => grow(next, inPlay, joined))
    }
}

function cardsOf(node: CareerNode): EmployeeType[] {
    return [node.type, ...node.next.flatMap(cardsOf)]
}

function climb(node: CareerNode): Rung[] | undefined {
    const onward = node.next.filter((kid) => kid.next.length > 0)
    if (onward.length > 1) return undefined
    const department = employeeDefinition(node.type).department
    const colleagues = node.next.filter(
        (kid) => employeeDefinition(kid.type).department === department
    )
    const following = onward.at(0) ?? (colleagues.length === 1 ? colleagues[0] : undefined)
    const rung = {
        type: node.type,
        sides: node.next.filter((kid) => kid !== following).map((kid) => kid.type)
    }
    if (!following) return [rung]
    const above = climb(following)
    return above ? [rung, ...above] : undefined
}

// A career is a ladder when more than one of its rungs has other positions beside it; with one
// such rung it reads better as a fork.
function ladderOf(tree: CareerNode): Rung[] | undefined {
    const rungs = climb(tree)
    return rungs && rungs.filter((rung) => rung.sides.length > 0).length > 1 ? rungs : undefined
}

function departmentRank(type: EmployeeType): number {
    return DEPARTMENT_ORDER.indexOf(employeeDefinition(type).department)
}

export function careerChart(inPlay: InPlay): CareerChart {
    const cards = EMPLOYEES.map((employee) => employee.type).filter(inPlay)
    const parentsOf = (type: EmployeeType) =>
        cards.filter((other) => nextCards(other, inPlay).includes(type))
    const joined = new Set(cards.filter((type) => parentsOf(type).length > 1))
    const roots = cards
        .filter((type) => parentsOf(type).length === 0)
        .toSorted((a, b) => departmentRank(a) - departmentRank(b))
    const careers = roots
        .filter((type) => nextCards(type, inPlay).length > 0)
        .map((type) => grow(type, inPlay, joined))
        .map((tree) => {
            const within = new Set(cardsOf(tree))
            return {
                tree,
                ladder: ladderOf(tree),
                joined: [...joined]
                    .map((type) => ({
                        type,
                        from: parentsOf(type).filter((parent) => within.has(parent))
                    }))
                    .filter((entry) => entry.from.length > 0)
            }
        })
    return {
        careers,
        ends: roots.filter((type) => nextCards(type, inPlay).length === 0),
        columns: deal(careers)
    }
}
