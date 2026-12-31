<script lang="ts">
    import { cardRules } from '../board/cardRules.js'
    import type { BackLook } from '../board/cardBacks.js'
    import CardBack from './CardBack.svelte'

    // A card's back filling a box drawn in HTML, as the deck and the players' hands are: the
    // minimal backs drawn as on the board (CardBack), the design's ink edge drawn as a border in
    // its place, which stays crisp as the box is turned, as a fanned hand's cards are; drawn in
    // the picture, the browser turns the line as an image, and steps its slant.
    let { look }: { look: BackLook } = $props()
    const long = cardRules.tallLong
    const edge = $derived(
        look === 'tarot' ? 0 : (cardRules.back?.edge.width ?? cardRules.backDesign?.edgeLine ?? 0)
    )
    const edgeColor = $derived(
        cardRules.back?.edge.color ?? cardRules.backDesign?.edgeColor ?? '#2a1f14'
    )
</script>

<span class="back-picture" style:--edge-share={edge / 140} style:--edge-color={edgeColor}>
    <svg viewBox="-70 {-long / 2} 140 {long}" preserveAspectRatio="none" aria-hidden="true">
        <CardBack width={140} height={long} {look} edged={false} />
    </svg>
    {#if edge > 0}<span class="edge"></span>{/if}
</span>

<style>
    .back-picture {
        position: absolute;
        inset: 0;
        container-type: size;
        pointer-events: none;
    }

    svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
    }

    /* The ink edge, as wide across the card as the design's line is across a tarot card. */
    .edge {
        position: absolute;
        inset: 0;
        border: calc(100cqw * var(--edge-share)) solid var(--edge-color);
        border-radius: calc(100cqw * 0.06);
    }
</style>
