# Harness scenarios

Written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs`). Each is a short game with roses trumps and ties broken by the
other contracts, played by choosing the first contract left and the first legal card, and saved with
its whole history. The seed was chosen so that the Obenabe row ties: Ana and Bruno both write 57.

## Short game last hand

Deal 21 of 21, with the last contract to choose: Ana has one contract left.

- Every complete row but Obenabe has already paid: its award shows beside the cells, as sticks and
  potatoes unless Options → Scores is set to Numbers. Obenabe is marked "tie".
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
