import { DieselId1848, DiscountedGhanTrainId1848, GhanTrainId1848 } from '@tabletop/1848'

const Yellow = '#ffdf00'
const Green = '#5ab67e'
const Brown = '#bd865e'
const Gray = '#a9aeb3'
/** The Ghan's 2E, red as the Alice Springs hexes it runs to. */
const Ghan = '#d9483b'

// Each train in the colour of the tiles its phase brings (§9).
export const TrainColors1848: Readonly<Record<string, string>> = {
    '2': Yellow,
    '2+': Yellow,
    '3': Green,
    '3+': Green,
    '4': Green,
    '4+': Green,
    '5': Brown,
    '5+': Brown,
    '6': Brown,
    '6+': Brown,
    '8': Gray,
    [DieselId1848]: Gray,
    [GhanTrainId1848]: Ghan,
    [DiscountedGhanTrainId1848]: Ghan
}

export const PhaseColors1848: Readonly<Record<string, string>> = {
    '2': Yellow,
    '3': Green,
    '4': Green,
    '5': Brown,
    '6': Brown,
    '8': Gray,
    yellow: Yellow,
    green: Green,
    brown: Brown,
    gray: Gray
}
