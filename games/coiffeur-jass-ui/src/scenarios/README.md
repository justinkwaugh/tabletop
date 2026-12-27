# Harness scenarios

Written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs`). Each is played by choosing the first contract left and the first
legal card, and saved with its whole history. The short games have roses trumps and ties broken by
the other contracts, from a seed chosen so that the Obenabe row ties: Ana and Bruno both write 57.

## Last card dealt again

A full game's first hand, with one card left to play: Bruno's King of acorns.

- Play it. The next deal gives it straight back to Bruno, and it shows in the new hand.

## Tie cut for

A short game with roses trumps and ties cut for (Pagat), deal 6, Ana declarer in Obenabe. Bruno has
one card left, the Under of roses. Carmen wrote 8 in Obenabe and Bruno 57.

- Play it. Ana writes 57 and ties Bruno for highest, so the two cut cards at once: Bruno cuts the
  8 of roses and Ana the King. Ana takes Obenabe's 2 sticks, Carmen 2 potatoes, Bruno nothing.
- The hand summary and the history name both cuts, each drawn as a small card.

## Short game last hand

Deal 21 of 21, with the last contract to choose: Ana has one contract left.

- Every complete row but Obenabe has already paid: its award shows beside the cells, and in
  sticks and potatoes on the slate. Obenabe is marked "tie".
- Choose the contract and play the hand out: the hand summary says the row is complete and who it
  paid, then that the tied rows were settled. Ana has more points over her other contracts than
  Bruno, so she takes Obenabe's 2 sticks; Carmen, lowest, takes 2 potatoes; Bruno takes nothing.
- The player with the most wins; the action area names them.

## Short game over

The same game, finished.

- The hand summary shows the final score sheet: each row's award beside the cells, the Match row,
  the points written and the final score.
- History ends with "Tied rows settled", naming Obenabe's sticks and potatoes and that the tie was
  broken by the other contracts.
