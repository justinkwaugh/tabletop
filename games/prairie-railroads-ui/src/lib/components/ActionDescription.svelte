<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeAction, namesActor, type Description } from '$lib/utils/describeAction.js'
    import DescriptionText from './Description.svelte'

    // The action as one line, after its player's name unless the caller names them already.
    let { action, withActor = true }: { action: GameAction; withActor?: boolean } = $props()

    const gameSession = getGameSession()

    const line: Description = $derived([
        ...(withActor && action.playerId && namesActor(action)
            ? [{ playerId: action.playerId }, ' ']
            : []),
        ...describeAction(gameSession.gameState.map, action)
    ])
</script>

<DescriptionText description={line} />
