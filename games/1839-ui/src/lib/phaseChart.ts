import { createPhaseChart, type PhaseChartData } from '@tabletop/18xx-ui'
import { Phases1839, TrainDepot1839 } from '@tabletop/1839'
import { PhaseNames1839 } from './trainPresentation.js'

const Nationalization = 'Companies owning a train may nationalize.'

// The game phases (Table 4.1, §17).
export const PhaseChart1839: PhaseChartData = createPhaseChart({
    phases: Phases1839,
    depot: TrainDepot1839,
    phaseNames: PhaseNames1839,
    phaseNotes: {
        'light-yellow':
            'Companies pay half or nothing. Majors par at ƒ67, ƒ74 or ƒ82, locals at ƒ20, ƒ31 or ƒ46.',
        'dark-yellow': 'Lodewijk Pincoffs closes for 40% of a local.',
        'light-green': 'Companies may upgrade track and buy the green privates.',
        'dark-green': `J J Beijnes closes for 40% of a local. ${Nationalization}`,
        blue: `Companies pay all or nothing. The Kabinet-Rochussen may move a station. Majors par at ƒ67 or ƒ74. ${Nationalization}`,
        'light-brown': `The brown privates close. Off-boards pay their second value. Majors par at ƒ67. ${Nationalization}`,
        'medium-brown': Nationalization,
        'dark-brown': `Diepenbrock becomes an R4 train; Crédit Mobilier pays ƒ800 and becomes the Handelsvereeniging. ${Nationalization}`,
        'light-red': `The red barriers open. ${Nationalization}`,
        'dark-red': Nationalization,
        gray: `The privates close but the Handelsvereeniging. Off-boards pay their third value. New companies take no first train. ${Nationalization}`,
        purple: `No company can be started. The game ends after the first full set of operating rounds. ${Nationalization}`
    },
    notes: [
        'An N+ train counts cities only; an N+1 train may call at one town more. Off-boards count for no train.',
        'A city or town pays a company once, but R trains count it again; an R train that has not run when it rusts runs once more.',
        'A P train calls at one off-board. M trains are for majors; the 2×L2+ is two trains for a local.'
    ]
})
