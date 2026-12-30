<script lang="ts">
    import { tileDefinition, type Side, type TileId } from '@tabletop/cannes'
    import { tileArt } from '$lib/images/art.js'

    let { tileId, size = 40, turns = 0 }: { tileId: TileId; size?: number; turns?: Side } = $props()

    const height = $derived(Math.round((size * 2) / Math.sqrt(3)))
</script>

<img
    src={tileArt(tileId)}
    width={size}
    {height}
    alt={tileDefinition(tileId).name}
    draggable="false"
    style:rotate="{turns * 60}deg"
/>

<style>
    img {
        display: inline-block;
        flex: none;
        max-width: none;
        height: auto;
        vertical-align: middle;
    }
</style>
