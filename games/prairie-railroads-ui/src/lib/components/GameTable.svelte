<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        CustomFont,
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
    import BoardLookButton from '$lib/components/BoardLookButton.svelte'
    import Header from '$lib/components/Header.svelte'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import RailroadsPane from '$lib/components/RailroadsPane.svelte'
    import RailroadsPanel from '$lib/components/RailroadsPanel.svelte'
    import { PrairieGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'
    import { railroadsPane } from '$lib/utils/tableLayout.svelte'
    import AlegreyaBoldFont from '$lib/fonts/Alegreya-Bold.woff2'
    import LibreBaskervilleFont from '$lib/fonts/LibreBaskerville.woff2'
    import LibreBaskervilleItalicFont from '$lib/fonts/LibreBaskerville-Italic.woff2'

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

<!-- Preussische Ostbahn's two faces: Libre Baskerville for text and map names, Alegreya Bold for
     headings, names and figures. -->
<CustomFont
    fontFamily="Prairie Baskerville"
    url={LibreBaskervilleFont}
    format="woff2"
    fontWeight="400 700"
/>
<CustomFont
    fontFamily="Prairie Baskerville"
    url={LibreBaskervilleItalicFont}
    format="woff2"
    fontWeight="400 700"
    fontStyle="italic"
/>
<CustomFont fontFamily="Prairie Alegreya" url={AlegreyaBoldFont} format="woff2" fontWeight="700" />

<div class="prairie-table">
    <!-- The railroads' own pane, where there is one, sits after the game column like the
         sidebar before it; on a phone each peeks 5 vw, so the game column keeps 90 vw. -->
    <DefaultTableLayout showEndSidebar={railroadsPane.current} phoneColumns={{ sidePeekVw: 5 }}>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--pr-table-ink)]"
                disabledColor="text-[var(--pr-table-ink-off)]"
                borderClass="border-[var(--pr-table-ink)] border-b-2"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--pr-table-ink)]"
                    disabledColor="text-[var(--pr-table-ink-off)]"
                    borderClass="rounded-lg border-2 border-[var(--pr-table-ink)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Players"
                activeTabClass="py-1 px-3 bg-[var(--pr-table-ink)] border-2 border-transparent rounded-lg text-[var(--pr-table)] font-semibold"
                inactiveTabClass="text-[var(--pr-table-ink)] py-1 px-3 rounded-lg border-2 border-transparent hover:border-[var(--pr-table-ink)] font-semibold"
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
                        messageTextColor="text-[var(--pr-ink)]"
                        composerTextColor="text-[var(--pr-ink)]"
                        messageHoverColor="hover:bg-[var(--pr-chat-hover)]"
                        bgColor="bg-[var(--pr-card)]"
                        inputBgColor="bg-[var(--pr-card)]"
                        inputBorderColor="border-[var(--pr-line)]"
                        borderColor="border-[var(--pr-line)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet endContent()}
            <RailroadsPane />
        {/snippet}
        {#snippet gameContent()}
            <div class="table-column">
                <div class="shrink-0">
                    <Header />
                </div>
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
                            <!-- The board-look button stands beside the zoom bar, which the wrapper
                                 draws in its corner; here it is in full screen's dialog too. -->
                            <BoardLookButton {expanded} />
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
                {#if !railroadsPane.current}
                    <div class="ledgers">
                        <RailroadsPanel />
                    </div>
                {/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .prairie-table {
        background: var(--pr-table);
        color: var(--pr-table-ink);
        font-family: 'Prairie Baskerville', Georgia, serif;
    }

    /* An atlas card: a slate edge with a fine rule just inside it. */
    .action-area {
        position: relative;
        margin: 0 8px;
        border: 1.5px solid var(--pr-slate);
        border-radius: 12px;
        background: var(--pr-card);
        color: var(--pr-ink);
    }

    .action-area::after {
        position: absolute;
        inset: 2.5px;
        border: 0.9px solid var(--pr-rule);
        border-radius: 9px;
        content: '';
        pointer-events: none;
    }

    .table-column {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .board-frame {
        position: relative;
        flex: 1;
        min-height: 40dvh;
        overflow: hidden;
        margin: 6px 8px 0;
        border-radius: 8px;
        background: var(--pr-table);
    }

    .ledgers {
        flex: none;
        margin: 6px 8px 8px;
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

        .ledgers {
            margin: 6px 6px 8px;
        }
    }
</style>
