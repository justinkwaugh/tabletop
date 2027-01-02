<script lang="ts">
    import { cardRules } from '../board/cardRules.js'
    import { coinSlots, coinSpots } from '../board/coins.js'
    import type { CoinPlace } from '../board/cardRules.js'
    import type { CornerNumbers } from '../board/indexFigures.js'
    import { backLook, tarotBackground } from '../board/cardBacks.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import { isHiddenCard } from '../model/hiddenHand.js'
    import BackPicture from './BackPicture.svelte'
    import CardDrawing from './CardDrawing.svelte'
    import CardRing from './CardRing.svelte'
    import SpaceLetter from './SpaceLetter.svelte'

    // A card held or shown in a strip: a tarot card upright, raised when chosen. Its coins run
    // down its left edge from the top corner, so they show while the card on its right overlaps
    // it, as in a fanned hand; hovering lifts it clear to read.
    let {
        cardId,
        plain,
        pipNames = true,
        indices,
        choosable = false,
        chosen = false,
        offered = false,
        dimmed = false,
        liftable = true,
        lifted = false,
        letter,
        place = 'hand',
        coinless = false,
        onclick
    }: {
        cardId: number
        plain: boolean
        // Whether a pip card shows a name banner, which its tarot art lacks.
        pipNames?: boolean
        // How a pip's number is drawn in its corners on the tarot art, if it is.
        indices?: CornerNumbers
        choosable?: boolean
        chosen?: boolean
        // Raised as one of the cards a tap may choose, while the others stay down.
        offered?: boolean
        dimmed?: boolean
        // Whether hovering lifts it.
        liftable?: boolean
        // Lifted as hovering would, as by a tap where there is no hover.
        lifted?: boolean
        // The letter of the space it goes to, where the offered cards go to several.
        letter?: string
        // Where the card counts as being, for its coins: in the hand, or as laid on the board.
        place?: CoinPlace
        // Whether its coins are left to what is drawn over it.
        coinless?: boolean
        onclick?: () => void
    } = $props()

    const session = getTableSession()
    const hidden = $derived(isHiddenCard(cardId))
    const backs = $derived(backLook(session.faces))

    // A tarot card, 140 by 240, or the title's own tall card, as long as it is.
    const long = cardRules.tallLong
    // Where and as large as on the table.
    const slots = $derived(coinSlots(cardId, place))
    const coins = $derived(coinSpots({ width: 140, height: long }, slots.length))
</script>

<!-- The face lifts on hover while the hit area stays where the card sits, so the pointer moves
     on to a neighbour as soon as it leaves the card's own place in the fan. -->
<div
    class="hand-card"
    class:choosable
    class:chosen
    class:offered
    class:dimmed
    class:liftable
    class:lifted
    style:--ct-place-long={long + 4}
