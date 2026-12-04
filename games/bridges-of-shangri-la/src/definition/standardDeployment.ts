import { assertExists } from '@tabletop/common'
import { Discipline } from './discipline.js'

export type Deployment = Record<Discipline, number>

// One guild's villages by discipline, as the rulebook's diagrams (pages 8-10) place them.
const StandardDeployments: Record<number, Deployment[]> = {
    2: [
        {
            [Discipline.Book]: 9,
            [Discipline.Mask]: 7,
            [Discipline.Claw]: 12,
            [Discipline.Eye]: 4,
            [Discipline.Mushroom]: 5,
            [Discipline.Candle]: 3,
            [Discipline.Moon]: 6
        },
        {
            [Discipline.Book]: 7,
            [Discipline.Mask]: 6,
            [Discipline.Claw]: 10,
            [Discipline.Eye]: 12,
            [Discipline.Mushroom]: 3,
            [Discipline.Candle]: 8,
            [Discipline.Moon]: 11
        }
    ],
    3: [
        {
            [Discipline.Book]: 10,
            [Discipline.Mask]: 7,
            [Discipline.Claw]: 9,
            [Discipline.Eye]: 4,
            [Discipline.Mushroom]: 0,
            [Discipline.Candle]: 3,
            [Discipline.Moon]: 11
        },
        {
            [Discipline.Book]: 0,
            [Discipline.Mask]: 3,
            [Discipline.Claw]: 8,
            [Discipline.Eye]: 6,
            [Discipline.Mushroom]: 4,
            [Discipline.Candle]: 11,
            [Discipline.Moon]: 5
        },
        {
            [Discipline.Book]: 7,
            [Discipline.Mask]: 12,
            [Discipline.Claw]: 10,
            [Discipline.Eye]: 9,
            [Discipline.Mushroom]: 6,
            [Discipline.Candle]: 5,
            [Discipline.Moon]: 8
        }
    ],
    4: [
        {
            [Discipline.Book]: 7,
            [Discipline.Mask]: 1,
            [Discipline.Claw]: 9,
            [Discipline.Eye]: 4,
            [Discipline.Mushroom]: 9,
            [Discipline.Candle]: 6,
            [Discipline.Moon]: 0
        },
        {
            [Discipline.Book]: 12,
            [Discipline.Mask]: 6,
            [Discipline.Claw]: 8,
            [Discipline.Eye]: 12,
            [Discipline.Mushroom]: 4,
            [Discipline.Candle]: 5,
            [Discipline.Moon]: 5
        },
        {
            [Discipline.Book]: 9,
            [Discipline.Mask]: 5,
            [Discipline.Claw]: 11,
            [Discipline.Eye]: 7,
            [Discipline.Mushroom]: 0,
            [Discipline.Candle]: 0,
            [Discipline.Moon]: 11
        },
        {
            [Discipline.Book]: 8,
            [Discipline.Mask]: 7,
            [Discipline.Claw]: 1,
            [Discipline.Eye]: 6,
            [Discipline.Mushroom]: 12,
            [Discipline.Candle]: 11,
            [Discipline.Moon]: 8
        }
    ]
}

export function standardDeployments(playerCount: number): Deployment[] {
    const deployments = StandardDeployments[playerCount]
    assertExists(deployments, `No Standard Deployment for ${playerCount} players`)
    return deployments
}
