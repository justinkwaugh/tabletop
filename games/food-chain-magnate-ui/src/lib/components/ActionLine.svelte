<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { tell } from '$lib/utils/describe.js'

    let { action, named = true }: { action: GameAction; named?: boolean } = $props()

    const session = getGameSession()
    const told = $derived(tell(action))
</script>

{#if told}
    {#if told.playerId && named}<b>{session.nameOf(told.playerId)}</b>{' '}{/if}{told.text}
{/if}
