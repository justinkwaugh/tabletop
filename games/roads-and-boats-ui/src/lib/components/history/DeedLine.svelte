<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { deedOf } from '$lib/history/deeds.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import DeedView from './DeedView.svelte'

    let { action }: { action: GameAction } = $props()

    const session = getGameSession()
    const deed = $derived(deedOf(action))
</script>

{#if deed}<span class="line"><DeedView {deed} fill={session.colorOf(action.playerId)} /></span
    >{:else}{actionWords(action) ?? ''}{/if}

<style>
    .line :global(.deed)::first-letter {
        text-transform: uppercase;
    }
</style>
