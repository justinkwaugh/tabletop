import { EMPLOYEES, employeeDefinition, type EmployeeType } from '@tabletop/food-chain-magnate'
import { DEPARTMENT_ORDER } from './staff.js'

export type CareerNode = { type: EmployeeType; next: CareerNode[] }

export type Rung = { type: EmployeeType; sides: EmployeeType[] }

export type Career = { tree: CareerNode; ladder?: Rung[] }

export type CareerChart = {
    careers: Career[]
    ends: EmployeeType[]
}

function grow(type: EmployeeType): CareerNode {
    return { type, next: employeeDefinition(type).trainsTo.map(grow) }
}

function climb(node: CareerNode): Rung[] | undefined {
    const onward = node.next.filter((kid) => kid.next.length > 0)
    if (onward.length > 1) return undefined
    const department = employeeDefinition(node.type).department
    const following =
        onward.at(0) ??
        node.next.find((kid) => employeeDefinition(kid.type).department === department)
    const rung = {
        type: node.type,
        sides: node.next.filter((kid) => kid !== following).map((kid) => kid.type)
    }
    if (!following) return [rung]
    const above = climb(following)
    return above ? [rung, ...above] : undefined
}

function ladderOf(tree: CareerNode): Rung[] | undefined {
    const rungs = climb(tree)
    return rungs?.some((rung) => rung.sides.length > 0) ? rungs : undefined
}

function departmentRank(type: EmployeeType): number {
    return DEPARTMENT_ORDER.indexOf(employeeDefinition(type).department)
}

export function careerChart(): CareerChart {
    const roots = EMPLOYEES.filter(
        (employee) => !EMPLOYEES.some((other) => other.trainsTo.includes(employee.type))
    )
        .map((employee) => employee.type)
        .toSorted((a, b) => departmentRank(a) - departmentRank(b))
    return {
        careers: roots
            .filter((type) => employeeDefinition(type).trainsTo.length > 0)
            .map(grow)
            .map((tree) => ({ tree, ladder: ladderOf(tree) })),
        ends: roots.filter((type) => employeeDefinition(type).trainsTo.length === 0)
    }
}
