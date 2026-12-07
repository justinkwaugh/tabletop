# Bank view

An optional table tab, closed by default, holding one card: what the bank has and what it
sells now. The Entities tab shows the same card in a column after the players'. Surveyed across the 26 implemented titles' code. The research catalog adds 1822Africa,
whose single mixed stream of lots and unlimited bank need nothing new; its other unimplemented
titles were not examined one by one.

- **Cash** is left out where the bank is unlimited, and reads Broken once it breaks.
- **Loans** left are shown where the bank lends them and they run out: 1817, 18USA and 1849's bonds, but not
  1848 (the Bank of England lends) or 1856, 1861 and 1867 (no limit).
- **Shares** are those in the bank pool (the presentation's `marketPoolId`) that
  `StockRules.purchaseTerms` prices for some player. Initial offerings are left out: the card
  stands for the bank pool, and the companies' own views already show what is unsold. Each company is
  one row: its shares, counted as the spreadsheet counts them, and the price of one, so a larger
  certificate costs a multiple. An NdM certificate of 10% counts as two. The president's
  certificate of a company in receivership counts and is marked, as 1862's.
- **Lots** come from the family's auctions and sales under way and from 1822's bid boxes. A title
  adds others through `bankLots` (1860's initial auction and privates sold back) and names a kind
  that is no private or minor through `bankLotHeading` (1822's concessions). TOP's offered lots
  are in the players' piles and 1846's draft is the players' own, so neither is listed.
- **Trains** are those the depot sells now and those discarded to the open market, at their
  printed prices. A depot train a title sells through an Action of its own is bought through the
  session's `titleTrainPurchases` (18USA's Pullman).
- **Rights** are the tokens and markers the bank sells, with how many remain and the bank's
  price. A title with `AccessRightRules` says what is on sale through `bankSale`: 1828's coal
  markers on the Coalfields (the tunnel's is not), 1849's E tokens once Electric Dreams' 12H
  arrives, 1856's bridge and tunnel tokens once their private closes (before that its owning
  company sells them), and 1894's ferry markers. 1832's coal and 1850's Mesabi tokens come from
  `StopRights.bankSale`, listed through the session's `titleBankRights`; none are sold while the
  private is open and no company owns it. 1833NE's ferries, each a port of its own, are one
  row through `titleBankRights`, a choice for each port the operating corporation may buy. 1850's
  edge tokens are a station fee, not a sale.
- **Companies to start** follow the title's `unstartedCompanies`. Titles without it list the
  companies their `CompanyRules.startMarketSpaces` give start prices, narrowed by the
  presentation's `startOnOffer`: 1849's one next corporation (§9.4), 1833NE's variable-start
  companies only from phase II, 1822's majors only from phase 5 (before that a concession's
  holder starts it, §3.4.4), TOP's only while a tranche is open and a player holds the
  company's PEIR share (its `startTerms`). 1817 and 18USA list none, as their companies start by
  auction.

## Buying

Rows the viewer may buy from now open a popover beside the row, each choice one press and one
Action through the module that already makes it: shares through the company card's trade
popover, limited to the bank pool; lots through the waterfall's buy-only lots, a descending sale or
a title's stock-turn private purchases (`StockPrivateTrades`); rights through
`AccessRightsModule`, the title's `StopRightsActions` or its own Action (1833NE's ferries);
trains through `TrainBuyingModule.buy`, plain purchases from the depot or the discarded trains
only, or the title's own Action (18USA's Pullman). Bids, auction nominations, train
trade-ins, emergency funding and company-to-company purchases need choices of their own and stay
in the action panel. A lot's name keeps opening its description; the rest of its row buys.
