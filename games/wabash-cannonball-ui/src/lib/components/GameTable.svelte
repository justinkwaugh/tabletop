<script lang="ts">
    import { untrack } from 'svelte'
    import type { GameSession } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedWabashGameState, WabashGameState } from '@tabletop/wabash-cannonball'
    import { WabashGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'

    let { gameSession }: { gameSession: GameSession<WabashGameState, HydratedWabashGameState> } =
        $props()
    setGameSession(
        untrack(() => {
            assert(
                gameSession instanceof WabashGameSession,
                'Wabash Cannonball needs its own session'
            )
            return gameSession
        })
    )
</script>

<div class="wabash-table" data-testid="wabash-table"></div>
