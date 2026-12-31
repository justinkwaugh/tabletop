<script lang="ts">
    import { SETTLEMENT_SHAPES, type Settlement } from '$lib/map/landShapes.js'

    let { kind, fill, size }: { kind: Settlement; fill: string; size: number } = $props()

    const shape = $derived(SETTLEMENT_SHAPES[kind])
</script>

<svg class="icon" width={size} height={size} viewBox="-28 -31 56 58" aria-hidden="true">
    <path {fill} d={shape.walls}></path>
    <path class="door" d={shape.door}></path>
</svg>

<style>
    .icon {
        display: block;
        flex: none;
        stroke: var(--aq-ink);
        stroke-width: 4;
        stroke-linejoin: round;
    }

    .door {
        fill: var(--aq-ink);
        stroke: none;
    }
</style>
