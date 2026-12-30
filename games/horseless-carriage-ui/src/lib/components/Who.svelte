<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'

    let { playerId, size = 19 }: { playerId: string; size?: number } = $props()
    const session = getGameSession()
</script>

<span class="who"><BrandMark {playerId} {size} /><b>{session.nameOf(playerId)}</b></span>

<style>
    .who {
        display: inline-flex;
        gap: 5px;
        align-items: center;
        min-width: 0;
        vertical-align: bottom;
    }

    b {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
