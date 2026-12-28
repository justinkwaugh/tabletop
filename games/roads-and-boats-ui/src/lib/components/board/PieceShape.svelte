<script lang="ts">
    import type { TransporterKind } from '@tabletop/roads-and-boats'
    import { SILHOUETTES, heightOnBoard } from '$lib/pieces/silhouettes.js'

    let {
        kind,
        fill,
        x = 0,
        y = 0,
        width,
        held = false
    }: {
        kind: TransporterKind
        fill: string
        x?: number
        y?: number
        width?: number
        held?: boolean
    } = $props()

    const SIDE = { x: 5, y: 6 }

    const shape = $derived(SILHOUETTES[kind])
    const wide = $derived(width ?? shape.onBoard)
    const scale = $derived(wide / shape.width)
    const height = $derived((heightOnBoard(kind) * wide) / shape.onBoard)
    const at = $derived((dx: number, dy: number) => {
        const left = x - wide / 2 + dx
        const top = y - height / 2 + dy
        return `translate(${left.toFixed(2)} ${top.toFixed(2)}) scale(${scale.toFixed(4)})`
    })
</script>

{#snippet ring(name: string, across: number)}
    {#each [0, 0.5, 1] as part (part)}
        <path
            class={name}
            transform={at(SIDE.x * part, SIDE.y * part)}
            d={shape.path}
            stroke-width={across / scale}
        ></path>
    {/each}
{/snippet}

{#if held}
    {@render ring('halo', 25)}
    {@render ring('glow', 15)}
{/if}
<path
    class="side"
    transform={at(SIDE.x, SIDE.y)}
    d={shape.path}
    stroke-width={3.4 / scale}
    style:--fill={fill}
></path>
<path class="face" transform={at(0, 0)} d={shape.path} stroke-width={2.4 / scale} style:fill></path>

<style>
    path {
        fill-rule: evenodd;
        stroke: #1d1713;
        stroke-linejoin: round;
    }

    .side {
        fill: color-mix(in srgb, var(--fill) 58%, #1d1713);
    }

    .halo,
    .glow {
        fill: none;
        stroke: #1d1713;
    }

    .glow {
        stroke: #fff;
    }
</style>
