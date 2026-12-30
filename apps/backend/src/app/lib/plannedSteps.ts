import { GameAction } from '@tabletop/common'
import { Type } from 'typebox'
import { Compile } from 'typebox/compile'
import * as Value from 'typebox/value'
import { InvalidActionError } from './errors.js'

const PlannedSteps = Type.Array(GameAction)
const validator = Compile(PlannedSteps)

/** The wire form carries dates as strings. The Actions keep the fields their title gives them. */
export function plannedSteps(steps: unknown): GameAction[] {
    const converted = Value.Convert(PlannedSteps, steps)
    if (!validator.Check(converted)) {
        const [error] = validator.Errors(converted)
        throw new InvalidActionError({
            actionType: 'plan',
            problem: error ? `${error.instancePath} ${error.message}` : 'invalid'
        })
    }
    return converted
}
