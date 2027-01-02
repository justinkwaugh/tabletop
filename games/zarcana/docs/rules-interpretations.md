# Zarcana rules interpretations

Rules base: Looney Labs' 6e _Zarcana_ rulebook by John Cooper (`ZarcanaRules.6a.pdf`, 2027-01-02), whose card table gives each power its restriction icons. The deck drawn here is the tarot, its Wands and Pentacles named Rods and Coins as the rulebook names them. Where it is silent, Andrew Plotkin's 1999 _Zarcana Rules Summary_ (eblong.com/zarf) is followed. The rule choices were settled with the user on 2026-12-23. Each reading has a test in `src/definition/rules.spec.ts`.

## Table

- **Deck.** The 78-card tarot. The **Portal and the Doppelganger** are added by a game option (off by default; the user's choice).
- **Game length.** Three cards are set aside unseen (the rules' minimum), or 25 for a short game (a game option).
- **Starting board.** Nine cards face up in a square for three or four players, four in a square for two, and thirteen for five or six (one more beside the middle of each side). Cards lie in a basket weave, each turned a quarter from its neighbours; the weave is drawn, not stored.
- **Hands.** Three cards each, dealt after the board. A hand is seen only by its player.
- **Pyramids.** Five of each size per player, the rulebook's full stash.

## Who starts

- Every player holds out a card face down, or holds back; nobody else can tell which, and the card stays in the hand until the bids are shown.
- The cards held out are shown and discarded. The highest value goes first: a spot card its number, royalty 11, a major its number, the Portal 0, the Doppelganger the value of the last card discarded (0 with none).
- Tied players bid again and may no longer hold back. If everyone held back, everyone bids again and must bid. A player with no cards left holds back without being asked; if every player still in the bidding has no cards, the first player is drawn at random among them (our reading; the rules do not say).
- **Seats** (the user's choice, 2026-12-24: Gnostica's tournament rule, as fixed seats mean nothing online; the rules keep the seating and go round from the first player): the seats are re-sorted by bid. The first player is followed by the others, highest bid first; players tied for first come next, by what they bid again. Those who held back sit last. Level bids, and those who held back, sit in the order they sat to the first player's left.

- **Tournaments.** A game may be started with assigned starting positions (`docs/tournament-game-capabilities.md`). They set the seating the bids start from, which settles who sits where among level bids. The bids still choose the first player and re-sort the seats, as an auction does in other titles. Each player's colour and hand, the board and the draw pile are those an unassigned game with the same seed deals.

## Turn

- One option of eight: **Start** (a small pyramid upright on any territory, only with no pyramids on the board); **play a card** (any of your pyramids uses it); **use a territory** (one of your pyramids on a face-up card uses its power); **discard for wild**; **reorient** any or all of your pyramids; **draw** up to three, never past six in the hand; **pass**; **call the end**.
- The turn ends by itself once the option's powers are used. A card played from the hand goes to the discard pile before its power is used.
- **Royalty** is wild: it acts as a cup, rod, coin or sword, played from the hand or used on the board. Turned over by the Fool it is its own suit.
- **Discard for wild:** any two cards, whatever their suits, for one use of any suit's power.
- A wild power keeps the restrictions of the suit it acts as.
- **Powers left unused.** A played or activated card's power may be left unused, wasting the option. A card the Fool turns over must be used if any pyramid can use it (Zarf).

## Restrictions

The rulebook's icons, per card: upright only, lying only, on a card only, the limit of three pyramids per space, the hand limit of six, and the minion standing up once the power is used. The stand-up icon takes effect as soon as the card's power is finished, not at the end of a turn the High Priestess has extended (our reading: the icon says "when the turn ends", but the rods power itself says to move the piece "and stand it up"). A limit restricts the power's use: a draw of three with four cards in hand draws two. Only the Star and the Magician ignore the hand limit, and nothing makes a player discard down to six.

## Targets

- An upright pyramid targets its own space; one lying down targets the next space it points to.
- **Wasteland** is an empty space beside a card, sides only (not corners). A pyramid in a space with no card beside it is lost to its stash at once.

## Suit powers

- **Cups** (upright, on a card, limit three): grow any of your pyramids in the targeted space to the next larger size in your stash (the current printed rule; the 1999 summary grew only the minion), so a small grows straight to large with no medium left; or clone a new pyramid there, upright, of a size in your stash no larger than one of yours already there.
- **Rods** (lying, limit three): the minion moves to the space it points at and stands up. Not into the void.
- **Coins** (on a card): the top card of the draw pile is laid face up on the targeted wasteland or territory, covering what is there; only the top card of a space counts. Not where another colour stands; your own pyramids stay on top.
- **Swords:** attack a pyramid in the targeted space other than the minion, of any colour. Whatever the attacker's size, the target shrinks a size, and a small one is destroyed. A size its owner has none left of is passed over, so a large one shrinks straight to small with no medium left. With no smaller size left at all it is destroyed (confirmed by Andrew Looney, 2027-01-02; the rulebook does not say so outright). If no pyramid stands on the targeted card, the card itself may be attacked: its top card is discarded.

## Major arcana

- **Fool:** the top card of the draw pile is turned over and played as from the hand (royalty not wild), then discarded; twice. With no card left to turn over, the rest is skipped.
- **Magician:** draw a card, then a wild power, the card seen before the suit is chosen. It has no hand limit icon, so the card is drawn even with six in the hand. With no card left to draw it is wild at once (our reading).
- **High Priestess** (hand limit): draw up to two, then take another whole turn. The card that gave it cannot be used again in that turn (Zarf): not activated, nor played again should it be shuffled back in and drawn. Should the Fool turn it over in that turn, it is discarded unused, as one of his two cards (our reading). It may still be one of a pair discarded for a wild power, which does not use it (the user's choice). The sixth edition does not print this limit; the user keeps it for now (2026-12-31) and is to ask Andrew Looney. Should she be reusable, she would be refused with a full hand, so she cannot be repeated without end.
- **Empress** (upright): a cup ignoring the limit of three, usable from the wasteland.
- **Emperor** (hand limit): a sword attack; when it attacks another colour's pyramid, the attacker may demand up to three cards, no more than their hand has room for. The player attacked chooses which (the user's choice), and hands over as many as they hold up to the demand.
- **Hierophant** (stands up): targets as a sword does, and replaces the pyramid of another colour it targets with one of yours, upright. The target may be any size; the one replacing it is its size or smaller (Zarf). It cannot attack a card.
- **Lovers** (stands up): a pyramid of any size from your stash, upright, on any empty wasteland.
- **Chariot** (limit three, stands up): the minion moves one space in any direction, once or twice.
- **Strength** (upright, on a card, limit three): a cup, once or twice, by the same minion.
- **Hermit** (stands up): the minion moves one space in any direction, ignoring the limit.
- **Wheel of Fortune** (on a card): builds as a coin, the card face down. Only its builder may look at it; minions on it cannot use it; it scores nothing until the end turns it up (the rulebook; Zarf's summary lets nobody look).
- **Justice:** trade hands with another player.
- **Hanged Man:** every pyramid in the minion's own space, the minion too, is destroyed, and the top card there is discarded.
- **Death:** one attack that destroys the targeted pyramid whatever its size. It cannot attack a card (the user's choice, 2027-01-02): the sixth edition said "Targeted piece is removed", and though 6a says only "Target is removed", it still adds "regardless of its size", which a card does not have.
- **Temperance:** a coin usable from the wasteland and under other colours' pyramids.
- **Devil:** turn any pyramids, of any colour, in the minion's space or the four beside it. Each must end up pointing another way, as with turning one's own (our reading).
- **Tower:** a sword attack, or the targeted card discarded whoever stands on it.
- **Star:** draw four, ignoring the hand limit.
- **Moon** (on a card, stands up): the top card of the minion's space and every pyramid on it move to any empty territory (stacking on it) or empty wasteland beside another card; the pyramids stand up.
- **Sun** (on a card): a coin whose card may come from the hand.
- **Judgement** (hand limit): take up to three cards from the top of the discard pile, not counting the Judgement itself.
- **World:** the power of any other major face up on top of a space, the Portal and the Doppelganger among them (the user's choice, 2026-12-31; the rulebook counts "two dozen" majors, as many as there are with those two). Not the Doppelganger while the World is the last discard, which would only be the World again (our reading). It may take on the High Priestess that gave this turn, being another card; it cannot then be used again itself this turn, so the turns end.
- **Portal** (on a card, limit three, stands up): the minion teleports to any other territory, upright (the rulebook; Zarf's summary limits it to the same suit).
- **Doppelganger:** the power and value of the last card discarded before it, royalty wild; none with an empty discard pile.

## Draw pile

Cards are drawn from the top; when the pile is empty the discards are shuffled into a new one, a card just played among them. Only a card in use as the Fool (itself, or the Doppelganger or the World with its power) stays out, until the cards it turned over are done with, or it could turn itself over without end (the user's choice). When both are empty, nothing is drawn.

## Ending

- Once the draw pile has been made again from the discards, a player may spend their turn calling the end. If no card is left anywhere to draw, the end may be called too (our reading, so the game can always end).
- Every other player then takes one more turn in order, and the caller takes the last turn of all.
- If the last territory is destroyed, the game ends at once as a draw between all the players (the user's choice, 2027-01-01; the rules do not say). With no card on the table no pyramid can come back to it, so nobody could score again, and with nothing left to discard the draw pile might never be made again for the end to be called.
- Face-down cards are turned up. Each player scores the face-up territories they alone occupy: the top card's value. The highest score wins; players tied for it share a draw (the user's choice).
