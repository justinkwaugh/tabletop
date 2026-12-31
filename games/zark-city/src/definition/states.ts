export enum MachineState {
    // Every colour bids a number card face down for turn order.
    Bidding = 'Bidding',
    // In turn order after the first, each colour lays its starting card.
    PlacingStarters = 'PlacingStarters',
    // The turn's first card is drawn.
    Drawing = 'Drawing',
    // The turn's one option.
    ChoosingOption = 'ChoosingOption',
    // Down to six cards at the end of the turn.
    Discarding = 'Discarding',
    EndOfGame = 'EndOfGame'
}
