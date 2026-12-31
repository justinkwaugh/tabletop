# Card Game Family

Shared vocabulary for card games built on the card-games libraries: cards and where they
lie, who may see them, trick play and climbing, and the rounds that make up a match. Titles
keep their own names for what players see; these terms name the shared concepts behind them.

## Cards

**Card Definition**:
A kind of card as a title's rules describe it: its suit or class, rank, special role and
point value.
_Avoid_: Card type

**Card**:
One physical card in a game. Several Cards may share a Card Definition when a deck holds
duplicates.
_Avoid_: Card instance

**Copy**:
One of the Cards sharing a Card Definition, told apart from the others because rules can
depend on which copy was played first.

**Card ID**:
The readable, permanent name of one Card in saved games: its suit and rank, or whichever of
them it has, and, when its Card Definition has several Copies, the copy number, as in `hearts-K` or `clubs-Q-2`. It never
says which way up the Card lies or how strong it is.
_Avoid_: Card key

**Deck**:
The complete set of Cards a game uses, built from Card Definitions by stripping ranks,
doubling packs or adding jokers and special cards.
_Avoid_: Pack (for the whole set)

**Orientation**:
Which side of a Card faces up or which end points up, when a title gives the sides or ends
different meanings.

**Ranking Context**:
The game facts that decide, at a given moment, how strong each Card is and which suit it
counts as: contract, trump, level, declarations, or an order established during play.
_Avoid_: Rank (as a fixed property of a card)

**Effective Suit**:
The suit a Card counts as under the current Ranking Context, which may differ from its
printed suit.

**Trump**:
A Card whose Effective Suit beats every other suit under the current Ranking Context.

**Card Points**:
The value counted for Cards in a Won Pile at the end of a Round, as opposed to the number of
tricks won.

## Zones and visibility

**Zone**:
A place where Cards lie, with an owner (a Seat, a Side or nobody) and a Visibility.

**Hand**:
The Zone of Cards a Seat holds and plays from.
_Avoid_: Holding

**Talon**:
Cards set aside during Dealing for later use by the rules.
_Avoid_: Skat, kitty, widow, blind, chien (title names for a Talon)

**Stock**:
A face-down Zone from which Cards are drawn during play.
_Avoid_: Draw pile, deck

**Discard Pile**:
A Zone of Cards put out of play, which some titles reshuffle into a new Stock.

**Face-up Row**:
A public Zone of Cards from which players choose.

**Won Pile**:
The Zone of Cards a Seat or Side has taken in tricks during a Round.
_Avoid_: Tricks pile

**Visibility**:
Who may see the Cards in a Zone: the owner, everyone, nobody, everyone except the owner, or
only some public attribute such as colour.

**Card Count**:
The public number of Cards in a Zone whose Cards are hidden.

**Reveal**:
The moment Cards become visible to someone who could not see them before.

**Transfer**:
Moving Cards from one owner's Zone to another's, such as a pass, a tribute or a Talon
pickup.

## Play

**Trick**:
A unit of trick play: by default one Contribution from each taking-part Seat in turn,
resolved to a winner. A title may let a Seat contribute twice, close the Trick before every
Seat has played, rank places or give the Trick to nobody, and sends its Cards where its
rules say.

**Contribution**:
What one Seat adds to a Trick on its turn: usually one Card, but possibly several Cards or a
Card with a declared value or role.
_Avoid_: Play (in a trick)

**Lead**:
The first Contribution to a Trick or the first Play of a Climb, and the Seat that
makes it.

**Climb**:
A sequence of Plays, each beating the last. By default it ends when every other Seat still
in passes in succession; a title may instead end it by what has been played.
_Avoid_: Trick, round (for a climb)

**Play**:
What one Seat puts down on its turn in a Climb: a Combination.

**Combination**:
Cards played together as one unit of a recognised type, such as a single, a pair, a run or a
bomb.

**Going Out**:
Playing the last Card of one's Hand. The order in which Seats go out is the Finishing Order.

## Rounds and matches

**Dealing**:
Distributing Cards from the Deck into Hands, a Talon or a Stock.

**Packet**:
The Cards dealt to one place at once.

**Round**:
One cycle of play from Dealing to scoring.
_Avoid_: Deal, hand, game, board (for the cycle); round (for once around the table)

**Match**:
The whole sequence of Rounds in one game, to a fixed number of Rounds, a target score or a
level.
_Avoid_: Game, rubber

**Dealer**:
The Seat that deals a Round, which usually decides who speaks and leads first.

**Seat**:
A Player's place in the turn order. A Seat may sit out a Round or be played as a Dummy.

**Dummy**:
A Seat whose Cards are played by another Player.

**Side**:
The Players scored together in one Round: a fixed Partnership, a Declarer and partner against
the rest, or each Player alone.
_Avoid_: Team, party (for a side that changes between Rounds)

**Partnership**:
A Side fixed for the whole Match.

**Contract**:
The game a Declarer undertakes for a Round, setting its goal, Trump and Sides.
_Avoid_: Game (for a contract)

**Declarer**:
The Player who took on the Contract.
_Avoid_: Soloist, bidder (after the bidding)

**Bid**:
An offer made in bidding for the right to name the Contract.

**Target**:
A number of tricks a Seat commits to winning in a Round, made by bidding for tricks rather
than for a Contract.
_Avoid_: Bid (for a target)

**Announcement**:
A declaration before or during play that adds a goal or raises the stakes, such as a double.
_Avoid_: Call

**Exchange**:
A step before or during play in which Cards are Transferred between Players or between a
Hand and the Talon.

## Library structure

**Base Layer**:
The shared parts any card game can use: Cards, Decks, Zones and their Visibility, Dealing,
drawing, simultaneous choices, Transfers, Seats, Sides and results.

**Procedure**:
A ready-made sequence of steps for one recurring part of play, such as trick play, an
Exchange, bidding or scoring, that a title may use as it is, adjust, wrap or skip.

**Title Move**:
An Action as a title names and presents it to players.

**Library Operation**:
The shared behaviour behind one or more Title Moves.
