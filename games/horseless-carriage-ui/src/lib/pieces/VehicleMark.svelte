<script lang="ts">
    import { VEHICLE_NAMES, type Vehicle } from '@tabletop/horseless-carriage'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'

    let {
        vehicle,
        count,
        size = 24
    }: { vehicle: Vehicle; count?: number; size?: number } = $props()
    const { one, many } = $derived(VEHICLE_NAMES[vehicle])
</script>

<span class="mark" title={count === 1 ? one : many}>
    {#if count !== undefined}<b>{count}</b>{/if}
    <svg viewBox="2 24 96 51" width={size} height={size * 0.53} role="img" aria-label={many}>
        <path d={VEHICLE_SHAPES[vehicle]} fill="var(--hc-{vehicle})"></path>
    </svg>
</span>

<style>
    .mark {
        display: inline-flex;
        gap: 3px;
        align-items: center;
        vertical-align: middle;
    }

    b {
        font-family: var(--hc-display);
    }

    svg {
        flex: none;
    }
</style>