>
    <div class="face" aria-hidden="true">
        {#if hidden}
            <div
                class="down"
                class:pale={backs === 'tarot'}
                style:background={backs === 'tarot' ? tarotBackground() : undefined}
            >
                {#if backs !== 'tarot'}<BackPicture look={backs} />{/if}
            </div>
        {:else}<svg viewBox="-70 {-long / 2} 140 {long}">
                <CardDrawing
                    {cardId}
                    width={140}
                    height={long}
                    {plain}
                    {pipNames}
                    {indices}
                    {coins}
                    {place}
                    drawCoins={!coinless}
                />
            </svg>{/if}
        <!-- A lettered card's frame is drawn with its tab, as one shape (SpaceLetter.svelte). -->
        {#if (choosable || chosen) && !letter}<CardRing />{/if}
        {#if letter}
            <svg class="over letter" viewBox="-70 {-long / 2} 140 {long}">
                <SpaceLetter {letter} width={140} height={long} edge="left" r={24} />
            </svg>
        {/if}
    </div>
    {#if !hidden}<button
            type="button"
            class="hit"
            aria-disabled={!choosable}
            aria-label={cardRules.cardName(cardId)}
            onclick={() => {
                if (choosable) onclick?.()
            }}
        ></button>{/if}
</div>

<style>
    .hand-card {
        position: relative;
        width: var(--ct-card-width, 64px);
        aspect-ratio: 144 / var(--ct-place-long);
    }

    .face,
    .hit {
        transform: translateY(var(--drop, 0px)) rotate(var(--tilt, 0deg));
        transform-origin: 50% 100%;
    }

    /* The card (140 by 240) centred in its place (144 by 244), the svg its own size so its shadow,
       rounding and shade follow the card's edge rather than a box round it, which left a
       strip unshaded beside the card, seen as a second edge over a pale card behind. */
    .face {
        --ct-card-inset: calc(100% * 2 / var(--ct-place-long)) calc(100% * 2 / 144);
        --ring-inset: var(--ct-card-inset);
        position: relative;
        display: grid;
        place-items: center;
        height: 100%;
        pointer-events: none;
        transition: transform 0.15s ease;
    }

    /* A box shadow rather than a drop-shadow filter, and nothing clipped to the rounded corners
       (the svg's own overflow: hidden with the border radius), which the art inside rounds
       itself: Firefox draws a tilted card with a filter or a rounded clip flat, then turns the
       picture, blurring it, where otherwise it draws the card where it sits. */
    .face svg,
    .down {
        display: block;
        width: calc(100% * 140 / 144);
        height: calc(100% * (var(--ct-place-long) - 4) / var(--ct-place-long));
        overflow: visible;
        /* The card's own corners (CardDrawing: 6% of its width). */
        border-radius: 6% / calc(840% / (var(--ct-place-long) - 4));
        /* Falling straight down the screen however the card is tilted: how far, and how soft and
           dark, --ct-shadow-fall and --ct-shadow-shade. */
        --shadow-turn: var(--tilt, 0deg);
        box-shadow: calc(sin(var(--shadow-turn)) * var(--ct-shadow-fall, 3px))
            calc(cos(var(--shadow-turn)) * var(--ct-shadow-fall, 3px))
            var(--ct-shadow-shade, 4px -1px rgb(0 0 0 / 0.45));
    }

    .down {
        position: relative;
        overflow: hidden;
    }

    /* The tarot's back has no edge of its own to part it from the one it lies over. */
    .down.pale {
        box-sizing: border-box;
        border: 1.5px solid #f3ead6;
    }

    .hand-card .face svg.over {
        position: absolute;
        inset: var(--ct-card-inset);
        /* WebKit cuts an SVG off at its rounded corners even with its overflow visible, and the
           frame and its tab lie outside them. */
        border-radius: 0;
        box-shadow: none;
        pointer-events: none;
    }

    /* Firefox samples a turned image coarsely, blurring the art of every tilted card, unless
       asked to draw it smooth. */
    .face svg :global(image) {
        image-rendering: smooth;
    }

    /* Above every face, lifted or not; a later card's covers the part of the one before that
       the later card's face covers. */
    .hit {
        position: absolute;
        inset: 0;
        z-index: 6;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: none;
    }

    .hit:focus-visible {
        outline: 2px solid white;
    }

    .choosable .hit {
        cursor: pointer;
    }

    .chosen .face,
    .offered .face {
        transform: translateY(calc(var(--drop, 0px) - 12%)) rotate(var(--tilt, 0deg));
    }

    /* Offered, a card is marked in the cyan of every choice, thicker and raised; once picked, in
       the amber of what is chosen. */
    .offered .face {
        --ring-width: 3px;
    }

    .chosen .face {
        --ring-color: var(--ct-target);
        --ring-width: 3px;
    }

    /* Shaded rather than faded, so the cards it overlaps do not show through it. */
    .dimmed .face::after {
        content: '';
        position: absolute;
        inset: var(--ct-card-inset);
        border-radius: 6% / calc(840% / (var(--ct-place-long) - 4));
        background: rgb(28 20 48 / 0.5);
        pointer-events: none;
    }

    .dimmed .face {
        --ring-color: rgb(94 240 255 / 0.35);
    }

    /* A lifted face stands upright. */
    .liftable.lifted .face :is(svg, .down) {
        --shadow-turn: 0deg;
    }

    /* How far a lifted face rises and grows: --ct-lift-rise and --ct-lift-scale. */
    .liftable.lifted .face {
        z-index: 5;
        transform: translateY(var(--ct-lift-rise, -30%)) scale(var(--ct-lift-scale, 1.12));
    }

    /* A card lifted by a tap to be chosen by another takes that tap wherever it shows. */
    @media (hover: none) {
        .liftable.chosen.lifted .hit {
            z-index: 7;
            transform: translateY(var(--ct-lift-rise, -30%)) scale(var(--ct-lift-scale, 1.12));
        }
    }

    @media (hover: hover) {
        .liftable:has(.hit:hover) .face svg {
            --shadow-turn: 0deg;
        }

        .liftable:has(.hit:hover) .face {
            z-index: 5;
            transform: translateY(var(--ct-lift-rise, -30%)) scale(var(--ct-lift-scale, 1.12));
        }

        /* An offered card lifts clear of the card in play above the hand, to read before it is
           chosen; faces take no taps, so it hides no other card's tap area. */
        .offered.liftable:has(.hit:hover) .face {
            z-index: 21;
        }

        /* Reaching up into the lifted face keeps it lifted. */
        .liftable .hit:hover {
            top: calc(var(--ct-lift-rise, -30%) - 4%);
        }
    }
</style>
