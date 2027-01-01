// The board and the starting position a game is configured with, apart from what they mean for
// play: the game's options name them, and the catalogue reads the options without the rules.

export enum Layout {
    Classic = 'Classic',
    Labyrinth = 'Labyrinth',
    MoonLabyrinth = 'MoonLabyrinth',
    Hex = 'Hex'
}

export enum Setup {
    Standard = 'Standard',
    // Retrieve the King: the kings trade places, each starting where the other side's king would.
    RetrieveTheKing = 'RetrieveTheKing'
}

// Where each side's pieces start on King's Valley Hex; the square boards always start in a row.
export enum Lineup {
    // Along the side's first row, the king in its middle.
    Row = 'Row',
    // The king in the side's wide corner, A1 or E5, two soldiers flanking it along each edge.
    Corners = 'Corners'
}
