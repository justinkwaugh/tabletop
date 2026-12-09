# 1839 table interaction and visual contract

1839 renders the shared 18xx table through `Session1839`, a specialization of the shared 18xx
session. Shared modules own the private auction (`DescendingSaleModule`), stock trading, sold-share
redemption (`SoldShareActions`), tile and station staging, routes, payouts, train purchases, the
cash crisis, history and the single contextual Undo; their behavior is recorded in the
[18xx-ui contract](../../../libs/18xx-ui/ui-interaction-visual-contract.md). This contract covers
what 1839 adds.

## Visual intents

- **Board.** The major market runs in one line of tall, narrow spaces across the top of the board;
  the local market stands apart below it, above the west coast, as the printed sheet has them. Each
  is under its name, and the par colors are named in the market's legend. Barriers are heavy red hex sides; they go as
  light red begins. Off-boards print their yellow, brown and gray values; the Ruhrgebied prints
  none. The two cities of a hex or tile share one printed value.
- **Prototype.** PROTOTYPE stands large in red on the board below the major market, right of the
  local market and above the map, and on the Map tab diagonally along the map's north-west, while
  the game is being tried.
- **Government stations.** The NS token is the papers' colourful label: yellow, a red stripe, blue
  bands and a white serif NS. A space it holds stays open to be replaced, and
  the action area says when a placement takes one's place.
- **Private auction.** The action area lists every private with Buy and −ƒ20 (one Action each) on
  those left; a sold one keeps its place, dimmed, with the price paid and its buyer. It says how many
  of the turn's two acts are left. Par follows a brown private's purchase.
- **Private colours.** Each private's card header takes its printed colour: yellow, green, five
  blues, orange for the browns and red for the Rotterdamsche Handelsvereeniging, which says it comes
  from Crédit Mobilier in dark brown rather than "Not sold".
- **Dealt majors.** Each brown private, J J Beijnes and C.T. Stork shows the token of the major whose
  shares it comes with, wherever its card or name is shown, and its text opens by naming that major
  and the share.
- **Homes.** A company's first turn places its homes: the hex is highlighted, and the action area
  lists its cities as the same choice. A hex whose only choice is one city is one click; a click on
  a city chooses that city. Homes with one legal place are placed by the System.
- **Reserved homes.** A local's homes show as its faded token from the first hex picked, and every
  started company's unplaced homes stay shown; one that will replace a government station is a
  small token on that station's edge.
- **Starting a local.** After its price, the map highlights the hexes that leave a second home; two
  hexes in either order record the StartCompany action. Undo takes back a hex, then the price.
- **Locals for closed privates.** The owner chooses a local, then two hexes the same way.
- **Nationalization.** Directors answer in operating order. One panel asks "Keep or nationalize
  <company>?", says what nationalizing does, and offers Keep and Nationalize, each one Action.
- **Sold shares.** After a sale the company's director chooses to redeem, or to let the price drop
  to the price shown. On a stock turn Redeem opens the pooled shares their companies may redeem.
- **Fees and treasury shares.** A company that cannot pay its homes or first train says first what
  it owes and how much it is short, that it may sell treasury shares and that its director pays
  what is left; then its choices in one row: each treasury sale ("Sell 1 share for ƒ43") and "Pay
  ƒ11 yourself". The same sales stand above the train panel while the company must buy a train it
  cannot afford.
- **Station step.** Swap stations and the Kabinet-Rochussen are buttons above the shared station
  prompt. Either hands the map to two picks (the company's station, then the target) until Undo
  pops them. Another player's agreement is a proposal they answer in their own action area.
- **Kabinet-Rochussen request.** Its owner sees a quiet "Move another company's station with the
  Kabinet-Rochussen…" link below the turn's choices, on or off turn; it opens the companies as
  token buttons. A standing request reads "Play will pause for you at X's next station step" with
  Change… and Withdraw. Where play pauses for them, the director's station prompt is hidden and
  the panel reads "Play paused for you at X's station step", with Move a station and Pass;
  others see who play waits for.
- **2×L2+.** The purple phase's local train is one certificate of two L2+ trains, named 2×L2+ in
  the depot, phase chart, buy buttons and history, and one badge on its company; the run panel
  lists its two L2+ trains.
- **Diepenbrock's train.** Its owner is prompted on their own turns; giving it picks a company.
  Off turn it is a quiet "Give Diepenbrock's R4 to a company…" link above the Kabinet request,
  whose company choice takes the panel like the Kabinet's. While companies decide on
  nationalization it stays open: off turn as that link, and for the deciding director who owns it
  as the prompt above the decision, whose company choice replaces the decision until made.
- **Conceding.** A quiet Concede… link, below the Kabinet request in one group set apart from the
  turn's choices, is open in every state, on or off turn; its confirmation, like the Kabinet
  company choice, takes the top of the panel. A player who conceded is marked Conceded on their
  card, one who went bankrupt Bankrupt.
