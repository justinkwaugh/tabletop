# Homeworlds scenarios

The dev harness lists these under **Scenarios**. Each one opens on Alice's turn, after both homeworlds are made. Loading one again starts it over. To regenerate them, build `@tabletop/homeworlds`, then run `node scripts/build-scenarios.mjs`.

- **Middle game.** Both homeworlds hold three ships each, and four colonies are spread between them. Use it to judge how a busy star map looks and to try each staged choice.
- **Catastrophe.** Alice's colony at a Large green star holds three green ships: her Small and Medium and Bob's Small. With the star that makes four greens, so the system is overpopulated from the start and the prompt offers to blow it up.
- **Sacrifice.** Alice's Large yellow sits at home, next to her Large green. Sacrificing the yellow gives her three moves.
- **Direct assault.** Alice's Large yellow sits at Bob's homeworld, a Large red star with a Small blue. Bob's only ship there is a Medium green, and his other ship is out at a Small yellow. Capturing the green leaves Bob's homeworld without a ship of his.
- **Home catastrophe.** Alice's homeworld, a Medium green and a Small blue, is overpopulated in green: her Large green, her only ship there, and two of Bob's Small greens. Blowing it up leaves her no ship at home, so Pass would lose, but her Small yellow at a Large red can still move home. Use it to check that the loss warning keeps every choice.
- **Twin stars.** Alice's homeworld has two Medium stars, a green and a blue, so seen from above they stand as one stack with a count of 2. Her Medium yellow there can discover. Use it to check that the count moves with its stack.
- **Every power.** Alice's homeworld has a Small blue and a Medium red star. Her Large green and Small yellow are there, along with Bob's Small green. Tap her Large green and the prompt offers all five powers: Move, Build, Trade, Capture and Sacrifice.
    - **Move** offers the Bank's Large stars to discover. No existing system connects.
    - **Build** makes a green ship there.
    - **Trade** swaps the ship for a Large red, yellow or blue.
    - **Capture** takes Bob's Small green.
    - **Sacrifice** gives three green actions.

    Use it to check that five powers fit on one row of a phone's prompt.
