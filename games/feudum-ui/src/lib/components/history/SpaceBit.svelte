<script lang="ts">
    import { regionOf, type SpaceId } from '@tabletop/feudum'
    import { MapAsset, assetUrl } from '$lib/art/assetMap.js'
    import { MapArea, spaceGeometry } from '$lib/utils/boardGeometry.js'

    /** The board prints no space's number, so none is told. */
    let { spaceId, size }: { spaceId: SpaceId; size: number } = $props()

    const Across = 100

    let region = $derived(regionOf(spaceId))
    let url = $derived(assetUrl(MapAsset))
    let scale = $derived(size / Across)
    let centre = $derived(spaceGeometry(spaceId).centre)
</script>

<span
    class="space-bit"
    title={region}
    style:width="{size}px"
    style:height="{size}px"
    style:--land="var(--feudum-terrain-{region})"
    style:background-image={url ? `url("${url}")` : undefined}
    style:background-size="{MapArea.width * scale}px {MapArea.height * scale}px"
    style:background-position="{(MapArea.x - centre.x) * scale + size / 2}px {(MapArea.y -
        centre.y) *
        scale +
        size / 2}px"
    data-space-bit={spaceId}
></span>

<style>
    .space-bit {
        flex-shrink: 0;
        margin: 3px;
        border-radius: 50%;
        background-color: var(--land);
        background-repeat: no-repeat;
        box-shadow:
            0 0 0 2px var(--land),
            0 0 0 3px var(--feudum-ink);
    }
</style>
