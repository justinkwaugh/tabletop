<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        ScalingWrapper,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        GameSession,
        HistoryControls
    } from '@tabletop/frontend-components'
    import type {
        HydratedPrairieGameState,
        PrairieProjectedState
    } from '@tabletop/prairie-railroads'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import RailroadsPanel from '$lib/components/RailroadsPanel.svelte'
    import { PrairieGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'
    import { railroadPaneOnRight } from '$lib/utils/tableLayout.svelte.js'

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

    // The zoom and full-screen controls sit in a strip above the map, clear of its drawing.
    const CONTROLS_INSET = 44

    // The shared wrapper exposes full screen only as its dialog becoming modal.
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
    <Header />
    {@render actionControls()}
{/snippet}

{#snippet actionControls()}
    <div class="action-area">
        <ActionPanel />
    </div>
{/snippet}

<div class="prairie-table">
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--pr-ink)]"
                disabledColor="text-[var(--pr-grid)]"
                borderClass="border-[var(--pr-ink)] border-b-2"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--pr-ink)]"
                    disabledColor="text-[var(--pr-grid)]"
                    borderClass="rounded-lg border-2 border-[var(--pr-ink)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Players"
                activeTabClass="py-1 px-3 bg-[var(--pr-ink)] border-2 border-transparent rounded-lg text-[var(--pr-panel)] font-semibold"
                inactiveTabClass="text-[var(--pr-ink)] py-1 px-3 rounded-lg border-2 border-transparent hover:border-[var(--pr-ink)] font-semibold"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--pr-muted)]"
                        bgColor="bg-[var(--pr-panel)]"
                        inputBgColor="bg-[var(--pr-panel)]"
                        inputBorderColor="border-[var(--pr-line)]"
                        borderColor="border-[var(--pr-line)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="table-column">
                <div class="shrink-0">
                    <Header />
                </div>
                <div class="split">
                    <div class="play">
                        <div class="shrink-0">
                            {@render actionControls()}
                        </div>
                        <div class="board-frame">
                            <ScalingWrapper
                                justify="center"
                                controls="top-left"
                                insetTop={CONTROLS_INSET}
                                maxScale={2.5}
                                maxFitScale={1.5}
                                coverBelowScale={0.5}
                                renderAtViewScale
                                expandable
                            >
                                <Board />
                                {#snippet toolbar()}
                                    <!-- Full screen is a modal dialog, so the turn controls come inside it. -->
                                    <div {@attach watchExpansion}>
                                        {#if expanded}
                                            <div class="fullscreen-controls">
                                                {@render turnControls()}
                                            </div>
                                        {/if}
                                    </div>
                                {/snippet}
                            </ScalingWrapper>
                        </div>
                    </div>
                    {#if railroadPaneOnRight.current}
                        <aside class="ledger-pane" aria-label="Railroads">
                            <RailroadsPanel />
                        </aside>
                    {/if}
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .prairie-table {
        background: var(--pr-table);
        color: var(--pr-ink);
    }

    .action-area {
        margin: 0 8px;
        border: 1.5px solid var(--pr-ink);
        border-radius: 10px;
        background: var(--pr-panel);
    }

    .table-column {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .split {
        display: flex;
        flex: 1;
        gap: 8px;
        min-height: 0;
    }

    .play {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
    }

    .board-frame {
        position: relative;
        flex: 1;
        min-height: 40dvh;
        overflow: hidden;
        margin: 8px 8px 0;
        border-radius: 6px;
        background: var(--pr-board-frame);
    }

    .ledger-pane {
        flex: none;
        width: 300px;
        overflow-y: auto;
        padding: 0 8px 8px 0;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
        background: var(--pr-table);
    }

    @media (max-width: 639px) {
        .action-area {
            margin: 0 6px;
        }

        .board-frame {
            margin: 6px 6px 0;
        }
    }
</style>
