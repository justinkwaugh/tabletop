import bannerOfUrl from './fonts/banner-of.woff2'
import fellUrl from './fonts/im-fell-english-sc.woff2'
import backUrl from './images/card-back.webp'
import bannerGroundUrl from './images/banner-ground.webp'
import type { CardRules } from './board/cardRules.js'
import { CARD_URLS } from './images/cardUrls.generated.js'

// The tarot's own pictures, for a title whose deck is the tarot (@tabletop/card-territory-ui/tarot):
// the Rider-Waite-Smith art of its 78 cards, and the ground and lettering of the name banners the
// shared drawing adds to them, and the cards' back. Kept apart from the library's main entry so a title with a deck of
// its own, as Zark City has, ships none of them.
export { CARD_URLS }
export { default as TarotFace } from './components/TarotFace.svelte'

// What a tarot title gives the shared card drawing (setCardRules) for its cards' pictures.
export const TAROT_ART = {
    artUrl: (cardId: number) => CARD_URLS[cardId],
    tarotBackUrl: backUrl,
    banner: { groundUrl: bannerGroundUrl, fontUrl: fellUrl, ofFontUrl: bannerOfUrl }
} satisfies Partial<CardRules>
