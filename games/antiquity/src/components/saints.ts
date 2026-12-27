export enum Saint {
    Nicolo = 'nicolo',
    Barbara = 'barbara',
    Christofori = 'christofori',
    Giorgio = 'giorgio',
    Maria = 'maria'
}

export const SAINTS = Object.values(Saint)

export const SAINT_NAMES: Record<Saint, string> = {
    [Saint.Nicolo]: 'San Nicolo',
    [Saint.Barbara]: 'Santa Barbara',
    [Saint.Christofori]: 'San Christofori',
    [Saint.Giorgio]: 'San Giorgio',
    [Saint.Maria]: 'Santa Maria'
}

export type OwnConditionSaint = Exclude<Saint, Saint.Maria>

// Santa Maria asks for any two of the other saints' conditions.
export const CONDITION_SAINTS: readonly OwnConditionSaint[] = [
    Saint.Nicolo,
    Saint.Barbara,
    Saint.Christofori,
    Saint.Giorgio
]
