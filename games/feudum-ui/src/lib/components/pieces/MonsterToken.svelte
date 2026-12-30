<script lang="ts">
    import { spaced } from '@tabletop/feudum'
    import type { MonsterId } from '@tabletop/feudum'
    import { assetUrl, monsterAsset } from '$lib/art/assetMap.js'
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { MonsterPaths } from '$lib/utils/pieceShapes.js'
    import { PrintedMonsters, circleD } from '$lib/utils/veilShapes.js'
    import PieceFrame from './PieceFrame.svelte'

    /** The seat is in its name, so colour never stands alone. */
    let {
        monster,
        paint,
        size = 48,
        x,
        y,
        dim = false
    }: {
        monster: MonsterId
        paint?: SeatPaint
        size?: number
        x?: number
        y?: number
        dim?: boolean
    } = $props()

    let name = $derived(spaced(monster))
    let url = $derived(assetUrl(monsterAsset(monster)))
    let shape = $derived(url ? PrintedMonsters[monster] : MonsterPaths[monster].body)
    const Badge = { x: 40, y: 40, radius: 7 } as const
</script>

<PieceFrame
    label={paint ? `${paint.owner} ${name}` : name}
    {url}
    width={size}
    height={size}
    viewBox="0 0 48 48"
    veil={dim ? shape : undefined}
    {x}
    {y}
>
    <path
        d={MonsterPaths[monster].body}
        fill="var(--feudum-terrain-line)"
        stroke="var(--feudum-good-iron-edge)"
        stroke-width="0.75"
    ></path>
    {#if paint}
        <path
            d={MonsterPaths[monster].collar}
            fill={paint.fill}
            stroke={paint.edge}
            stroke-width="0.5"
        ></path>
    {/if}
    {#snippet over()}
        {#if paint}
            <circle cx={Badge.x} cy={Badge.y} r={Badge.radius} fill={paint.fill} stroke={paint.edge}
            ></circle>
            {#if dim}
                <PieceVeil shape={circleD(Badge.x, Badge.y, Badge.radius + 0.5)} />
            {/if}
        {/if}
    {/snippet}
</PieceFrame>
