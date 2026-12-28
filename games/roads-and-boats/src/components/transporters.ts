export enum TransporterKind {
    Donkey = 'donkey',
    Wagon = 'wagon',
    Truck = 'truck',
    Raft = 'raft',
    Rowboat = 'rowboat',
    Steamer = 'steamer',
    Plane = 'plane',
    Caravan = 'caravan'
}

export enum Medium {
    Land = 'land',
    Water = 'water',
    Air = 'air',
    Show = 'show'
}

export type TransporterDefinition = {
    readonly medium: Medium
    readonly capacity: number
    readonly steps: number
    readonly offRoadSteps?: number
}

export const TRANSPORTERS: Record<TransporterKind, TransporterDefinition> = {
    [TransporterKind.Donkey]: { medium: Medium.Land, capacity: 2, steps: 2, offRoadSteps: 1 },
    [TransporterKind.Wagon]: { medium: Medium.Land, capacity: 3, steps: 3 },
    [TransporterKind.Truck]: { medium: Medium.Land, capacity: 6, steps: 4 },
    [TransporterKind.Raft]: { medium: Medium.Water, capacity: 3, steps: 3 },
    [TransporterKind.Rowboat]: { medium: Medium.Water, capacity: 5, steps: 4 },
    [TransporterKind.Steamer]: { medium: Medium.Water, capacity: 8, steps: 6 },
    [TransporterKind.Plane]: { medium: Medium.Air, capacity: 4, steps: 1 },
    [TransporterKind.Caravan]: { medium: Medium.Show, capacity: 5, steps: 1, offRoadSteps: 1 }
}

export const MOST_STEPS = Math.max(...Object.values(TRANSPORTERS).map(({ steps }) => steps))

export const TRANSPORTER_LIMIT = 8

export const MEDIUM_LIMITS: Record<Medium, number> = {
    [Medium.Land]: 5,
    [Medium.Water]: 5,
    [Medium.Air]: 3,
    [Medium.Show]: 3
}

export const TRANSPORTER_NAMES: Record<TransporterKind, string> = {
    [TransporterKind.Donkey]: 'donkey',
    [TransporterKind.Wagon]: 'wagon',
    [TransporterKind.Truck]: 'truck',
    [TransporterKind.Raft]: 'raft',
    [TransporterKind.Rowboat]: 'rowboat',
    [TransporterKind.Steamer]: 'steamer',
    [TransporterKind.Plane]: 'plane',
    [TransporterKind.Caravan]: 'exhibition caravan'
}

export function mediumOf(kind: TransporterKind): Medium {
    return TRANSPORTERS[kind].medium
}

export function isBoat(kind: TransporterKind): boolean {
    return mediumOf(kind) === Medium.Water
}
