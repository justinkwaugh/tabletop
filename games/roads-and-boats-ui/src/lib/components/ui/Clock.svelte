<script lang="ts">
    import { clockHands } from '$lib/pieces/clockHands.js'

    const RADIUS = 10.3

    let { size = 19, label }: { size?: number; label?: string } = $props()
</script>

<svg
    width={size}
    height={size}
    viewBox="-12 -12 24 24"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
    ><circle r={RADIUS}></circle><path d={clockHands(RADIUS)}></path></svg
>

<style>
    svg {
        display: inline-block;
        flex: none;
        vertical-align: middle;
        fill: none;
        stroke: var(--rb-ink);
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 2.4;
    }

    circle {
        fill: #fff;
    }
</style>
