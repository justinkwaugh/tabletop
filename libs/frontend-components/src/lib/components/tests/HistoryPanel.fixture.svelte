<script lang="ts">
    import { untrack } from 'svelte'
    import type { GameSession } from '$lib/model/gameSession.svelte.js'
    import { setGameSession } from '$lib/model/gameSessionContext.js'
    import DefaultTableLayout from '../DefaultTableLayout.svelte'
    import DefaultTabs from '../DefaultTabs.svelte'
    import HistoryControls from '../HistoryControls.svelte'
    import ScalingWrapper from '../ScalingWrapper.svelte'
    import TabWorkspace from '../TabWorkspace.svelte'

    let { session, workspace = false }: { session: GameSession<any, any>; workspace?: boolean } =
        $props()
    setGameSession(untrack(() => session))

    let sideFolded = $state(false)
</script>

{#snippet workspaceTabs()}
    <div style="position: relative; height: 200px">
        <TabWorkspace
            tabs={[
                { id: 'Map', label: 'Map' },
                { id: 'History', label: 'History' }
            ]}
            historyTabs={['History']}
        >
            {#snippet children(id)}<p>{id === 'History' ? 'What happened' : 'The map'}</p>{/snippet}
        </TabWorkspace>
    </div>
{/snippet}

<div class="flex flex-col w-screen overflow-auto">
    <DefaultTableLayout bind:sideFolded>
        {#snippet foldedSideContent()}<p>Folded</p>{/snippet}
        {#snippet sideContent()}
            {#if workspace}<p>Players</p>
            {:else}
                <DefaultTabs>
                    {#snippet playersPanel()}<p>Players</p>{/snippet}
                    {#snippet history()}<p>What happened</p>{/snippet}
                </DefaultTabs>
            {/if}
        {/snippet}
        {#snippet gameContent()}
            <div class="max-sm:hidden" data-testid="game-controls"><HistoryControls /></div>
            <div style="height: 300px">
                <ScalingWrapper controls="top-left" expandable>
                    {#snippet toolbar()}
                        <div data-testid="board-controls"><HistoryControls /></div>
                    {/snippet}
                    <div style="width: 300px; height: 200px">Board</div>
                </ScalingWrapper>
            </div>
            {#if workspace}{@render workspaceTabs()}{/if}
        {/snippet}
    </DefaultTableLayout>
</div>
