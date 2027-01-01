<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import type { Snippet } from 'svelte'
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'

    let {
        label,
        url,
        width,
        height,
        viewBox,
        x,
        y,
        artBox,
        opacity,
        veil,
        children,
        over
    }: {
        label: string
        url?: string
        width: number | string
        height: number | string
        viewBox: string
        x?: number
        y?: number
        artBox?: BoundingBox
        opacity?: number
        veil?: string
        children: Snippet
        over?: Snippet
    } = $props()

    let box = $derived.by(() => {
        if (artBox) {
            return artBox
        }
        const [left, top, boxWidth, boxHeight] = viewBox.split(' ').map(Number)
        return { x: left, y: top, width: boxWidth, height: boxHeight }
    })
</script>

<svg {x} {y} {width} {height} {viewBox} {opacity} role="img" aria-label={label}>
    <title>{label}</title>
    {#if url}
        <image
            href={url}
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            preserveAspectRatio="xMidYMid meet"
        ></image>
    {:else}
        {@render children()}
    {/if}
    {#if veil || over}
        {#if veil}
            <PieceVeil shape={veil} />
        {/if}
        {@render over?.()}
    {/if}
</svg>
