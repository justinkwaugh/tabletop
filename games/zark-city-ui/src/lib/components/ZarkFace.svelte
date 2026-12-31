<script lang="ts">
    import type { FaceProps } from '@tabletop/card-territory-ui'
    import { ACE, JACK, rankOf, suitOf } from '@tabletop/zark-city'
    import { ACE_CARD, aceShapes } from '$lib/model/aces.js'
    import { COURT_BOX, type CourtShape, courtShapes } from '$lib/model/courts.js'
    import { INDEX_FIGURES } from '$lib/model/indexFigures.js'
    import {
        CARD_STOCK,
        isTurned,
        PIP_LAYOUTS,
        PIP_PATHS,
        rankLabel,
        SUIT_INKS
    } from '$lib/model/suits.js'

    // A Zark City card's face upright and centred on 0,0, as the shared card drawing asks for it
    // (cardRules.face), on pale stock or dark: its index in every corner, and between them its
    // pips, an ace's one on its wings or a court card's emblem.
    let { cardId, width, height, dark }: FaceProps = $props()

    const uid = $props.id()
    // The two top corners, and the bottom ones as those are with the card turned round.
    const CORNERS = [0, 180].flatMap((turn) => [-1, 1].map((side) => ({ turn, side })))
    const unit = $derived(Math.min(width, height))
    const corner = $derived(unit * 0.07)
    const suit = $derived(suitOf(cardId))
    const rank = $derived(rankOf(cardId))
    const shade = $derived(dark ? 'dark' : 'light')
    const inks = $derived({ ...SUIT_INKS[shade][suit], card: CARD_STOCK[shade] })
    const pip = $derived(PIP_PATHS[suit])
    // The index's figure and the pip under it, two thirds the size of those that are counted.
    const indexSize = $derived(unit * 0.1)
    const indexPip = $derived(unit * 0.09)
    const inset = $derived({ x: unit * 0.09, y: unit * 0.05 })
    // The square the pips are laid out in, larger than the card's width where it is tall and has
    // room, and their size.
    const field = $derived(unit * (height > width ? 1.25 : 1))
    const pipSize = $derived(field * 0.14)
    const courtScale = $derived(
        Math.min((height * 0.9) / COURT_BOX.height, (width * 0.66) / COURT_BOX.width)
    )
</script>

{#snippet drawing(shapes: readonly CourtShape[], transform: string)}
    <g {transform} stroke-linecap="round" stroke-linejoin="round">
        {#each shapes as shape, index (index)}
            <path
                d={shape.d}
                transform={shape.transform}
                fill={shape.fill ? inks[shape.fill] : 'none'}
                stroke={shape.stroke && inks[shape.stroke]}
                stroke-width={shape.strokeWidth}
            ></path>
        {/each}
    </g>
{/snippet}

<defs>
    <clipPath id="card-{uid}">
        <rect x={-width / 2} y={-height / 2} {width} {height} rx={corner}></rect>
    </clipPath>
</defs>
<g clip-path="url(#card-{uid})">
    <rect x={-width / 2} y={-height / 2} {width} {height} fill={inks.card}></rect>
    {#if rank === ACE}
        {@render drawing(aceShapes(suit), `scale(${unit / ACE_CARD})`)}
    {:else if rank >= JACK}
        {@render drawing(
            courtShapes(suit, rank),
            `scale(${courtScale}) translate(${-COURT_BOX.middle.x} ${-COURT_BOX.middle.y})`
        )}
    {:else}
        {#each PIP_LAYOUTS[rank] ?? [] as [x, y], index (index)}
            <path
                d={pip}
                fill={inks.main}
                transform="translate({x * field} {y * field}) rotate({isTurned(rank, x, y)
                    ? 180
                    : 0}) scale({pipSize})"
            ></path>
        {/each}
    {/if}
    {#each CORNERS as { turn, side } (`${turn} ${side}`)}
        <g
            transform="rotate({turn}) translate({side * (width / 2 - inset.x)} {-height / 2 +
                inset.y})"
        >
            <path d={INDEX_FIGURES[rankLabel(rank)]} fill={inks.main} transform="scale({indexSize})"
            ></path>
            <path
                d={pip}
                fill={inks.main}
                transform="translate(0 {indexSize * 1.28 + indexPip / 2}) scale({indexPip})"
            ></path>
        </g>
    {/each}
</g>
<rect
    x={-width / 2}
    y={-height / 2}
    {width}
    {height}
    rx={corner}
    fill="none"
    stroke={dark ? 'rgb(239 230 208 / 0.55)' : 'rgb(0 0 0 / 0.45)'}
    stroke-width={unit * 0.012}
></rect>
