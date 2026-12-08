import { createPhaseChart, type PhaseChartData } from '@tabletop/18xx-ui'
import { DiscountedGhanTrainId1848, Phases1848, TrainDepot1848 } from '@tabletop/1848'

// The board's phase track (§9).
export const PhaseChart1848: PhaseChartData = createPhaseChart({
    phases: Phases1848,
    depot: TrainDepot1848,
    // The Ghan's discounted 2E is the Ghan private's price for the same train (§4.5).
    omittedTrainIds: [DiscountedGhanTrainId1848],
    phaseNotes: {
        '2': 'Companies lay one yellow tile a turn.',
        '3': 'Companies lay two yellow tiles or make one upgrade. Loans from the Bank of England; companies may trade trains and buy P1–P4 from their director. The Bank of England pays at least £10 a share.',
        '5': 'The privates close, the Oodnadatta and the Ghan staying until their power is used. The Tasmania tile must be placed. The Ghan’s 2E trains go on sale. The Bank of England pays at least £20 a share.',
        '6': 'The Commonwealth Railways may operate without its Sydney–Adelaide link.',
        '8': 'Gray tiles. The Bank of England pays at least £30 a share. Trade a 4 or 4+ for £300 off a D.'
    },
    notes: [
        'A plus train may cross one gauge change more than its number; a D crosses any number.',
        'The 2E runs from its own station to Alice Springs, counting only those two stops, and is outside the train limit.'
    ]
})
