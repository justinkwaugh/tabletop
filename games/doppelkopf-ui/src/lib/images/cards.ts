import clubsAce from './cards/clubs-A.webp'
import clubsTen from './cards/clubs-10.webp'
import clubsKing from './cards/clubs-K.webp'
import clubsQueen from './cards/clubs-Q.webp'
import clubsJack from './cards/clubs-J.webp'
import clubsNine from './cards/clubs-9.webp'
import spadesAce from './cards/spades-A.webp'
import spadesTen from './cards/spades-10.webp'
import spadesKing from './cards/spades-K.webp'
import spadesQueen from './cards/spades-Q.webp'
import spadesJack from './cards/spades-J.webp'
import spadesNine from './cards/spades-9.webp'
import heartsAce from './cards/hearts-A.webp'
import heartsTen from './cards/hearts-10.webp'
import heartsKing from './cards/hearts-K.webp'
import heartsQueen from './cards/hearts-Q.webp'
import heartsJack from './cards/hearts-J.webp'
import heartsNine from './cards/hearts-9.webp'
import diamondsAce from './cards/diamonds-A.webp'
import diamondsTen from './cards/diamonds-10.webp'
import diamondsKing from './cards/diamonds-K.webp'
import diamondsQueen from './cards/diamonds-Q.webp'
import diamondsJack from './cards/diamonds-J.webp'
import diamondsNine from './cards/diamonds-9.webp'
import CardBackArt from './cards/back.webp'

export { CardBackArt }

// Every face by its suit and rank; both copies of a card share one.
export const CardArt: Readonly<Record<string, string>> = {
    'clubs-A': clubsAce,
    'clubs-10': clubsTen,
    'clubs-K': clubsKing,
    'clubs-Q': clubsQueen,
    'clubs-J': clubsJack,
    'clubs-9': clubsNine,
    'spades-A': spadesAce,
    'spades-10': spadesTen,
    'spades-K': spadesKing,
    'spades-Q': spadesQueen,
    'spades-J': spadesJack,
    'spades-9': spadesNine,
    'hearts-A': heartsAce,
    'hearts-10': heartsTen,
    'hearts-K': heartsKing,
    'hearts-Q': heartsQueen,
    'hearts-J': heartsJack,
    'hearts-9': heartsNine,
    'diamonds-A': diamondsAce,
    'diamonds-10': diamondsTen,
    'diamonds-K': diamondsKing,
    'diamonds-Q': diamondsQueen,
    'diamonds-J': diamondsJack,
    'diamonds-9': diamondsNine
}
