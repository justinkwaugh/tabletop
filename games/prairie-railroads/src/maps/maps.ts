import { FIXTURE_MAP } from './fixture/data.js'
import { PrairieMap } from './prairieMap.js'

// The board the engine plays on. The fixture stands in until the Kansas board is transcribed.
export const PRAIRIE_MAP = new PrairieMap(FIXTURE_MAP)
