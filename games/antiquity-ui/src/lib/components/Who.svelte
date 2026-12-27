<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Man from './Man.svelte'

    let { playerId, size = 15 }: { playerId: string; size?: number } = $props()

    const session = getGameSession()
</script>

<span class="who"
    ><Man fill={session.colorOf(playerId)} {size} /><b>{session.nameOf(playerId)}</b></span
>

<style>
    .who {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        vertical-align: bottom;
    }

    b {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
