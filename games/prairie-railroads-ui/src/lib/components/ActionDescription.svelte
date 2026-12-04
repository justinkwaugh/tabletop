<script lang="ts">
    import { isCallGameAction, type GameAction } from '@tabletop/common'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionLine } from '$lib/utils/describeAction.js'
    import DescriptionText from './Description.svelte'

    // The action as one line, after its player's name; a called game in the platform's words.
    let { action }: { action: GameAction } = $props()

    const gameSession = getGameSession()

    const line = $derived(actionLine(gameSession.gameState.map, action))
</script>

{#if isCallGameAction(action)}
    <CalledGameDescription {action} />
{:else}
    <DescriptionText description={line} />
{/if}
