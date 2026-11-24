<script lang="ts">
    import { untrack } from 'svelte'
    import {
        ScalingWrapper,
        DefaultSideContent,
        DefaultTableLayout,
        GameSession
    } from '@tabletop/frontend-components'
    import type {
        HydratedPrairieGameState,
        PrairieProjectedState
    } from '@tabletop/prairie-railroads'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import { PrairieGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<PrairieProjectedState, HydratedPrairieGameState> } = $props()

    function ensurePrairieGameSession(
        session: GameSession<PrairieProjectedState, HydratedPrairieGameState>
    ): PrairieGameSession {
        if (session instanceof PrairieGameSession) {
            return session
        }
        throw new Error('GameTable expected a PrairieGameSession')
    }

    setGameSession(untrack(() => ensurePrairieGameSession(gameSession)))
</script>

<div>
    <DefaultTableLayout>
        {#snippet sideContent()}
            <DefaultSideContent>
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
            </DefaultSideContent>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0"></div>
            <div class="grow-0 overflow-hidden" style="flex:1;">
                <ScalingWrapper justify="center" controls="bottom-left">
                    <Board />
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>
