export enum Era {
    One = 1,
    Two = 2,
    Three = 3,
    Four = 4,
    Millennium = 5
}

export const ERAS: Era[] = [Era.One, Era.Two, Era.Three, Era.Four, Era.Millennium]

// The eras whose stacks of cards can run out.
export type LimitedEra = Era.One | Era.Two | Era.Three | Era.Four
export const isLimitedEra = (era: Era): era is LimitedEra => era !== Era.Millennium

export enum WaterworkKind {
    Reservoir = 'reservoir',
    Pump = 'pump'
}

export enum CardUse {
    Reservoir = 'reservoir',
    Pump = 'pump',
    Crew = 'crew'
}

export const CARD_USES: CardUse[] = [CardUse.Reservoir, CardUse.Pump, CardUse.Crew]

// The printed figure on a waterwork token; M is unlimited.
export type Figure = number | 'M'

export type EraDefinition = {
    era: Era
    name: string
    // Undefined for the Millennium era, whose cards are unlimited.
    cards?: number
    reservoir: { capacity: Figure; price: number }
    pump: { reach: Figure; price: number }
    crew: { canals: Figure; price: number; label: string }
    waterPerRiver: number
    yieldPerArea: number
}

// Technological development scheme.
export const ERA_DEFINITIONS: Record<Era, EraDefinition> = {
    [Era.One]: {
        era: Era.One,
        name: 'I',
        cards: 10,
        reservoir: { capacity: 2, price: 30 },
        pump: { reach: 1, price: 30 },
        crew: { canals: 1, price: 50, label: '1+1' },
        waterPerRiver: 6,
        yieldPerArea: 20
    },
    [Era.Two]: {
        era: Era.Two,
        name: 'II',
        cards: 8,
        reservoir: { capacity: 4, price: 80 },
        pump: { reach: 2, price: 80 },
        crew: { canals: 2, price: 100, label: '2' },
        waterPerRiver: 6,
        yieldPerArea: 20
    },
    [Era.Three]: {
        era: Era.Three,
        name: 'III',
        cards: 7,
        reservoir: { capacity: 6, price: 100 },
        pump: { reach: 3, price: 100 },
        crew: { canals: 3, price: 150, label: '3' },
        waterPerRiver: 6,
        yieldPerArea: 25
    },
    [Era.Four]: {
        era: Era.Four,
        name: 'IV',
        cards: 5,
        reservoir: { capacity: 8, price: 150 },
        pump: { reach: 4, price: 150 },
        crew: { canals: 4, price: 200, label: '4' },
        waterPerRiver: 7,
        yieldPerArea: 25
    },
    [Era.Millennium]: {
        era: Era.Millennium,
        name: 'M',
        reservoir: { capacity: 'M', price: 200 },
        pump: { reach: 'M', price: 200 },
        crew: { canals: 'M', price: 400, label: 'M' },
        waterPerRiver: 8,
        yieldPerArea: 30
    }
}

// Harvests: owners of irrigated areas get 5 SPL per area, a city twice that.
export const OWNER_YIELD = 5

// Dawn of a new era: the crews that leave when an era starts.
export const CREWS_LEAVING_AT: Partial<Record<Era, Era>> = {
    [Era.Three]: Era.One,
    [Era.Four]: Era.Two,
    [Era.Millennium]: Era.Three
}

export function cardPrice(era: Era, use: CardUse): number {
    const definition = ERA_DEFINITIONS[era]
    switch (use) {
        case CardUse.Reservoir:
            return definition.reservoir.price
        case CardUse.Pump:
            return definition.pump.price
        case CardUse.Crew:
            return definition.crew.price
    }
}

export function waterworkFigure(era: Era, kind: WaterworkKind): Figure {
    const definition = ERA_DEFINITIONS[era]
    return kind === WaterworkKind.Reservoir ? definition.reservoir.capacity : definition.pump.reach
}

// Reservoirs and pumps share tokens: a token's figure is a reservoir's capacity or a pump's reach.
export function tokenFigure(era: Era, kind: WaterworkKind): string {
    return String(waterworkFigure(era, kind))
}

// Waterwork tokens each state has, by printed figure.
export const TOKENS_PER_STATE: Record<string, number> = {
    '1': 3,
    '2': 6,
    '3': 3,
    '4': 5,
    '6': 3,
    '8': 3,
    M: 4
}
