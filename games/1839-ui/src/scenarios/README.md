# 1839 harness scenarios

Written by `scripts/scenarios.build.spec.ts` from the logic package's seeded bot games, four
players each unless noted; every file keeps the actions that led to it, so the history and Undo
work.

- **Private auction**: the opening sale with three privates sold. The player on turn has one of
  their two acts left, and may buy any private at its price or lower one by ƒ20.
- **Home station**: a company's first turn, with a home whose hex leaves a choice: the action area
  lists its cities and the map highlights it.
- **Take local**: a brown private closed after its company's first turn. Its owner chooses a local,
  then two highlighted hexes for its homes.
- **Nationalization**: the first 3+ began the dark green phase; the directors of companies with a
  train decide in operating order.
- **Redeem sold shares**: a share was sold, and the company's director redeems it or lets the price
  drop.
- **Redeem pool**: a stock turn whose player may redeem pooled shares of a company they direct, with
  the Redeem menu.
- **Start local**: a stock turn that may start a local: its price, then two home hexes on the map.
- **Company fee**: a company that cannot pay for its first train. Its director sells the company's
  treasury shares or pays the rest.
- **Treasury sale**: the same beside a compulsory train purchase.
- **Swap stations**: a station step that may swap one of the company's stations with another's.
- **Answer swap**: the other company's director agrees or refuses.
- **Kabinet**: a station step whose player owns the Kabinet-Rochussen and may move a station.
- **Kabinet request**: another director's company in its station step; the Kabinet-Rochussen's
  owner, off turn, may ask to pause there (it pauses at once) and then move one of its stations.
- **Kabinet paused**: the same kind of step, paused for the Kabinet-Rochussen's owner, who
  moves one of the company's stations or passes.
- **Diepenbrock off turn**: dark brown; Diepenbrock's owner is the first player not on turn,
  their R4 still to give. Use Options → Non-active view to offer it to another director's company
  (§14.2.3.2.2).
- **Give train**: Diepenbrock's owner may give the R4 to a company.
- **Run routes** (three players): a run with two trains past government stations.
- **R train run**: light red; Local 7's run with an R5 and an R4+1, an R train beside another
  train.
- **Shared stop**: light green; MSS's run with two 2-trains whose best routes meet at a city,
  which pays only one of them; only R trains count a stop again (§16.3.1.2).
- **Local past government**: light brown; Local 4's 4+ runs from Leeuwarden through Drachten,
  whose one space a government station fills, to Groningen and Rijssen & Almelo. A local passes
  government stations; a major would be stopped there (§14.4).
- **Ruhrgebied double**: blue; MSS's 3+ runs from the Ruhrgebied through Venlo, Roermond, Weert
  and Neerpelt to Antwerpen (ƒ30). The Ruhrgebied pays ƒ60, double Antwerpen, more than the route's
  largest value, ƒ30 (§16.3.1).
- **Purple phase**: the train step once the first M7 is bought, with `L2+` refused to a major.
