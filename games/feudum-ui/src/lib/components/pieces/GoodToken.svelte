<script lang="ts">
    import type { Good } from '@tabletop/feudum'
    import { assetUrl, goodAsset } from '$lib/art/assetMap.js'
    import { goodOutline } from '$lib/model/pieceOutline.js'
    import { GoodPaths } from '$lib/utils/pieceShapes.js'
    import PieceFrame from './PieceFrame.svelte'

    /** Its own silhouette as well as its colour, so no good is told by colour alone. */
    let {
        good,
        size = 24,
        x,
        y,
        dim = false
    }: {
        good: Good
        size?: number
        x?: number
        y?: number
        dim?: boolean
    } = $props()

    let url = $derived(assetUrl(goodAsset(good)))
</script>

<PieceFrame
    label={good}
    {url}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    veil={dim ? goodOutline(good) : undefined}
    {x}
    {y}
>
    <path
        d={GoodPaths[good]}
        fill="var(--feudum-good-{good})"
        stroke={good === 'iron' ? 'var(--feudum-good-iron-edge)' : 'var(--feudum-map-ink)'}
        stroke-width="1"
    ></path>
</PieceFrame>
