import { DETROIT } from '../components/map.js'
import { railroadDefinition } from '../components/railroads.js'
import { INDUSTRIAL_CITY_TRACKS } from '../components/rules.js'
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
