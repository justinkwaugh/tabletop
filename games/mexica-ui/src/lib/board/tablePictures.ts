import { LOOK_URLS } from './lookUrls.js'
import { LAKE_LOOK, PAVING_LOOK, PLASTER_LOOK, SOIL_LOOK } from './looks.js'

// The pictures the table's own parts are laid in, for its root to hand down as CSS variables.
export const TABLE_PICTURES = Object.entries({
    '--mx-lake-image': LAKE_LOOK,
    '--mx-paving-image': PAVING_LOOK,
    '--mx-plaster-image': PLASTER_LOOK,
    '--mx-soil-image': SOIL_LOOK
})
    .map(([name, look]) => `${name}: url("${LOOK_URLS[look]}")`)
    .join('; ')
