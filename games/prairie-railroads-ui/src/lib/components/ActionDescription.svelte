<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        describeAction,
        namesActor,
        type Description as Line
    } from '$lib/utils/describeAction.js'
    import Description from './Description.svelte'

    // The action as one line, after its player's name unless the caller names them already.
    let { action, withActor = true }: { action: GameAction; withActor?: boolean } = $props()

    const gameSession = getGameSession()

    const line: Line = $derived([
        ...(withActor && action.playerId && namesActor(action)
            ? [{ playerId: action.playerId }, ' ']
            : []),
        ...describeAction(gameSession.gameState.map, action)
    ])
</script>

<Description description={line} />
