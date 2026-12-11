// Setting up: 1800 Splägels are split evenly among the players.
export const STARTING_MONEY_TOTAL = 1800

export function startingMoney(playerCount: number): number {
    return STARTING_MONEY_TOTAL / playerCount
}

export const MIN_PLAYERS = 3
export const MAX_PLAYERS = 6

// Ownership markers each player has; a player with none left cannot buy land.
export const OWNERSHIP_MARKERS = 30
