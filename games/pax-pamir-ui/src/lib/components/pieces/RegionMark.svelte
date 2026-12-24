<script lang="ts" module>
    import { Region } from '@tabletop/pax-pamir'

    function star(points: number, outer: number, inner: number, turn = 0): string {
        const step = Math.PI / points
        return Array.from({ length: points * 2 }, (_, index) => {
            const radius = index % 2 === 0 ? outer : inner
            const angle = index * step + turn - Math.PI / 2
            return `${(10 + radius * Math.cos(angle)).toFixed(2)},${(10 + radius * Math.sin(angle)).toFixed(2)}`
        }).join(' ')
    }

    function polygon(sides: number, radius: number, turn = 0): string {
        return Array.from({ length: sides }, (_, index) => {
            const angle = (index * 2 * Math.PI) / sides + turn - Math.PI / 2
            return `${(10 + radius * Math.cos(angle)).toFixed(2)},${(10 + radius * Math.sin(angle)).toFixed(2)}`
        }).join(' ')
    }

    // The mark each region has on the map and on its cards; the Punjab's is a circle.
    const OUTLINES: Partial<Record<Region, string>> = {
        [Region.Transcaspian]: star(8, 9.4, 7),
        [Region.Kabul]: polygon(5, 9.2),
        [Region.Persia]: star(5, 9.6, 4.6),
        [Region.Herat]: polygon(8, 9, Math.PI / 8),
        [Region.Kandahar]: polygon(4, 11, Math.PI / 4)
    }
</script>

<script lang="ts">
    import { REGION_COLORS } from '$lib/utils/palette.js'

    let { region, size = 16 }: { region: Region; size?: number } = $props()

    const outline = $derived(OUTLINES[region])
</script>

<svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
    {#if outline}
        <polygon points={outline} fill={REGION_COLORS[region]}></polygon>
    {:else}
        <circle cx="10" cy="10" r="8.6" fill={REGION_COLORS[region]}></circle>
    {/if}
    <circle cx="10" cy="10" r="2.5" fill="#fff"></circle>
</svg>

<style>
    svg {
        display: inline-block;
        flex-shrink: 0;
        vertical-align: middle;
        stroke: #251c18;
        stroke-width: 1.2;
        stroke-linejoin: round;
    }
</style>
