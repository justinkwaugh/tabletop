<script lang="ts">
    import backUrl from '../images/card-back.webp'
    import { cardRules } from '../board/cardRules.js'
    import { INK } from '../board/icons.js'
    import {
        aboveBolt,
        BACK_EDGE,
        BACK_PAPER,
        type BackLook,
        boltShape,
        EMBLEM_SHARE
    } from '../board/cardBacks.js'

    // A card's back inside an SVG, centred on 0,0 and upright: the tarot's, or white or black
    // with the title's emblem (board/cardBacks.ts), or in the title's design if it has one
    // (cardRules.backDesign), or the title's own (cardRules.back).
    let {
        width,
        height,
        look = 'tarot',
        edged = true
    }: {
        width: number
        height: number
        look?: BackLook
        // Whether the design's ink edge is drawn here, or by the HTML round it (BackPicture).
        edged?: boolean
    } = $props()
    const back = $derived(look === 'tarot' ? undefined : cardRules.back)
    const emblem = $derived(look === 'tarot' ? undefined : cardRules.backEmblem)
    const design = $derived(look === 'tarot' ? undefined : cardRules.backDesign)
    const size = $derived(Math.min(width, height) * EMBLEM_SHARE)
    // One unit of line, a tarot card's width being 140.
    const unit = $derived(Math.min(width, height) / 140)
    // A black back's pale edge, as a dark face's.
    const edge = $derived(unit * 2.4)

    // The tarot's back drawn to cover the card, a square tile cutting its ends off: browsers
    // disagree on `slice` (docs/phone-rendering.md).
    const TAROT_BACK = { width: 160, height: 274 }
    const cover = $derived(Math.max(width / TAROT_BACK.width, height / TAROT_BACK.height))
    const tarot = $derived({ width: TAROT_BACK.width * cover, height: TAROT_BACK.height * cover })

    const uid = $props.id()
    const corner = $derived(Math.min(width, height) * 0.06)
    const left = $derived(-width / 2)
    const top = $derived(-height / 2)
    // The picture ends under the middle of its edge: cut to the card's own corners as the edge is,
    // it would show past them as a pale fringe.
    const tucked = $derived((unit * (back?.edge.width ?? design?.edgeLine ?? 0)) / 2)
    // Either side of the slash from the top right corner to the bottom left, through the middle.
    const above = $derived(`${left},${top} ${-left},${top} ${left},${-top}`)
    const below = $derived(`${-left},${top} ${-left},${-top} ${left},${-top}`)
    // The bolt and the split along it, drawn in a tarot card's units scaled to this card.
    const bolt = $derived(design?.bolt ? boltShape(design.bolt) : '')
    const cardUnits = $derived(`translate(${left} ${top}) scale(${width / 140} ${height / 240})`)
    const ringPath = $derived.by(() => {
        const ring = design?.ring
        if (!ring) return ''
        const outer = size / 2
        const inner = outer * ring.inner
        const circle = (r: number) =>
            `M${-r} 0 a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`
        return `${circle(outer)} ${circle(inner)}`
    })
</script>

{#snippet edgeOf(line: number, color: string)}
    <rect
        x={left + line / 2}
        y={top + line / 2}
        width={width - line}
        height={height - line}
        rx={Math.max(corner - line / 2, 1)}
        fill="none"
        stroke={color}
        stroke-width={line}
    ></rect>
{/snippet}

<defs>
    <clipPath id="back-{uid}">
        <rect
            x={left + tucked}
            y={top + tucked}
            width={width - 2 * tucked}
            height={height - 2 * tucked}
            rx={Math.max(corner - tucked, 0)}
        ></rect>
    </clipPath>
    {#if design}
        <clipPath id="above-{uid}"><polygon points={above}></polygon></clipPath>
        <clipPath id="below-{uid}"><polygon points={below}></polygon></clipPath>
    {/if}
</defs>
{#if back}
    <g clip-path="url(#back-{uid})"><back.picture {width} {height} /></g>
    {#if edged}{@render edgeOf(unit * back.edge.width, back.edge.color)}{/if}
{:else if emblem && design}
    <g clip-path="url(#back-{uid})">
        {#if design.split && design.bolt}
            <rect x={left} y={top} {width} {height} fill={design.split[1]}></rect>
            <polygon points={aboveBolt(design.bolt)} fill={design.split[0]} transform={cardUnits}
            ></polygon>
        {:else if typeof design.fill === 'string'}
            <rect x={left} y={top} {width} {height} fill={design.fill}></rect>
        {:else}
            <polygon points={above} fill={design.fill[0]}></polygon>
            <polygon points={below} fill={design.fill[1]}></polygon>
        {/if}
        <!-- The bolt and the band round the ring as one shape: their outline, then their colour
             over it, so the bolt runs into the ring unbroken. -->
        {#if design.bolt}
            <polygon
                points={bolt}
                transform={cardUnits}
                fill={design.bolt.outline.color}
                stroke={design.bolt.outline.color}
                stroke-width={design.bolt.outline.width * 2}
                stroke-linejoin="miter"
                stroke-miterlimit="12"
            ></polygon>
        {/if}
        {#if design.halo}
            <circle r={size / 2 + unit * design.halo.width} fill={design.halo.color}></circle>
        {/if}
        {#if design.bolt}
            <polygon points={bolt} transform={cardUnits} fill={design.bolt.color}></polygon>
            <circle r={size / 2 - unit * 0.5} fill={design.bolt.color}></circle>
        {/if}
    </g>
    <image href={emblem} x={-size / 2} y={-size / 2} width={size} height={size}></image>
    {#if design.ring}
        <path
            d={ringPath}
            fill-rule="evenodd"
            fill={design.ring.colors[0]}
            clip-path="url(#above-{uid})"
        ></path>
        <path
            d={ringPath}
            fill-rule="evenodd"
            fill={design.ring.colors[1]}
            clip-path="url(#below-{uid})"
        ></path>
    {/if}
    {#if design.ringLine}
        <circle r={size / 2} fill="none" stroke={INK} stroke-width={unit * 2.2}></circle>
        {#if design.ring}
            <circle
                r={(size / 2) * design.ring.inner}
                fill="none"
                stroke={INK}
                stroke-width={unit * 1.4}
            ></circle>
        {/if}
    {/if}
    {#if design.edgeLine && edged}
        {@render edgeOf(unit * design.edgeLine, design.edgeColor ?? INK)}
    {/if}
{:else if emblem && look !== 'tarot'}
    <rect x={left} y={top} {width} {height} rx={corner} fill={BACK_PAPER[look]}></rect>
    {#if look === 'dark'}
        {@render edgeOf(edge, BACK_EDGE)}
    {/if}
    <image href={emblem} x={-size / 2} y={-size / 2} width={size} height={size}></image>
{:else}
    <g clip-path="url(#back-{uid})">
        <image
            href={backUrl}
            x={-tarot.width / 2}
            y={-tarot.height / 2}
            width={tarot.width}
            height={tarot.height}
        ></image>
    </g>
{/if}
{#if !back && (!design || !emblem)}
    <rect
        x={left}
        y={top}
        {width}
        {height}
        rx={corner}
        fill="none"
        stroke="rgb(0 0 0 / 0.45)"
        stroke-width={Math.min(width, height) * 0.012}
    ></rect>
{/if}
