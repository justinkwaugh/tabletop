import type { HydratedFeudumGameState, SpaceId } from '@tabletop/feudum'
import { gonePlace, type GonePlace } from '$lib/utils/stepMarkShapes.js'
import { boardMarks } from './boardMarks.js'
import { stepBox } from './stepFrame.js'
import { stepMarks, type GonePiece, type StepMarks } from './stepMarks.js'
import type { StepShown } from './stepShown.js'

export interface Left {
    readonly spaceId: SpaceId
    readonly gone: readonly GonePiece[]
    readonly place: GonePlace
}

export interface ShownMarks extends StepMarks {
    /** Another step's or entry's marks are drawn anew, even on the same spaces. */
    readonly key: string
    readonly left: readonly Left[]
}

/** `spaces` are those told to who looks, and `pixel` the board units of one px. */
export function marksOfStep(
    { told, playerId }: StepShown,
    spaces: readonly SpaceId[],
    state: HydratedFeudumGameState,
    pixel: number
): ShownMarks {
    const marks = stepMarks(told.actions, spaces, playerId)
    const lost = marks.spaces.filter(({ gone }) => gone.length > 0)
    const standing = lost.length > 0 ? boardMarks(state) : { kept: [], spared: [] }
    return {
        ...marks,
        key: told.id,
        left: lost.map(({ spaceId, gone }) => ({
            spaceId,
            gone,
            place: gonePlace(spaceId, gone.length, standing, stepBox(spaceId), pixel)
        }))
    }
}
