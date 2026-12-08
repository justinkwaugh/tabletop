<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { assert } from '@tabletop/common'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import type {
        BridgesGameState,
        HydratedBridgesGameState
    } from '@tabletop/bridges-of-shangri-la'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import GameEndPanel from '$lib/components/GameEndPanel.svelte'
    import Header from '$lib/components/Header.svelte'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import VillagePicker from '$lib/components/VillagePicker.svelte'
    import { BridgesGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'
    import FellDWPica from '$lib/fonts/IMFellDWPica-400.woff2'
    import AlegreyaSans400 from '$lib/fonts/AlegreyaSans-400.woff2'
    import AlegreyaSans500 from '$lib/fonts/AlegreyaSans-500.woff2'
    import AlegreyaSans700 from '$lib/fonts/AlegreyaSans-700.woff2'
    import roughEdge from '$lib/images/rough-edge.svg'

    let { gameSession }: { gameSession: GameSession<BridgesGameState, HydratedBridgesGameState> } =
        $props()
    const session = untrack(() => gameSession)
    assert(
        session instanceof BridgesGameSession,
        'Bridges of Shangri-La needs its own game session'
    )
    setGameSession(session)

    let scaling: ScalingWrapper | undefined = $state()
    const scale = $derived(scaling?.viewScale() ?? 1)
    session.readScaleFrom(() => scale)

    let expanded = $state(false)
    const watchExpansion: Attachment<HTMLElement> = (node) => {
        const dialog = node.closest('dialog')
        if (!dialog) return
        const read = () => {
            expanded = dialog.matches(':modal')
        }
        const observer = new MutationObserver(read)
        observer.observe(dialog, { attributes: true, attributeFilter: ['role'] })
        read()
        return () => observer.disconnect()
    }
</script>

{#snippet turnControls()}
    <div class="sheet" style:--rough-edge={`url("${roughEdge}")`}>
        <Header />
        {#if session.gameState.result && !session.isViewingHistory}
            <GameEndPanel />
        {:else}
            <ActionPanel />
        {/if}
    </div>
{/snippet}

<CustomFont fontFamily="Bridges Display" url={FellDWPica} format="woff2" />
<CustomFont fontFamily="Bridges Body" url={AlegreyaSans400} format="woff2" fontWeight="400" />
<CustomFont fontFamily="Bridges Body" url={AlegreyaSans500} format="woff2" fontWeight="500" />
<CustomFont fontFamily="Bridges Body" url={AlegreyaSans700} format="woff2" fontWeight="700" />

<div class="bridges-table">
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[#fde3b4]"
                disabledColor="text-[#4b5f8f]"
                borderClass="border-[#4b5f8f] border-b-2"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[#fde3b4]"
                    disabledColor="text-[#4b5f8f]"
                    borderClass="rounded-md border-2 border-[#4b5f8f]"
                />
            </div>
            <DefaultTabs
                activeTabClass="py-1 px-3 bg-[#fde3b4] border-2 border-transparent rounded-md text-[#1b1712]"
                inactiveTabClass="text-[#b9c6e6] py-1 px-3 rounded-md border-2 border-transparent hover:border-[#4b5f8f]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[#8d9cc4]"
                        bgColor="bg-[#151d3a]"
                        inputBgColor="bg-[#151d3a]"
                        inputBorderColor="border-[#4b5f8f]"
                        borderColor="border-[#4b5f8f]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0">
                {@render turnControls()}
            </div>
            <div class="board-area">
                <ScalingWrapper
                    bind:this={scaling}
                    justify="center"
                    controls="bottom-left"
                    expandable
                    renderAtViewScale
                >
                    <Board {scale} />
                    {#snippet toolbar()}
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                {@render turnControls()}
                            {/if}
                            <VillagePicker />
                        </div>
                    {/snippet}
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .bridges-table {
        background: #202b52;
        color: #f4ead8;
        font-family: 'Bridges Body', system-ui, sans-serif;
        font-variant-numeric: lining-nums;
    }

    .sheet {
        position: relative;
        z-index: 2;
        background: #fde3b4;
        color: #1b1712;
    }

    .sheet::after {
        content: '';
        position: absolute;
        top: calc(100% - 1px);
        right: 0;
        left: 0;
        height: 12px;
        background: var(--rough-edge) repeat-x;
        pointer-events: none;
    }

    .board-area {
        flex: 1;
        min-height: 40dvh;
        overflow: hidden;
        padding-top: 14px;
    }
</style>
