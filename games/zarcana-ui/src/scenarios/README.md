# Zarcana harness scenarios

Written by `scripts/build-scenarios.mjs` (build `@tabletop/zarcana` first). Each opens on the first
player's option.

## Middle game

Two players, nine cards with the Chariot, the Moon, the Lovers and the Tower among them, and the Sun
stacked on the Eight of Rods. Alice holds the Fool, the Emperor, the Knight of Swords, the Two of Cups
and Judgement.

- Tap the Chariot (it holds Bob's medium pyramid): the panel asks which pyramid uses it, the medium
  marked. Tap it: its two moves are offered. Move to a marked space, then again, or Done.
- Turn on **Auto-pick minions** in the view menu and play the Emperor: the Three of Rods and Alice's
  large on the Seven of Swords are marked at once, with no pyramid to choose; tap one and the
  pyramid that reaches it attacks.
- Tap the 2 on the Sun's corner: the stack opens beside it, the Sun first, then the Eight of Rods; a
  tap anywhere else puts it away.
- Play the Fool: turn over two cards, each played if any pyramid can.
- Play the Emperor with a pyramid lying towards Bob's: attack and demand cards; Bob chooses which.
- Play the Knight of Swords: royalty is wild, any suit's power.

## Portal and Doppelganger

The extra cards in play: the Portal on the board, the Doppelganger in hand with the Devil last
discarded, the Wheel of Fortune and the World on the board.

- Play the Doppelganger: it is the Devil. Choose the minion, then turn as many pyramids on its space
  and the four beside it as you like, then Done; Undo takes back one turn at a time.
- Use the Portal: teleport to any other territory.
- Use the World: copy the Wheel of Fortune, and build face down.

## Ready to call the end

Three players, the deck already reshuffled.

- Call the end: everyone takes one more turn, the caller last; then the territories are scored.

## One for each power

`suit-…`, `major-…` and `extra-…`: Alice's medium pyramid stands on the card in the middle, turned as
its power asks. Bob has a small pyramid east of it, a large one north and a medium one west, Alice a
small one on the south-east corner, and nobody stands to the south. Tap the middle card's uncovered
part, then:

| Scenario                  | What should happen                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------- |
| Suit cups                 | Grow the medium to large, or add a small or medium beside it.                      |
| Suit rods                 | The medium moves south and stands up.                                              |
| Suit discs                | The deck's top card covers the south territory, once the button is pressed.        |
| Suit swords               | Destroy Bob's small pyramid.                                                       |
| Suit royalty              | The Queen of Swords is wild: choose a suit first; it then plays as that suit.      |
| Major 00 fool             | Turn over two cards, each used at once if any pyramid can.                         |
| Major 01 magician         | Draw a card, then choose a suit; it then plays as that suit.                       |
| Major 02 high priestess   | Draw up to two, then take another turn, her card no longer offered in it.          |
| Major 03 empress          | Grow or add, as Cups, past three in a space.                                       |
| Major 04 emperor          | Destroy Bob's small pyramid, then demand none to three cards; Bob chooses which.   |
| Major 05 hierophant       | Replace Bob's large pyramid with one of Alice's of any size; the medium stands up. |
| Major 06 lovers           | Add a pyramid of any size on empty wasteland; the medium stands up.                |
| Major 07 chariot          | Move one space any way, then again or Skip.                                        |
| Major 08 strength         | Grow or add twice, with the same pyramid.                                          |
| Major 09 hermit           | Move one space any way.                                                            |
| Major 10 wheel of fortune | A card is laid face down to the south; only Alice may look at it, by its eye.      |
| Major 11 justice          | Trade hands with Bob.                                                              |
| Major 12 hanged man       | Destroy the middle card and the medium with it.                                    |
| Major 13 death            | Destroy Bob's large pyramid at once.                                               |
| Major 14 temperance       | A card is laid to the east, under Bob's small pyramid.                             |
| Major 15 devil            | Turn any of the pyramids on the middle card and the four beside it, then Done.     |
| Major 16 tower            | Destroy Bob's small pyramid, or the territory under it.                            |
| Major 17 star             | Draw four.                                                                         |
| Major 18 moon             | Send the middle card and the medium on it to an empty space.                       |
| Major 19 sun              | Lay the deck's top card to the south, or tap one in the hand.                      |
| Major 20 judgement        | Take back up to three discards.                                                    |
| Major 21 world            | Copy the Hermit in the far corner.                                                 |
| Extra portal              | Send the medium to any other territory, standing up.                               |
| Extra doppelganger        | It is the Star, last discarded: draw four.                                         |
