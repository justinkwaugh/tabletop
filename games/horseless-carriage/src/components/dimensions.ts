import * as Type from 'typebox'

export enum Dimension {
    Reliability = 'reliability',
    Speed = 'speed',
    Design = 'design',
    Range = 'range',
    Safety = 'safety'
}

export const DIMENSIONS = [
    Dimension.Reliability,
    Dimension.Speed,
    Dimension.Design,
    Dimension.Range,
    Dimension.Safety
] as const

export const DIMENSION_NAMES: Record<Dimension, string> = {
    [Dimension.Reliability]: 'Reliability',
    [Dimension.Speed]: 'Speed',
    [Dimension.Design]: 'Design',
    [Dimension.Range]: 'Range',
    [Dimension.Safety]: 'Safety'
}

export type Specs = Type.Static<typeof Specs>
export const Specs = Type.Object({
    [Dimension.Reliability]: Type.Integer(),
    [Dimension.Speed]: Type.Integer(),
    [Dimension.Design]: Type.Integer(),
    [Dimension.Range]: Type.Integer(),
    [Dimension.Safety]: Type.Integer()
})

export function specsOf(value: (dimension: Dimension) => number): Specs {
    return {
        [Dimension.Reliability]: value(Dimension.Reliability),
        [Dimension.Speed]: value(Dimension.Speed),
        [Dimension.Design]: value(Dimension.Design),
        [Dimension.Range]: value(Dimension.Range),
        [Dimension.Safety]: value(Dimension.Safety)
    }
}
