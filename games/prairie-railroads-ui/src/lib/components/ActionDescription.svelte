<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionLine } from '$lib/utils/describeAction.js'
    import DescriptionText from './Description.svelte'

    // The action as one line, after its player's name.
    let { action }: { action: GameAction } = $props()

    const gameSession = getGameSession()

    const line = $derived(actionLine(gameSession.gameState.map, action))
</script>

<DescriptionText description={line} />
