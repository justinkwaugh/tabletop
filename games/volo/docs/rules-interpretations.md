# Volo rules interpretations

Source: Dieter Stein's rules at https://spielstein.com/games/volo/rules (version of 31 August 2010) and their figures. Each reading below has a test in `src/definition/game.spec.ts`.

## From the figures

- **Setup.** Three birds each stand inside the six missing corners (the point next to each corner, towards the centre), alternating colours with yellow at the top (setup figure). _Test: starts with three birds each inside the missing corners._
- **Flights cross vacant points only.** A bird of either colour stops a line, and so do the centre hole and the edge. In the line figure, the line of three cannot fly a fourth point up-left because a friendly bird is there; "the bird may pass friendly birds" means flying past beside them. _Tests: the figure's single bird has 8 flights; the line of three has 5; the centre blocks._
- **Any straight run of birds may fly, including part of a flock**, as long as the flock it came from stays whole and has grown by joining another flock (the rearranging figure, where the flock of four has one flight). _Test: the flock of four rearranges in its one legal flight; never splits a flock._

## Choices the rules leave open (agreed with the user, 2026-12-06)

- **Colours.** Yellow and blue, as in the nestorgames edition; yellow plays the rules' orange and moves first. A First player option (Random, Game creator, Opponent) chooses who takes yellow.
- **No swap rule.** The published rules have none.
- **Regions.** A region the opponent controls is a set of vacant points with no open path (through vacant points and your own birds) to any of your birds: a bird added there would stand in a region of its own, so it may not be added. Your own regions are vacant points with no open path to the opponent's birds. _Test: never goes into a region the opponent controls._
- **Clearing.** After a move leaves the opponent's birds in two or more regions, the mover keeps one region of their choice and the opponent's birds in every other region go back to the opponent's supply. If the opponent is then one flock, the opponent wins. A mover who forms one flock with the move wins at once and clears nothing. _Tests: keeps one region; opponent wins with one flock; wins at once when the winning flight also splits the opponent._
- **Passing.** A player who cannot act passes without an action, recorded as `passedPlayerId` on the action before. A player may choose to pass only when they have no flight and every point they could add a bird to lies in their own regions. _Tests: the draw figure; no pass while a flight is open; skips a player who cannot act._
- **Draw.** Two passes in a row, one by each player, forced or chosen, draw the game.
- **Supply.** A player whose 60 birds are all in the sky cannot add a bird. Cleared birds return to their owner's supply.
