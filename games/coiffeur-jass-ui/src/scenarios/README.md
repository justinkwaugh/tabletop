# Harness scenarios

Written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs`). Each is a short game with roses trumps and ties broken by the
other contracts, played by choosing the first contract left and the first legal card, and saved with
its whole history.

## Short game last hand

Deal 18 of 18, with the last contract to choose: each player has one contract left.

- Choose the contract and play the hand out: the hand summary shows, then the score sheet is settled.
  Every row pays its value in sticks to its highest score and in potatoes to its lowest, and the
  Score row gives each player's sticks less potatoes.
- The player with the most wins; the action area names them.

## Short game over

The same game, finished.

- The hand summary shows the final score sheet: each row's award beside the cells, the Match row,
  the points written and the final score.
- History ends with "Score sheet settled", naming each row's sticks and potatoes, and any tie
  broken by the other contracts or cut at random.
