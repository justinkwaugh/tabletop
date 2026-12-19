// The board and the starting position a game is configured with, apart from what they mean for
// play: the game's options name them, and the catalogue reads the options without the rules.

export enum Layout {
    Classic = 'Classic',
    Labyrinth = 'Labyrinth',
    MoonLabyrinth = 'MoonLabyrinth',
    Hex = 'Hex'
}

export enum Setup {
    // Each king in the middle of its own first row.
    Standard = 'Standard',
    // Retrieve the King: the kings trade places, each in the middle of the other side's first row.
    RetrieveTheKing = 'RetrieveTheKing'
}
