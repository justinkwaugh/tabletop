<script lang="ts">
    import { BirdColor } from '@tabletop/volo'
    import { VIEWS } from '$lib/board/geometry.js'
    import { pieceLook } from '$lib/board/pieces.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A bird's piece, small, for cards and history lines: the board's own look, a pebble pointing
    // up and to the right.
    let { color, size = 16 }: { color: BirdColor; size?: number } = $props()
    const session = getGameSession()
    const look = $derived(
        pieceLook(session.discs, VIEWS.tilted, color === BirdColor.Yellow ? 'yellow' : 'blue', 1)
    )
</script>

<img
    src={look.url}
    width={size}
    height={(size * look.height) / look.width}
    alt=""
    aria-hidden="true"
    draggable="false"
/>

<style>
    img {
        display: inline-block;
    }
</style>
