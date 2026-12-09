import * as Type from 'typebox'

export enum BirdColor {
    Yellow = 'Yellow',
    Blue = 'Blue'
}

// Yellow plays the rules' orange and moves first.
export const BIRD_COLORS = [BirdColor.Yellow, BirdColor.Blue] as const

export const BIRDS_PER_COLOR = 60
export const BIRD_COUNT = BIRDS_PER_COLOR * BIRD_COLORS.length

// A bird's number: yellow birds are 0-59 and blue 60-119.
export const BirdId = Type.Integer({ minimum: 0, maximum: BIRD_COUNT - 1 })

export function birdColor(id: number): BirdColor {
    return id < BIRDS_PER_COLOR ? BirdColor.Yellow : BirdColor.Blue
}

export function birdIdsOf(color: BirdColor): number[] {
    const first = color === BirdColor.Yellow ? 0 : BIRDS_PER_COLOR
    return Array.from({ length: BIRDS_PER_COLOR }, (_, index) => first + index)
}

export function otherColor(color: BirdColor): BirdColor {
    return color === BirdColor.Yellow ? BirdColor.Blue : BirdColor.Yellow
}
