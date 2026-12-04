import type { MapDefinition } from '../types.js'
import { CITIES, GROWTH_CHART, LINKS, WESTERN_BUILD_BOXES } from './data.js'
import { KANSAS_FREE_FIRST_BUILDS } from './freeFirstBuilds.js'

// The Prairie Railroads board: Kansas, with its start cities on the east edge.
export const KANSAS: MapDefinition = {
    name: 'Kansas',
    cities: CITIES,
    links: LINKS,
    growthChart: GROWTH_CHART,
    westernBuildBoxes: WESTERN_BUILD_BOXES,
    freeFirstBuilds: KANSAS_FREE_FIRST_BUILDS
}
