import { assertExists } from '@tabletop/common'
import { DETROIT } from '../components/map.js'
import { buildableCubes, railroadDefinition } from '../components/railroads.js'
import { DEVELOPMENT_CUBES, INDUSTRIAL_CITY_TRACKS } from '../components/rules.js'
import { developmentCubesLeft } from './development.js'
import { cubesLeft, sharesSold, type BoardState } from './network.js'

export const RAILROADS_TO_END = 3
export const DEVELOPMENT_CUBES_LEFT_TO_END = 3

export enum EndCondition {
    TrackBuilt = 'TrackBuilt',
    SharesSold = 'SharesSold',
    DevelopmentCubes = 'DevelopmentCubes',
    DetroitDeveloped = 'DetroitDeveloped'
}

function railroadsOutOfTrack(board: BoardState): number {
    return board.railroads.filter((railroad) => cubesLeft(railroad) === 0).length
}

function railroadsSoldOut(board: BoardState): number {
    return board.railroads.filter(
        (railroad) => sharesSold(railroad) === railroadDefinition(railroad.id).shares
    ).length
}

function isDetroitDeveloped(board: BoardState): boolean {
    return board.industry[DETROIT] === INDUSTRIAL_CITY_TRACKS[DETROIT].length - 1
}

// End of the game: the four conditions checked after General Dividends.
export function endConditions(board: BoardState): EndCondition[] {
    const met: Record<EndCondition, boolean> = {
        [EndCondition.TrackBuilt]: railroadsOutOfTrack(board) >= RAILROADS_TO_END,
        [EndCondition.SharesSold]: railroadsSoldOut(board) >= RAILROADS_TO_END,
        [EndCondition.DevelopmentCubes]:
            developmentCubesLeft(board) <= DEVELOPMENT_CUBES_LEFT_TO_END,
        [EndCondition.DetroitDeveloped]: isDetroitDeveloped(board)
    }
    return Object.values(EndCondition).filter((condition) => met[condition])
}

export type EndDistance = {
    condition: EndCondition
    fraction: number
    toGo: number
}

type RailroadDistance = Omit<EndDistance, 'condition'>

// End of the game: the railroad conditions hold once a third railroad gets there.
function thirdNearest(distances: RailroadDistance[]): RailroadDistance {
    const third = distances.toSorted((a, b) => b.fraction - a.fraction)[RAILROADS_TO_END - 1]
    assertExists(third, 'The game has more railroads than the end needs')
    return third
}

// End of the game: how near each condition is to holding, from 0 to 1, and how many track,
// shares, development cubes or Detroit steps are still to go.
export function endDistances(board: BoardState): EndDistance[] {
    const track = thirdNearest(
        board.railroads.map((railroad) => {
            const total = buildableCubes(railroad.id)
            const left = cubesLeft(railroad)
            return { fraction: (total - left) / total, toGo: left }
        })
    )
    const shares = thirdNearest(
        board.railroads.map((railroad) => {
            const total = railroadDefinition(railroad.id).shares
            const sold = sharesSold(railroad)
            return { fraction: sold / total, toGo: total - sold }
        })
    )
    const cubesNeeded = DEVELOPMENT_CUBES - DEVELOPMENT_CUBES_LEFT_TO_END
    const cubesToGo = Math.max(developmentCubesLeft(board) - DEVELOPMENT_CUBES_LEFT_TO_END, 0)
    const detroitLastBox = INDUSTRIAL_CITY_TRACKS[DETROIT].length - 1
    return [
        { condition: EndCondition.TrackBuilt, ...track },
        { condition: EndCondition.SharesSold, ...shares },
        {
            condition: EndCondition.DevelopmentCubes,
            fraction: (cubesNeeded - cubesToGo) / cubesNeeded,
            toGo: cubesToGo
        },
        {
            condition: EndCondition.DetroitDeveloped,
            fraction: board.industry[DETROIT] / detroitLastBox,
            toGo: detroitLastBox - board.industry[DETROIT]
        }
    ]
}
