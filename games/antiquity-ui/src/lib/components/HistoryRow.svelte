<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Man from './Man.svelte'

    let { playerId, children }: { playerId: string; children?: Snippet } = $props()

    const session = getGameSession()
</script>

<div class="row">
    <Man fill={session.colorOf(playerId)} size={15} />
    <div class="told"><b>{session.nameOf(playerId)}</b> {@render children?.()}</div>
</div>

<style>
    .row {
        display: flex;
        gap: 6px;
        min-width: 0;
    }

    .row > :global(.man) {
        margin-top: 3px;
    }

    .told {
        flex: 1;
        min-width: 0;
    }

    b {
        margin-right: 2px;
        overflow-wrap: anywhere;
    }
</style>
