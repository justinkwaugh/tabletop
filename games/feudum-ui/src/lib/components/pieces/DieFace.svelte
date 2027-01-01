<script lang="ts">
    import { pipsOf } from '$lib/utils/diePips.js'

    /** R-4.11.1 */
    let { number, size }: { number: number; size: number } = $props()

    const Body = 44
    const Room = 60
    const Step = 12
    const Turn = -8

    let pips = $derived(pipsOf(number, Step))
</script>

<g transform="rotate({Turn}) scale({size / Room})" data-die-number={number}>
    <rect
        x={-Body / 2 + 1}
        y={-Body / 2 + 3}
        width={Body}
        height={Body}
        rx="8"
        fill="var(--feudum-halo)"
        fill-opacity="0.35"
    ></rect>
    <rect
        x={-Body / 2}
        y={-Body / 2}
        width={Body}
        height={Body}
        rx="8"
        fill="var(--feudum-wood-piece)"
        stroke="var(--feudum-wood-dark)"
        stroke-width="2.5"
    ></rect>
    {#each pips as { x, y } (`${x},${y}`)}
        <circle cx={x} cy={y} r="4.6" fill="var(--feudum-ink)"></circle>
    {/each}
</g>
