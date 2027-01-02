<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { numeralInks, numeralPlace, printedCover } from '../board/centreNumeral.js'
    import { BANNER_LETTERING, letteredWidth, onceLettered, textWidth } from '../fonts/fonts.js'

    // A major's or a pip's numeral drawn larger on the tarot art, over the one printed there
    // (board/centreNumeral.ts), inside its card's SVG, centred on 0,0.
    let {
        cardId,
        mark,
        width,
        height,
        scale,
        coinRight,
        art,
        clip
    }: {
        cardId: number
        mark: string
        width: number
        height: number
        scale: number
        // The right edge of the coin in the card's top corner.
        coinRight: number
        // Where the art lies on the card, and the id of the card's outline, which clips it.
        art: { x: number; y: number; width: number }
        clip: string
    } = $props()

    // The Fool's 0 is lettered as a capital O narrowed, as his art's is an upright oval.
    const glyph = $derived(mark === '0' ? 'O' : mark)
    const squeeze = $derived(mark === '0' ? 0.8 : 1)
    // Its width for its size, measured once the card is drawn and again once the lettering loads.
    let lettered = $state(0)
    const share = $derived((lettered || 0.72 * glyph.length) * squeeze)
    const measure: Attachment = () => {
        const fit = () => {
            lettered = letteredWidth(`numeral ${glyph}`, 1, () =>
                textWidth(glyph, BANNER_LETTERING.family)
            )
        }
        fit()
        return onceLettered(fit)
    }
    const at = $derived(numeralPlace({ width, height }, scale, share, coinRight))
    const cover = $derived(printedCover(cardId, art))
    const inks = $derived(numeralInks(cardId))
    // Each side of the numeral drawn over the art, as a share of its size.
    const EDGE = 0.09
    const TEXT_SCALE = 0.1
</script>

{#if cover}<rect {...cover} clip-path="url(#{clip})"></rect>{/if}
<g
    class="centre-numeral"
    transform="translate({at.x} {at.middle}) scale({TEXT_SCALE * squeeze} {TEXT_SCALE})"
    {@attach measure}
>
    {#each [inks.edge, inks.ink] as color, layer (layer)}
        <text
            text-anchor="middle"
            dy={at.font * 0.345 * 10}
            font-size={at.font * 10}
            font-family={BANNER_LETTERING.family}
            font-weight={BANNER_LETTERING.weight}
            fill={color}
            stroke={color}
            stroke-width={at.font * (BANNER_LETTERING.ink + (layer === 0 ? EDGE * 2 : 0)) * 10}
            stroke-linejoin="round">{glyph}</text
        >
    {/each}
</g>
