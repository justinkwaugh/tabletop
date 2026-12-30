<script lang="ts">
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { starsSaid } from '$lib/model/guildStandings.js'
    import { StarPath } from '$lib/utils/pieceShapes.js'
    import { RankMarker } from '$lib/utils/rankMarkers.js'
    import WoodPiece from './WoodPiece.svelte'

    /** R-4.5.1 */
    let {
        paint,
        stars,
        reeve = 0,
        down = false,
        shadow = true,
        said
    }: {
        paint: SeatPaint
        stars: number
        reeve?: -1 | 0 | 1
        down?: boolean
        shadow?: boolean
        said?: string
    } = $props()

    const { radius } = RankMarker
    let font = $derived(stars > 9 ? 18 : 20)
    const Star = { across: 9, up: -10.5 } as const
    const Baseline = 12
    const Aside = 3
</script>

<g role="img" aria-label={said ?? `${paint.owner} influence marker, ${starsSaid(stars)}`}>
    {#if said}
        <title>{said}</title>
    {/if}
    <WoodPiece
        shape={down ? 'flat' : 'pointed'}
        {radius}
        depth={down ? RankMarker.depth.down : RankMarker.depth.across}
        {paint}
        {shadow}
    >
        <g transform="translate({-Aside * reeve} 0)" data-rank-stars={stars}>
            <path
                d={StarPath}
                transform="translate({reeve === 0 ? 0 : -Aside * reeve} {Star.up +
                    (reeve === 0 ? 0 : Aside)}) scale({Star.across / 20}) translate(-12 -11.5)"
                fill="var(--feudum-accent)"
                stroke="var(--feudum-halo)"
                stroke-width="1.6"
            ></path>
            <text
                y={Baseline}
                text-anchor="middle"
                font-size={font}
                font-weight="700"
                style:font-family="var(--feudum-font-title)"
                fill={paint.ink}>{stars}</text
            >
        </g>
    </WoodPiece>
</g>
