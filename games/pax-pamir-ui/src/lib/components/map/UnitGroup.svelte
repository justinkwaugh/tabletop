<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { PieceTones } from '$lib/utils/palette.js'
    import CubeShape from '../pieces/CubeShape.svelte'
    import CylinderShape from '../pieces/CylinderShape.svelte'
    import { DISC, TAP, type TapArea } from '$lib/utils/mapGeometry.js'

    export type Shape = 'army' | 'road' | 'cube'

    // The pieces of one owner standing together: up to three drawn, and their number once there
    // is more than one.
    let {
        at,
        shape,
        tones,
        count,
        scale,
        lie = 0,
        label,
        tap = { left: TAP / 2, right: TAP / 2, top: TAP / 2, bottom: TAP / 2 },
        onpress
    }: {
        at: Point
        shape: Shape
        tones: PieceTones
        count: number
        scale: number
        lie?: number
        label: string
        tap?: TapArea
        onpress?: () => void
    } = $props()

    const BEHIND = [
        { x: 4.5, y: -5 },
        { x: -4.5, y: -5 }
    ]
    const drawn = $derived(shape === 'road' ? [] : BEHIND.slice(0, Math.min(count, 3) - 1))
</script>

{#snippet pieces()}
    {#each drawn.toReversed() as offset, index (index)}
        <g transform="translate({offset.x} {offset.y})">
            {#if shape === 'army'}<CylinderShape {tones} />{:else}<CubeShape {tones} />{/if}
        </g>
    {/each}
    {#if shape === 'road'}
        <g transform="rotate({lie})"><CylinderShape {tones} lying /></g>
    {:else if shape === 'army'}
        <CylinderShape {tones} />
    {:else}
        <CubeShape {tones} />
    {/if}
    {#if count > 1}
        <text x="0" y={shape === 'road' ? 4.6 : 8.6}>{count}</text>
    {/if}
{/snippet}

{#if onpress}
    <g
        class="press"
        transform="translate({at.x} {at.y}) scale({scale})"
        role="button"
        tabindex="0"
        aria-label={label}
        onclick={(event) => {
            event.stopPropagation()
            onpress()
        }}
        onkeydown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            onpress()
        }}
    >
        <rect
            class="hit"
            x={-tap.left / scale}
            y={-tap.top / scale}
            width={(tap.left + tap.right) / scale}
            height={(tap.top + tap.bottom) / scale}
        ></rect>
        <circle class="aimed" r={DISC}></circle>
        {@render pieces()}
    </g>
{:else}
    <g
        class="still"
        transform="translate({at.x} {at.y}) scale({scale})"
        role="img"
        aria-label={label}
    >
        {@render pieces()}
    </g>
{/if}

<style>
    text {
        font-family: var(--pp-text);
        font-size: 14px;
        font-weight: 700;
        text-anchor: middle;
        fill: #fff;
        stroke: #120c0e;
        stroke-width: 3;
        stroke-linejoin: round;
        paint-order: stroke;
    }
    /* A press goes to the space the pieces stand on. */
    .still {
        pointer-events: none;
    }
    .press {
        cursor: pointer;
        outline: none;
    }
    .hit {
        fill: transparent;
    }
    .aimed {
        fill: none;
    }
    .press:focus-visible .aimed {
        fill: #ffd98f;
        stroke: #120c0e;
        stroke-width: 2;
    }
    @media (hover: hover) {
        .press:hover .aimed {
            fill: #ffd98f;
            stroke: #120c0e;
            stroke-width: 2;
        }
    }
</style>
