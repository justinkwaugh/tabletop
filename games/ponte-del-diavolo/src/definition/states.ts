export enum MachineState {
    // A turn's start: two tiles, a bridge, a pass when two tiles no longer fit, or the swap.
    Building = 'Building',
    // The turn's first tile is down; the second must follow.
    PlacingSecondTile = 'PlacingSecondTile',
    EndOfGame = 'EndOfGame'
}
