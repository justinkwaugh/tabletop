import {
    BuildFault,
    STATIONS,
    STATION_NAMES,
    StationKind,
    Zone,
    stationName,
    type Brand,
    type BuildProblem,
    type PlacedStation,
    type StationType
} from '@tabletop/horseless-carriage'

type Wording = (count: number, name: string) => string

const FAULTS: Record<BuildFault, Wording> = {
    [BuildFault.OffFloor]: () => 'Part of your plan is outside the factory floor.',
    [BuildFault.Overlap]: () => 'Two pieces overlap.',
    [BuildFault.Unreachable]: (count, name) =>
        `${count > 1 ? `${count} pieces` : name} must connect to a loading bay, directly or through other pieces.`,
    [BuildFault.MainlineAlone]: () => 'Each mainline needs a dealership next to it.',
    [BuildFault.DealerAlone]: () => 'Each dealership needs a mainline next to it.',
    [BuildFault.MarketingAlone]: () => 'Each marketing department needs a dealership next to it.',
    [BuildFault.ZoneWithoutMainline]: (count, name) =>
        `${name} must connect to a side of a mainline with the same letter.`,
    [BuildFault.Duplicate]: (_count, name) =>
        `A zone can have each technology only once. Connect the extra ${name.toLowerCase()} to a different zone.`,
    [BuildFault.NoIndicator]: (_count, name) => `${name} must be next to an arrow.`,
    [BuildFault.IndicatorAstray]: () => 'Each arrow must be next to its technology.',
    [BuildFault.NoAccess]: () => 'One of the arrows needs more research than you have access to.',
    [BuildFault.SoldOut]: (count, name) =>
        `There are not enough pieces left for the ${name.toLowerCase()} in your plan. Remove ${count}.`,
    [BuildFault.FirstDepartments]: () =>
        'Place one research department and one planning department.',
    [BuildFault.ExpansionMissing]: () => 'Place this year’s new floor.',
    [BuildFault.ExpansionMisplaced]: () =>
        'The new floor must touch your factory and leave every loading bay clear.',
    [BuildFault.NoExpansionLeft]: () => 'You have no new floor left.',
    [BuildFault.WrongId]: () => 'Something is wrong with this plan. Please start over.'
}

function namesOf(stations: readonly PlacedStation[], brand: Brand): string {
    const names = [...new Set(stations.map(({ type }) => type))].map((type) => {
        const name = stationName(type, brand)
        return name === STATION_NAMES[type] ? `the ${name.toLowerCase()}` : name
    })
    const joined = new Intl.ListFormat('en').format(names)
    return names.length === 0 ? 'An arrow' : joined[0].toUpperCase() + joined.slice(1)
}

export function faultWords(
    { fault, pieces, type }: BuildProblem,
    stations: readonly PlacedStation[],
    brand: Brand
): string {
    const named = stations.filter(({ id }) => pieces.includes(id))
    const name = type ? STATION_NAMES[type] : namesOf(named, brand)
    return FAULTS[fault](pieces.length, name)
}

// What a piece of an unfinished plan still needs, as its tag says it.
const NEEDS: Partial<Record<BuildFault, (type: StationType) => string>> = {
    [BuildFault.Unreachable]: () => 'Connect to a loading bay',
    [BuildFault.MainlineAlone]: () => 'Needs a dealership',
    [BuildFault.DealerAlone]: () => 'Needs a mainline',
    [BuildFault.MarketingAlone]: () => 'Needs a dealership',
    [BuildFault.ZoneWithoutMainline]: (type) => {
        const station = STATIONS[type]
        if (station.kind !== StationKind.Technology) return 'Connect to a mainline'
        return `Connect to ${station.zone === Zone.A ? 'an' : 'a'} ${station.zone} side`
    },
    [BuildFault.NoIndicator]: () => 'Needs an arrow'
}

/** Whether a plan is only unfinished, as a mainline before its dealership is placed. */
export function isUnfinished({ fault }: BuildProblem): boolean {
    return NEEDS[fault] !== undefined
}

export function needWords({ fault }: BuildProblem, type: StationType): string {
    return NEEDS[fault]?.(type) ?? ''
}
