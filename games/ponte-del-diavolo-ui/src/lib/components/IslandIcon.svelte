<script lang="ts">
    import type { TileColor } from '@tabletop/ponte-del-diavolo'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'

    // An island drawn as four of the side's tiles, seen as the tilted board shows them; `tile` is
    // one tile's width in pixels.
    let { color, tile = 12 }: { color: TileColor; tile?: number } = $props()

    const LOOKS = [0, 1, 2, 3]
</script>

<span class="island" style:--tile="{tile}px" aria-hidden="true">
    {#each LOOKS as look (look)}<img src={LOOK_URLS[`tile-${color}-${look}-tilt0`]} alt="" />{/each}
</span>

<style>
    .island {
        display: inline-grid;
        grid-template-columns: var(--tile) var(--tile);
        flex: none;
    }

    /* A fine dark line traced round each tile, so a white island shows on the pale panels and
       its four tiles read as stones. */
    .island img {
        width: var(--tile);
        height: var(--tile);
        filter: drop-shadow(0 0 0.6px rgb(40 36 28 / 0.9))
            drop-shadow(0 0 0.3px rgb(40 36 28 / 0.9));
    }
</style>
