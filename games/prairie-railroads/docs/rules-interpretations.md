# Rules interpretations

Where the rulebook is silent or ambiguous, the implementation makes the choices below. Each is covered by a test in `src/model/rules.spec.ts` once the rule it governs is built.

## The board

- **There are six Western Build boxes, one for each row of the grid.** The cost schedule runs to a sixth Western Build.
- **Growth raises a city to the grown income printed for it.** The board data holds each city's base and grown income, so no fixed step is assumed.
- **Start cities have no income.**

## Setup and the initial auctions

- **The starting player is chosen from the public random stream.** It is a turn-order choice with nothing secret about it.
- **The smallest bid in an initial auction is $1.** A railroad is worth nothing before its free first segment, so a fifth of its value would be $0, the same as taking the share free.
- **The player who opens an initial auction may pass without bidding.** If every player passes, the opener takes the share free and the treasury gets nothing.
- **The free first segment is chosen by the share's new owner.** It must be open, and a one-way segment is built only from its tail.
- **A railroad with none of its free segments open builds nothing.**
- **The MP share's buyer heads the turn order.** Seat order, and so bidding order, is unchanged.

## Auctions

- **Bidding is open and ascending, clockwise from the opener.** A player who passes is out for the rest of that auction.
- **Raises are in whole dollars, at least $1 over the high bid.** The first bid is at least the minimum.
- **Players who cannot afford the next bid drop out automatically**, so nobody waits on a forced pass.
- **An offered share nobody bids on stays where it was.** A treasury share stays in the treasury; a player's own share stays with them.
- **When a player offers their own share, bidding starts with the next player clockwise.**
- **The minimum bid for an offered share is a fifth of the railroad's value, rounded up, and never less than $1.** A share is never sold for nothing: the smallest bid is $1 even when the railroad has no value yet, as in the initial auctions. Values are multiples of $5, so the rounding never changes the amount.

## Offer Stock

- **A personal Offer Stock may be played with nothing to offer.** The card is used and the turn ends.
- **A drawn Offer Stock offers only treasury shares.** The player may not offer their own.
- **A drawn Offer Stock with no unsold share anywhere does nothing.**

## Construct Track

- **A player who controls a railroad able to build must build with one they control.** Choosing another player's railroad is only for a player with no railroad of their own able to build.
- **A railroad cannot build when its treasury holds less than $5, when it has no segment it may build, or when it has no track cube left.**
- **Each railroad has 31 cubes for its track and its Western Build.** The 32nd marks its income.
- **Growth is discovered even when no railroad can then build.**
- **A player building another player's card may use every build the card allows:** a single segment, a double or a Western Build for a personal card, a single segment for a drawn one.
- **When the card's player is one of a railroad's tied controllers, they build with it themselves.**
- **A double build may include a one-way segment when both arrows are obeyed.** The second segment's arrow is read from the middle city.
- **A double build may pass through or end at a city where another railroad has track.** Only the building railroad's own track restricts it.
- **A Western Build needs its box's adjacent segment to have been built by that railroad on an earlier turn.** The free first segment counts as earlier.
- **A Western Build's dividend pays only that railroad's shareholders, at its income divided by five and rounded up.** It is not one of the eight Pay Dividends.
- **When every city on the growth chart has grown, growth does nothing.**
- **When growth falls back to a choice, the card's player chooses the city.**
- **Growth may land on a city no railroad reaches.**

## Dividends and the end

- **A dividend pays a railroad's income divided by five, rounded up, for each share, from the bank.**
- **The eighth Pay Dividends card ends the game whether it was played from a hand or drawn.**
- **The game ends as soon as the eighth Pay Dividends card is played.** No turn is left to finish.
- **The game also ends at the start of a turn when that player holds no cards and the Draw deck is empty.** A player who still holds cards when the deck is empty plays one.
- **In the final payoff, a railroad's shares sold are its shares held by players at the end.**
- **Players tied on the most money share the win.**
- **The bank never runs out of money.**

## Hidden information

- **The Draw deck is shuffled at setup from the protected random stream.** Its order is hidden; the number of cards left is public. Drawing uses no randomness.
- **Growth dice come from the protected random stream and are public once rolled.**
- **Cash, shares, every player's remaining cards and the used cards are public.**
- **Undo stops at a draw and at a growth roll.**

## The implementation

- **Every choice comes from the player it belongs to.** The game makes a choice itself only when it has exactly one legal answer.
- **A game keeps the rules of the revision it was created under**, recorded in its state from the first release.
