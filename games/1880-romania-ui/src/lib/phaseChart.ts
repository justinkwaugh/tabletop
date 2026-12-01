import { createPhaseChart, type PhaseChartData } from '@tabletop/18xx-ui'
import { PhasesRomania, TrainDepotRomania } from '@tabletop/1880-romania'

// The phase chart's further information (§VII.3.11).
const PhaseNotes: Readonly<Record<string, string>> = {
    A1: 'Companies operate once 20% is sold, receiving five times par; only half of each company’s shares are on sale. One yellow tile a turn. The yellow border may not be crossed except with P2.',
    B1: 'Companies operate once 30% is sold. All shares on sale; companies with half sold receive the second five times par. Green tiles; two yellow tiles a turn. Trains may be bought from other companies. The border is ignored. Foreign investors operate for the last time.',
    B2: 'The Communist phase: no share price moves, no director sells their own company, privates pay nothing from now on. Electroputere is exchanged for a 3+3-train.',
    C1: 'Brown tiles. Companies operate once 40% is sold.',
    C2: 'The Communist phase ends: prices move and directors sell again. Restored 2-trains on sale for Ł250.',
    D1: 'Gray tiles. Companies operate once 60% is sold and receive ten times par. Station markers cost twice as much.',
    D2: 'The last 6E-train brings the final stock round; every company then operates three more times.'
}

const Notes = [
    'The last train of a kind leaving the bank brings a stock round in the middle of the operating round; the company resumes buying trains after it.',
    'If a whole round passes with no new train bought, the trains on sale are exported when the train-marker company finishes buying; 8E-trains never are.',
    'Trains over the limit leave the game.'
]

export const PhaseChartRomania: PhaseChartData = createPhaseChart({
    phases: PhasesRomania,
    depot: TrainDepotRomania,
    rustNotes: {},
    phaseNotes: PhaseNotes,
    notes: Notes,
    // Operating rounds follow one another endlessly, stock rounds breaking in (§VII.1).
    operatingRoundsHidden: true
})
