<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { isStartProducing } from '@tabletop/cannes'
    import { deedsOf } from '$lib/history/turnLog.js'
    import Name from '../ui/Name.svelte'
    import DeedView from './DeedView.svelte'

    let { action, named }: { action: GameAction; named: boolean } = $props()

    const deeds = $derived(deedsOf([action]))
</script>

<span class:opens={!named}
    >{#if named && action.playerId !== undefined}<Name playerId={action.playerId} />{' '}{/if}
    {#each deeds as deed, index (index)}<DeedView {deed} />{:else}{isStartProducing(action)
            ? 'started producing'
            : 'ended the turn'}{/each}</span
>

<style>
    span {
        display: block;
    }

    .opens::first-letter {
        text-transform: uppercase;
    }
</style>
