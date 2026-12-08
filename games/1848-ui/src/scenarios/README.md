# 1848 harness scenarios

Written by `scripts/scenarios.build.spec.ts` from the logic package's seeded bot games, four
players each; every file keeps the actions that led to it, so the history and Undo work.

- **Private sale**: the private sale part way. Player 3 bought the Melbourne & Hobson's Bay for
  £30 and Player 1 the North Australian for £225, with the CAR director's certificate. Player 2,
  who owns no private, may buy any private at its price or lower one by £5 (Oodnadatta to £60);
  Pass is not offered. The history names each purchase and cut.
- **BoE stock round**: the second stock round. Player 3 may buy a Bank of England share at £70 on
  its card or in the stock panel; the price does not move. Its card shows its income and loans lent,
  never Unfloated or a loan count.
- **Loan available**: Queensland's track step in phase 3. Borrow from the BoE takes £100; the
  company's price moves two spaces left and the Bank of England's from £70 to £80; a second loan is
  not offered this turn. Player 3 holds the Tasmanian Railways: Place the Tasmania tile hands the
  map to I4 and I5, Undo gives it back to track laying.
- **Compulsory purchase**: Queensland, holding only a 2E, must buy a train with £429. The train step
  offers the 5 (one loan, price to £30) and the 5+ (receivership after two loans, no train).
- **Tasmania forced**: the first 5 is bought; Player 1 must place the Tasmania tile. I4 and I5 are
  highlighted; either places the tile facing the coast, and the phase change goes on.
- **Receivership**: West Australian borrowed into the receivership column. The history row lists
  the compensation at par, that Player 4 owes £180 of it, and its two stations passing to the Bank
  of England, whose tokens now stand in Perth and Whyalla. Player 4 sells shares to raise it.
- **Ghan run**: West Australian's run with a 4, a 5 and a 2E; the 2E runs from its station to
  Alice Springs for £100.
- **KK run**: Federal Territory's run: its 5 earns £180, £50 of it the K-K bonus, shown in the run
  table and the history.
