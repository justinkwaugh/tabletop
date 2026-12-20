# Rules interpretations

Coiffeur Jass follows the three-player Coiffeur-Schieber on Pagat (https://www.pagat.com/jass/coiffeur.html). Where Pagat is silent or loosely worded, or the table chose otherwise, the implementation makes the choices below (user rulings, 2026-12-10). Tests in `src/model/*.spec.ts`, `src/components/*.spec.ts` and `src/definition/*.spec.ts` cover each one.

## Table and deal

- **Three players, each for themselves.**
- **Clockwise.** Pagat plays anticlockwise. Here the deal, the choice of contract and the play go clockwise, the direction most North American card players expect. The last seat deals the first hand, so the first seat, Forehand, receives the first packet and is first to choose. The deal passes to Forehand after each hand.
- The whole 36-card pack is dealt in packets of three, one packet to each player in turn, until everyone holds twelve.

## Length

A set-up option:

- **Full game:** every player plays all ten contracts: acorns, shields, roses and bells (each worth 1), Obenabe, Undenufe and Slalom (2), and Gustav and two Jokers, Joker I and Joker II (3). 30 deals.
- **Short game:** every player plays one suit contract, Obenabe, Undenufe, Slalom, Gustav and both Jokers: the other three suit contracts are dropped (user ruling). 21 deals. The suit is fixed for the game and chosen at set-up (user ruling): acorns, shields, roses or bells. A Joker may still be played in any of the four trump suits.

## Choosing a contract

- **Forehand** (the player on the dealer's left) chooses one of their contracts still to play, or passes, and the choice goes round clockwise.
- If everyone passes, Forehand is "in the barrel" and must choose.
- A player with no contracts left is skipped. When Forehand has finished, the choice does not come back to them, so the last player to speak may not pass. A player who is the only one with contracts left may not pass. Pagat's wording here is terse; this is the reading taken.
- The chooser names how the contract is played: a Joker as any trump suit, Obenabe, Undenufe, Slalom or Gustav; Slalom and Gustav with their first direction. A suit, Obenabe or Undenufe is played only as itself.
- The declarer leads the first trick; each trick's winner leads the next.

## Contracts

- **A suit:** that suit is trumps.
- **Obenabe:** no trumps; the highest card of the suit led wins.
- **Undenufe:** no trumps; every suit runs the other way, so the lowest card of the suit led wins.
- **Slalom:** no trumps; tricks alternate between Obenabe and Undenufe, starting with the direction the declarer chose.
- **Gustav:** no trumps; six tricks in one direction, then six in the other, starting with the direction the declarer chose.

## Play

- A player must follow the suit led if they can.
- In a trump contract, a player who can follow suit may trump instead, but only higher than every trump already in the trick.
- A player who cannot follow suit may play any card except a trump lower than one already in the trick, unless they hold nothing but trumps (Pagat). So a player void in the suit led may discard or overtrump, but never chooses to undertrump.
- **The Puur** (the Under of trumps) is never forced: when trumps are led and a player's only trump is the Puur, they may play any card.
- The highest trump wins the trick. Without one, the best card of the suit led wins: the highest in Obenabe, the lowest in Undenufe.

## Card points

- Plain suits: Ace 11, King 4, Ober 3, Under 2, Banner (10) 10, then 9, 8, 7, 6 at 0.
- Trumps: Under (Puur) 20, 9 (Nell) 14, Ace 11, King 4, Ober 3, Banner 10, then 8, 7, 6 at 0.
- Without trumps (Obenabe, Undenufe, Slalom, Gustav) each 8 counts 8. Undenufe keeps the same values: Ace 11 and 6 nothing (Pagat lists the opposite values only as a variant).
- The last trick earns 5 more. Every hand is worth 157.

## Scoring a hand

- The declarer writes the points they took in their own column, in the row for the contract.
- **Match:** a declarer who takes every trick (not merely every point) writes 257, takes 2 sticks, and each other player takes 1 potato.
- **No trick:** a declarer who takes no trick writes 0, takes 2 potatoes, and each other player takes 1 stick.
- Nothing else scores during the game.

## Settling the score sheet

Each row is settled: the highest number in the row takes the contract's value in sticks, and the lowest the same number of potatoes. Sticks and potatoes cancel, so a player's score is their sticks less their potatoes, and the scores always sum to zero.

- **When a row pays:** as soon as all three players have played the contract. Under "Points from other contracts", a row with two or three equal numbers waits until after the last deal, when every other contract's points are known (user ruling).

How a tie for highest or lowest is decided is a set-up option (user ruling). Either way every row pays exactly one player in sticks and one in potatoes, and a tied player who loses the tie takes nothing:

- **Cut for it** (Pagat): as soon as the row is complete, the tied players cut cards (below).
    - **Two tie for highest:** the higher cut takes the sticks, the other tied player nothing, and the third player, lowest in the row, the potatoes.
    - **Two tie for lowest:** the lower cut takes the potatoes, the other tied player nothing, and the third player, highest in the row, the sticks.
    - **All three tie:** the highest cut takes the sticks, the lowest the potatoes, and the middle nothing.
- **Points from other contracts:** each tied player's points are summed over all their other contracts.
    - **Two tie for highest:** the tied player with the higher sum takes the sticks, the other tied player nothing, and the third player the potatoes.
    - **Two tie for lowest:** the tied player with the lower sum takes the potatoes, the other tied player nothing, and the third player the sticks.
    - **All three tie:** the highest sum takes the sticks, the lowest the potatoes, and the middle nothing.
    - If the sums are equal too, those players cut cards (below).

**Cutting cards** (user ruling): each tied player, in turn order, cuts a card from a pack shuffled with the game's protected randomness. The cards rank A K O U 10 9 8 7 6, whatever the suit. Players who cut the same rank cut again from the rest of the pack, shuffled afresh should it run short, until their ranks differ. Every cut is recorded and shown in the history and the hand summary.

## End of the game

- After the last deal the highest score wins (Pagat implies this by its settlement example). A tie for highest is a draw between those players.

## Credits

- **Rules:** the three-player Coiffeur-Schieber as described by Pagat (https://www.pagat.com/jass/coiffeur.html), in our own words, with the choices above.
- **Implementation:** adapted from this repository's Königrufen (`games/koenigrufen` and `games/koenigrufen-ui`, by yeknom02 and Justin Waugh). The deal and play actions, the card, trick and deal animation, the hand and seats, the history panel and the settings menu began there, and the contract choice is modelled on its bidding. Coiffeur Jass has its own copy and imports nothing from it.
