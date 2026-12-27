# Tak scenarios

The dev harness lists these under **Scenarios**. Each starts past the opening with Alice (White) to move and Bob playing Black; loading one again starts it over. Regenerate them with `node scripts/build-scenarios.mjs` after building `@tabletop/tak`.

- **Midgame.** A 6 × 6 game with stacks of two to five, walls on D3 and B4 and both capstones out (E4, F6). Step back through history and forward again: every step ends within 0.2 s, with no targets or marks shown.
- **Capstone and walls.** 5 × 5. Alice's capstone tops her stack C3 (Bob, Bob, Alice's capstone), beside Bob's wall on D3 and her own wall on B3:
    - Lift C3: "Carrying 3: [Drop] here or move". Tap C3 again (or Drop): "Carrying 2"; again, "Carrying 1"; once more puts it back.
    - Lift C3 and tap C2: one piece drops on C2, "Carrying 2"; Drop drops another there, "Carrying 1".
    - Lift C3 and tap C1: the hand stops over C2, then C1, dropping one on each, and the move plays as it lands. Undo brings it back lifted, one tap short; a second Undo takes that tap back too.
    - Lift the capstone alone (tap C3 twice more) and tap D3: the wall stands until the capstone meets its top, then lies flat; the capstone bounces and the stack under it jolts. Undo stands the wall again. History says "flattening a wall".
    - With more than the capstone in hand neither wall (B3, D3) is offered; with the capstone alone both are, since a capstone flattens any wall.
    - Choose the wall kind and place on E1: a mouse over E1 first shows the wall faintly; the kind goes back to a flat stone after. Undo lifts the wall off and chooses the wall kind again.
- **Tall stacks.** 6 × 6 with a stack of 12 on C3 (Alice's on top), 13 on D3, 10 topped by Alice's capstone on C2 and 4 topped by her wall on E3. Every stack stands whole, and the frame rises to keep the tallest in view. In the top-down view:
    - Each stack shows six stones in full and the rest small beside its foot. A mouse over a stack shows its count on top: on the capstone on C2, and in the near-left corner of the stone under the wall on E3. On a phone, C3, D3 and C2 show their counts all the time.
    - Lift C3: the six left grow into the stack as the hand rises. Tap C3 again to carry one fewer: the bottom stone goes back beside the foot.
- **Tower at the back.** 6 × 6, a stack of 11 on D5, one row from the back, and one stone on D6. Lift D5 and carry over D6: the board first slides down to keep the hand in view, and grows the frame only for what that leaves out. Dropping six on D6 stands a tall stack on the far row and the frame rises over it.
- **Tak warning.** A 6 × 6 game set to warn of Tak. Bob has A3 to E3 and needs only F3 for a road along row 3, so the panel says "Tak!" as Alice's turn opens:
    - Alice places a wall on F3: the warning goes.
    - Bob then places on E4, threatening a road round the wall through F4: "Tak!" pops up over E4 in the box's lettering, and in the panel, as the stone lands. Undo leaves it gone; a step forward in history shows it without the pop.
- **Spread to win.** 5 × 5. Alice can carry four of her five stones off A3 and drop one on each of B3 to E3, a road along row 3: tap A3, A3 again (carry four), then E3 to drop one on each space up to it. The road grows from its start edge as the last stone lands and the end panel gives the Tak score.
- **Winding road.** 5 × 5. Alice wins by placing a flat stone on E3, ending a road that bends its way from A1 by B2, C2 and C3. The road traces in gold, growing from the edge it starts on over 0.6 s; Undo takes it away within 0.2 s.
- **Last piece.** 5 × 5, the board nearly full and Alice with one stone left in reserve. Placing it ends the game on flats: the end panel gives both counts with komi, and the card's stone count rolls to 0.
