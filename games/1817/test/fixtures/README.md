# Recorded games

Each recording holds a game, its canonical opening State, the players' actions and each
player's recorded final wealth. `src/finishedGame.spec.ts` replays them.

## finished.json

Four players. The first 8-train makes operating set 7 the last, so the game ends after its
second operating round's merger and acquisition rounds. Final wealth is 6,257 for Player 1,
7,066 for Player 2, 10,127 for Player 3 and 11,490 for Player 4.

## recorded-16281.json, recorded-16852.json, recorded-20758.json

Games their players ended by hand. Each recorded value is the player's wealth at the last
action; 16852 stops in a player's cash crisis, and what they still owe counts against them.

## bankruptcy.json

Five players with the Volatility option, ending when four have gone bankrupt and one solvent
player is left, with 1,646. Its opening deals the Indianapolis Market private and the pyramid
the game was played with.
