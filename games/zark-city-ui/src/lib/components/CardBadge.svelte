<script lang="ts">
    import { rankOf, suitOf } from '@tabletop/zark-city'
    import { INDEX_FIGURES } from '$lib/model/indexFigures.js'
    import { CARD_STOCK, PIP_PATHS, rankLabel, SUIT_INKS } from '$lib/model/suits.js'

    // A card drawn too small for its face to read: its number large over its suit.
    let { cardId, dark, label }: { cardId: number; dark: boolean; label: string } = $props()

    const shade = $derived(dark ? 'dark' : 'light')
    const colour = $derived(SUIT_INKS[shade][suitOf(cardId)].main)
</script>

<svg viewBox="-22 -22 44 44" role="img" aria-label={label}>
    <rect
        x="-21.5"
        y="-21.5"
        width="43"
        height="43"
        rx="3"
        fill={CARD_STOCK[shade]}
        stroke={dark ? 'rgb(239 230 208 / 0.55)' : 'rgb(0 0 0 / 0.45)'}
    ></rect>
    <path
        d={INDEX_FIGURES[rankLabel(rankOf(cardId))]}
        fill={colour}
        transform="translate(0 -17.5) scale(16)"
    ></path>
    <path d={PIP_PATHS[suitOf(cardId)]} fill={colour} transform="translate(0 10) scale(16)"></path>
</svg>
