export const WESTERN_BUILD_VALUE = 25

const FIRST_WESTERN_BUILD_COST = 15
const WESTERN_BUILD_COST_STEP = 5

// Each Western Build already on the board makes the next one $5 dearer.
export function westernBuildCost(builtSoFar: number): number {
    return FIRST_WESTERN_BUILD_COST + WESTERN_BUILD_COST_STEP * builtSoFar
}
