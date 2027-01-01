<script lang="ts">
    import { spaced } from '@tabletop/feudum'
    import type { VesselType } from '@tabletop/feudum'
    import { assetUrl, vesselAsset } from '$lib/art/assetMap.js'
    import { vesselOutline } from '$lib/model/pieceOutline.js'
    import { VesselPaths } from '$lib/utils/pieceShapes.js'
    import PieceFrame from './PieceFrame.svelte'

    let {
        vessel,
        size = 48,
        x,
        y,
        dim = false
    }: {
        vessel: VesselType
        size?: number
        x?: number
        y?: number
        dim?: boolean
    } = $props()

    const PartTokens = {
        ship: 'var(--feudum-route-ship)',
        submersible: 'var(--feudum-route-submersible)',
        'flying-machine': 'var(--feudum-route-flying)'
    } as const
    let label = $derived(spaced(vessel))
    let url = $derived(assetUrl(vesselAsset(vessel)))
    let drawn = $derived(VesselPaths[vessel])
</script>

<PieceFrame
    {label}
    {url}
    width={size}
    height={(size * 32) / 48}
    viewBox="0 0 48 32"
    veil={dim ? vesselOutline(vessel) : undefined}
    {x}
    {y}
>
    <path d={drawn.hull} fill="var(--feudum-wood-piece)" stroke="var(--feudum-wood-dark)"></path>
    <path d={drawn.part} fill={PartTokens[vessel]} stroke="var(--feudum-map-ink)" stroke-width="0.5"
    ></path>
</PieceFrame>
