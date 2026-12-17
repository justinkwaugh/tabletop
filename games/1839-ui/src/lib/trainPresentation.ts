import { PhaseIds1839, TrainDepot1839, type PhaseId1839 } from '@tabletop/1839'

/** Each phase in its train's printed color (Table 4.1). */
const RankColors: Readonly<Record<PhaseId1839, string>> = {
    'light-yellow': '#fff09a',
    'dark-yellow': '#f3c735',
    'light-green': '#a4d5a6',
    'dark-green': '#4d9a57',
    blue: '#92cce9',
    'light-brown': '#cba98c',
    'medium-brown': '#ab8162',
    'dark-brown': '#805a3e',
    'light-red': '#ec8c8c',
    'dark-red': '#b5484f',
    gray: '#b4b4b4',
    purple: '#c79fdd'
}

export const TrainColors1839: Readonly<Record<string, string>> = Object.fromEntries(
    TrainDepot1839.definition.supply.flatMap(({ definitionId, variantDefinitionIds = [] }, index) =>
        [definitionId, ...variantDefinitionIds].map((id) => [id, RankColors[PhaseIds1839[index]]])
    )
)

export const PhaseColors1839: Readonly<Record<string, string>> = {
    ...RankColors,
    yellow: '#f8d33f',
    green: '#4d9a57',
    brown: '#ab8162'
}

/** The phases as the rules name them. */
export const PhaseNames1839: Readonly<Record<string, string>> = Object.fromEntries(
    PhaseIds1839.map((id) => {
        const words = id.replace('-', ' ')
        return [id, words[0].toUpperCase() + words.slice(1)]
    })
)
