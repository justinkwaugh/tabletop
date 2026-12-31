export enum MachineState {
    // Every colour holds out a card for first place, or holds back.
    Bidding = 'Bidding',
    // The turn's one option.
    ChoosingOption = 'ChoosingOption',
    // Cards drawn one at a time: another, or the turn ends.
    Drawing = 'Drawing',
    // The power of the card being used.
    UsingPowers = 'UsingPowers',
    // The colour the Emperor attacked chooses the cards it hands over.
    PayingTribute = 'PayingTribute',
    // Every colour has had its last turn: the face-down cards are turned up and scored.
    Scoring = 'Scoring',
    EndOfGame = 'EndOfGame'
}
