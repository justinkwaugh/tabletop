# Harness scenarios

Every file is written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug]`). Most are bot games played with real actions up to a
position; the actions come with them, so Undo and the history work. The positions for the gods
and specialists, one each, are arranged by hand on a bot game's map and start with no history.
Regenerate them all whenever the logic's state or actions change shape.

## First monuments

A four-player game before anything is built. The player to act presses one of the marked
starting areas; one press raises the monument, and Undo takes it back.

## First gifts

The first Generosity of Kings of a four-player game. Give with the stepper, or Pass to take the
last open place in the order of play.

## Gifts under way

Round 5 of a five-player game with gifts on the plaques and some players out. Use it to check
the queue of plaques, the next plaque a gift reaches, and the five-player strip on a phone.

## First turn

The first Religion and Culture turn: no craftsmen stand, and every card can still be taken.

## Mid game

Round 5 of four players with craftsmen of several types, gods and a specialist. The player to
act has a marked monument: press it for a ritual, press one of the ritual's craftsmen or
resources to swap it out, and Raise. Also used for prices, the Shaman, taking a god and the
Non-active view.

## Late game

Round 8 of five players on the full nine tiles, with secondary craftsmen, hubs in use and long
histories. The map has no bare corner here, so the round and monument tables do not show.

## Two players

Round 4 of the two-player map. The player to act can afford the Rain Ceremony: take it from the
cards, press a square, then one of the two ringed squares beside it.

## Three players

Round 4 of three players. The player to act already adores a god and cannot afford every
specialist, so the cards show both reasons a card cannot be taken.

## Game end

A finished four-player game: the end panel ranks everyone by how far past their requirement
they came, and nothing on the map can be pressed.

## One position for every god and specialist

Each is a five-player game on the same map, cleared of everything but what the card needs, with
12 cattle each unless said. Every empire has a monument. In a position of the turn Shaka acts
(first in the order of play) and holds the card, unless it says the card is there to take; in a
position of the gifts Amina gives first and adores the god. The file names give the menu names:
`god-anansi.json` is "God anansi".

### The gods of the game

| Scenario       | Set up                                                                                                      | Try, and see                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| God anansi     | Shaka's monument of level 2; Nyatsimba's potter and Sundiata's wood carver, both priced 3                   | Press the monument: pottery and a wood carving for 3 cattle, 1 each and 1 hub fee at Sundiata's monument (7 without Anansi) |
| God atete      | Two monuments of Shaka's by Amina's potter, which has one clay in reach                                     | Raise one, then the other: the clay carries one stroke after the first, and the cross after the second                      |
| God dziva      | Shaka holds the potter (3) and wood carver (1) technologies; the turn has not begun                         | Set prices: any price may go up or down. After any other action only upwards                                                |
| God elegua     | The first gifts; everyone holds 8 cattle                                                                    | Give 3: the stock pays all of it and Amina still holds 8. Elegua's note says how much                                       |
| God engai      | Shaka's monument of level 2                                                                                 | Shaka's empire shows an income of 4                                                                                         |
| God eshu       | Amina's ivory carver stands four steps from Shaka's monument                                                | Press the monument: an ivory carving for 2. End the turn and no monument of Amina's reaches that far                        |
| God gu         | Shaka holds two technologies                                                                                | Shaka's VR is 26, not 30; each craftsman of a new kind in the tray shows VR +1                                              |
| God obatala    | Monuments only                                                                                              | Build a monument: the second is in hand at once. A third is refused; End turn is offered throughout                         |
| God qamata     | Nyatsimba's pottery reaches Shaka's monument only by way of Amina's                                         | Press Shaka's far monument: 3 cattle, 1 of it a hub fee that comes back in Revenues on Qamata's card                        |
| God shadipinyi | The first gifts; everyone holds 8 cattle                                                                    | Shadipinyi's plaque leads the queue "for Amina". Give 2: one head lands on it                                               |
| God tsui goab  | Shaka's monument of level 2; Makeda's wood carver with two woods in reach                                   | Press the monument: two wood carvings, one from each wood. No one else could raise it                                       |
| God xango      | Four players. Shaka stands at 20 points for a VR of 20, Amina (Xango) at 18 for 18; three turns have passed | End Amina's turn: the round ends and Amina wins the tie                                                                     |

### The specialists

| Scenario                 | Set up                                                  | Try, and see                                                                                                   |
| ------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Specialist herd          | Shaka holds the Herd                                    | Use it three times: 2 cattle each, 3 land on the card. A fourth use is refused                                 |
| Specialist builder       | Shaka holds the Builder                                 | Use it, then place a potter: 2 cattle to the Builder and 2 of the potter's cost land on its card, to come back |
| Specialist nomads        | Shaka holds the Nomads                                  | No square beside a monument takes a monument. Use the Nomads: now they do                                      |
| Specialist shaman        | Nyatsimba's potter; both clays in its reach are used up | Nothing can be raised. Use the Shaman, press a square by the potter, lay clay: Shaka's monument is marked      |
| Specialist rain ceremony | Shaka holds the Rain Ceremony                           | Use it, press a square and one of the ringed squares beside it: water lies there                               |

### The gods of Schism

| Scenario           | Set up                                                                                                                                    | Try, and see                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schism agwu nsi    | Nyatsimba's potter; both clays in its reach are used up, wood is in reach                                                                 | Press Shaka's monument: pottery made from wood. No one else could raise there. Hold a potter over a site: wood in reach is marked with dashes         |
| Schism aja         | The first gifts; everyone holds 8 cattle                                                                                                  | "Give N to Aja" lays the gift on her card: no plaque gains, the next gift must still beat it, and the button is gone for the round                    |
| Schism aje shaluga | Shaka's vessel maker and Nyatsimba's potter (3)                                                                                           | Press Shaka's monument: a vessel for 2 cattle, all of which comes back; the potter is paid nothing (5 without the goddess)                            |
| Schism alajire     | Alajire is there to take. Amina's VR is 37, Nyatsimba's 23                                                                                | Take Alajire: Shaka 22, Nyatsimba 28, Sundiata and Makeda 25, Amina 40 and no further                                                                 |
| Schism anyanwu     | Anyanwu is there to take; Shaka has monuments of level 1 and 2                                                                            | Take Anyanwu: both monuments are marked. Press one and it stands at level 3; Undo takes the god and the levels back                                   |
| Schism ekwensu     | Amina adores Ekwensu, 12 cattle on the plaque, and owns the potter (3). Shaka holds 1 cattle                                              | Press Shaka's monument: "Raise for 0 cattle", the plaque pays 3; − makes it 2, and Shaka pays his 1. Afterwards the plaque holds 9 and Amina's card 3 |
| Schism ogun        | Ogun is there to take                                                                                                                     | Take Ogun and set a price: the Blacksmith technology is Shaka's at VR +0 and the Blacksmith tile can be placed where clay and wood are near           |
| Schism blacksmith  | Shaka adores Ogun; a Blacksmith stands by clay and wood, beside Shaka's monument                                                          | Press the monument: a ritual knife drawn from two resources of different kinds, both used up                                                          |
| Schism ovia        | Nyatsimba's potter (3) by Shaka's monument                                                                                                | Press the monument: 3 cattle, "2 to Nyatsimba, 1 to Ovia", 1 comes back in Revenues                                                                   |
| Schism oya         | Nyatsimba's potter by Shaka's monument                                                                                                    | Raise the monument, then press the Monument tile and build one; after that no monument can be raised or built this turn                               |
| Schism simbi       | Clay, Nyatsimba's potter, wood and Sundiata's wood carver touch in a line; Shaka's monument of level 2 is five steps from the wood carver | Press the monument: pottery and a wood carving, the route running down the line. Without Simbi the carver is out of reach                             |
| Schism tiurakh     | Shaka's monument of level 2 with only pottery in reach                                                                                    | Press the monument: one good raises it to level 3                                                                                                     |
| Schism yemoja      | Amina's monument stands by Nyatsimba's potter                                                                                             | Amina's and Sundiata's monuments are marked for Shaka. Raise Amina's: its second disc is Shaka's colour, Shaka scores 2, Amina keeps 1                |
