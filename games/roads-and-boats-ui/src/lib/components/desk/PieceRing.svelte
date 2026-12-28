<script lang="ts">
    import type { TransporterKind } from '@tabletop/roads-and-boats'
    import { fleetView } from '$lib/pieces/fleetView.js'

    let { kind, width }: { kind: TransporterKind; width: number } = $props()

    const { shape, unit, deep, frame } = $derived(fleetView(kind, width))
</script>

<!-- A piece has a face and a side that lies off it, and the ring goes round both. -->
{#snippet round(across: number)}
    {#each [0, deep / 2, deep] as off (off)}
        <path
            transform="translate({off} {off})"
            d={shape.path}
            stroke-width={across * unit}
            stroke-linejoin="round"
        ></path>
    {/each}
{/snippet}

<svg class="ink" {...frame} aria-hidden="true">{@render round(15.8)}</svg>
<svg class="white" {...frame} aria-hidden="true">
    {@render round(10.8)}
    <!-- Between the legs and through a window no ground shows. -->
    <rect
        x={shape.width * 0.35}
        y={shape.height * 0.4}
        width={shape.width * 0.4}
        height={shape.height * 0.6}
    ></rect>
</svg>

<style>
    svg {
        position: absolute;
        top: 0;
        left: 0;
        overflow: visible;
        fill: none;
    }

    .ink {
        z-index: -2;
        stroke: var(--rb-ink);
    }

    .white {
        z-index: -1;
        stroke: #fff;
    }

    rect {
        fill: #fff;
        stroke: none;
    }
</style>
