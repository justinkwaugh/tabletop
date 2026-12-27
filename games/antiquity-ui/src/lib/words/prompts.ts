import { ProducerKind } from '@tabletop/antiquity'
import type { Venture } from '$lib/model/landDesk.svelte.js'
import type { AntiquityGameSession } from '$lib/model/session.svelte.js'
import { BUILDING_WORDS } from './buildingWords.js'
import { missingWords } from './costWords.js'
import { GROUND_NAMES, counted, producerName } from './goodWords.js'

export function cityPrompt(session: AntiquityGameSession): string {
    const { city, market, tool } = session
    if (city.draft) {
        return city.lifted
            ? `Choose where to put the ${BUILDING_WORDS[city.lifted.type].short}`
            : 'Choose what to move'
    }
    if (market.withBank) return 'Trade at the Market'
    if (market.partner) return `Offer ${session.getPlayerName(market.partner)} a trade`
    if (city.looked && city.mayRaze(city.looked)) return 'Raze the cathedral?'
    if (city.looked) return BUILDING_WORDS[city.looked.type].short
    if (city.inHand === undefined) return 'Choose what to build'
    const house = tool?.kind === 'building' ? tool.house : undefined
    const name = house === undefined ? `the ${BUILDING_WORDS[city.inHand].short}` : `house ${house}`
    if (city.choosesSaint && !city.saint) return 'Choose a saint for the cathedral'
    if (city.payment === undefined) return `You cannot pay for ${name}`
    if (city.spot) return `Build ${name} here?`
    if (city.laysOut) {
        return city.corner ? 'Choose the corner across from it' : 'Choose a corner for the Storage'
    }
    if (city.places.length === 0) return `There is no room for ${name}`
    return `Choose where to build ${name}`
}

export function dealWords({ market }: AntiquityGameSession): string {
    if (market.withBank) return 'Any two goods for one of your choice.'
    return market.hasMarket
        ? 'Your man at the Market lets you trade with anyone.'
        : 'To accept, they must send a man to their Market.'
}

export function landPrompt({ land, tool }: AntiquityGameSession): string {
    if (tool?.kind === 'clean') return 'Choose where to clean the land'
    const name = tool?.kind === 'producer' ? producerName(tool.good).toLowerCase() : tool?.kind
    if (name === undefined) return land.done ? 'Nothing more to build' : 'Choose what to build'
    if (land.targets.size === 0) return `There is no place for the ${name}`
    if (!land.venture?.affordable) return `You cannot pay for the ${name}`
    if (land.spot) return `Build the ${name} here?`
    return `Choose a hex for the ${name}`
}

export function doneWords({ land }: AntiquityGameSession): string {
    return land.toOrder.length > 0
        ? 'The numbers are the order of your harvests. Choose a producer to change it.'
        : 'End your turn when you are ready.'
}

export function emptiedWords(kind: ProducerKind): string {
    if (kind === ProducerKind.Woodcutter) {
        return 'Each hex you empty is clean grass, ready for a farm or your pollution.'
    }
    return kind === ProducerKind.Fishery
        ? 'The water you empty stays polluted.'
        : 'Each hex you empty stays polluted, but can hold an inn, a fishery or a city.'
}

export function landYes({ land, tool }: AntiquityGameSession): string {
    if (land.placingFirst) return 'Found your city here'
    if (land.exploring) return 'Look under it'
    if (land.polluting) return `Pollute ${counted(land.pollutionDue, 'hex', 'hexes')}`
    return tool?.kind === 'clean' ? 'Clean it' : 'Build it'
}

export function ventureProblem(
    { land }: AntiquityGameSession,
    { tool, affordable, anywhere, short }: Venture
): string | undefined {
    if (tool.kind === 'producer') {
        if (!affordable) return tool.producer === ProducerKind.Farm ? 'no seed' : 'no wood'
        return anywhere ? undefined : `no free ${GROUND_NAMES[tool.producer]}`
    }
    if (tool.kind === 'inn' && !land.hasBrewery) return 'needs a Brewery'
    if (tool.kind === 'city' && land.hasAllCities) return 'you have all four'
    if (!affordable) return `${missingWords(short).join(', ')} short`
    return anywhere ? undefined : 'no room'
}
