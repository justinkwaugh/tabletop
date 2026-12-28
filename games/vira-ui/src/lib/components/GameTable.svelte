<script lang="ts">
    import { untrack } from 'svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import type { HydratedViraGameState, ViraProjectedState } from '@tabletop/vira'
    import Header from '$lib/components/Header.svelte'
    import ActionArea from '$lib/components/ActionArea.svelte'
    import Board from '$lib/components/Board.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import History from '$lib/components/History.svelte'
    import { ViraGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'
    import { prefetchClassicCards } from '$lib/utils/classicCards.js'

    let { gameSession }: { gameSession: GameSession<ViraProjectedState, HydratedViraGameState> } =
        $props()

    function ensureViraGameSession(
        session: GameSession<ViraProjectedState, HydratedViraGameState>
    ): ViraGameSession {
        if (session instanceof ViraGameSession) {
            return session
        }
        throw new Error('GameTable expected a ViraGameSession')
    }

    const session = untrack(() => ensureViraGameSession(gameSession))
    setGameSession(session)

    function prefetchFaces() {
        if (session.classicCards) {
            prefetchClassicCards()
        }
    }

    // The room the table is fitted into; a phone table takes its shape.
    let roomWidth = $state(0)
    let roomHeight = $state(0)
    // On phones the hand spans the table's foot, so the zoom controls go to the free top right,
    // and give way there to a hand's summary, which needs the height and has its × there.
    const narrow = new MediaQuery('max-width: 640px')
    const controls = $derived(
        !narrow.current ? 'bottom-left' : session.openSummary ? 'none' : 'top-right'
    )
    // A large screen fits the table up to this much bigger than its natural size, inside a margin.
    const MaxFitScale = 1.5
</script>

<div class="vira-table" aria-busy={gameSession.busy} {@attach prefetchFaces}>
    <DefaultTableLayout phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}>
        {#snippet mobileControlsContent()}
            <HistoryControls />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden"><HistoryControls /></div>
            <DefaultTabs>
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0">
                <Header />
                <ActionArea />
            </div>
            <div
                class="relative grow-0 overflow-hidden"
                style="flex:1;"
                bind:clientWidth={roomWidth}
                bind:clientHeight={roomHeight}
            >
                <ScalingWrapper
                    justify="center"
                    {controls}
                    maxScale={MaxFitScale}
                    maxFitScale={MaxFitScale}
                    expandable
                >
                    <div class:margin={!narrow.current}>
                        <Board room={{ width: roomWidth, height: roomHeight }} />
                    </div>
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .margin {
        padding: 12px 16px 16px;
    }

    .vira-table {
        min-height: 100%;
        background: radial-gradient(ellipse at top, #1f3f58, #0b1a27 70%);
        color: #f1e7cf;
        /* The Undo and Redo lists and Restart turn's question, as the bid menu looks. */
        --header-popover-border: 1px solid rgb(232 195 90 / 0.45);
        --header-popover-radius: 10px;
        --header-popover-surface: rgb(13 30 45);
        --header-popover-text: #f1e7cf;
        --header-popover-dim: rgb(241 231 207 / 0.55);
        --header-popover-accent: #e8c35a;
        --header-popover-rule: rgb(232 195 90 / 0.45);
        --header-popover-row-rule: rgb(241 231 207 / 0.08);
        --header-popover-hover: rgb(232 195 90 / 0.2);
        --header-popover-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        --header-popover-button-border: 1px solid #e8c35a;
        --header-popover-solid: #e8c35a;
        --header-popover-solid-text: #1b1206;
    }
</style>
