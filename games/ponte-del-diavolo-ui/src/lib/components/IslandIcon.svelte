<script lang="ts">
    import type { TileColor } from '@tabletop/ponte-del-diavolo'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { TILE_ICON_LOOKS, tileIconName, tileIconSize } from '$lib/board/tileIcon.js'

    // An island drawn as four of the side's tiles, seen as the tilted board shows them, each
    // traced in a fine dark line so a white island shows on the pale panels and its four tiles
    // read as stones; `tile` is one tile's width in pixels.
    let { color, tile = 12 }: { color: TileColor; tile?: number } = $props()

    const icon = $derived(tileIconSize(tile))
</script>

<span
    class="island"
    style:--tile="{tile}px"
    style:--icon="{icon.width}px"
    style:--icon-margin="{icon.margin}px"
    aria-hidden="true"
>
    {#each TILE_ICON_LOOKS as look (look)}<img
            src={LOOK_URLS[tileIconName(color, look)]}
            alt=""
        />{/each}
</span>

<style>
    .island {
        display: inline-grid;
        grid-template-columns: var(--tile) var(--tile);
        flex: none;
    }

    /* Each picture carries its line in a margin round the tile, so it spills over by that much. */
    .island img {
        width: var(--icon);
        height: var(--icon);
        max-width: none;
        margin: var(--icon-margin);
    }
</style>
