<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { playerId }: { playerId: string } = $props()

    const session = getGameSession()
</script>

<b style:color={session.inkOn(playerId)} style:background={session.colorOf(playerId)}
    >{session.getPlayerName(playerId)}</b
>

<style>
    b {
        display: inline-block;
        max-width: 100%;
        padding: 0 6px 1px;
        overflow: hidden;
        border: 1.5px solid var(--rb-ink);
        border-radius: 4px;
        font-weight: 700;
        line-height: 1.25;
        text-overflow: ellipsis;
        vertical-align: bottom;
        white-space: nowrap;
    }
</style>
