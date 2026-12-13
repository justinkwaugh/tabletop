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
    power: string
}

export const SPECIALISTS: Record<SpecialistId, SpecialistDefinition> = {
    [SpecialistId.Shaman]: {
        name: 'Shaman',
        requirement: 3,
        cost: 2,
        usesPerTurn: 1,
        power: 'Pay 2 cattle to lay a resource on an empty square.'
    },
    [SpecialistId.RainCeremony]: {
        name: 'Rain Ceremony',
        requirement: 1,
        cost: 3,
        usesPerTurn: 1,
        power: 'Pay 3 cattle to lay water on two empty squares.'
    },
    [SpecialistId.Herd]: {
        name: 'Herd',
        requirement: 6,
        cost: 2,
        usesPerTurn: 3,
        power: 'Pay 2 cattle and the stock adds 1, up to three times a turn.'
    },
    [SpecialistId.Builder]: {
        name: 'Builder',
        requirement: 2,
        cost: 2,
        usesPerTurn: 1,
        power: 'Pay 2 cattle: this turn 2 cattle of each craftsman’s cost come back to you.'
    },
    [SpecialistId.Nomads]: {
        name: 'Nomads',
        requirement: 1,
        cost: 2,
        usesPerTurn: 1,
        power: 'Pay 2 cattle: this turn your new monuments may stand beside others.'
    }
}

export const HERD_GAIN = 1
export const BUILDER_REBATE = 2
