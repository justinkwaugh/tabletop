export enum SpecialistId {
    Builder = 'builder',
    Herd = 'herd',
    Nomads = 'nomads',
    RainCeremony = 'rainCeremony',
    Shaman = 'shaman'
}

export const SPECIALIST_IDS: readonly SpecialistId[] = [
    SpecialistId.Shaman,
    SpecialistId.RainCeremony,
    SpecialistId.Herd,
    SpecialistId.Builder,
    SpecialistId.Nomads
]

export type SpecialistDefinition = {
    name: string
    requirement: number
    cost: number
    usesPerTurn: number
    // As printed on the card.
    power: string
}

export const SPECIALISTS: Record<SpecialistId, SpecialistDefinition> = {
    [SpecialistId.Shaman]: {
        name: 'Shaman',
        requirement: 3,
        cost: 2,
        usesPerTurn: 1,
        power: 'May place one resource for 2 cattle'
    },
    [SpecialistId.RainCeremony]: {
        name: 'Rain Ceremony',
        requirement: 1,
        cost: 3,
        usesPerTurn: 1,
        power: 'May place one water tile for 3 cattle'
    },
    [SpecialistId.Herd]: {
        name: 'Herd',
        requirement: 6,
        cost: 2,
        usesPerTurn: 3,
        power: 'May pay 2 cattle to gain 1 cattle from the common stock. Use at most three times per turn'
    },
    [SpecialistId.Builder]: {
        name: 'Builder',
        requirement: 2,
        cost: 2,
        usesPerTurn: 1,
        power: 'Pay 2 cattle to activate for this turn. If active, you pay the first two cattle of each newly placed craftsman to this card'
    },
    [SpecialistId.Nomads]: {
        name: 'Nomads',
        requirement: 1,
        cost: 2,
        usesPerTurn: 1,
        power: 'Pay 2 cattle to ignore zoning restrictions when building a new monument'
    }
}

export const HERD_GAIN = 1
export const BUILDER_REBATE = 2
