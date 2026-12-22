<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import {
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedPonteGameState, PonteGameState } from '@tabletop/ponte-del-diavolo'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import { PonteGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { CardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'

    let { gameSession }: { gameSession: GameSession<PonteGameState, HydratedPonteGameState> } =
        $props()
    assert(gameSession instanceof PonteGameSession, 'Ponte del Diavolo needs its own game session')
    setGameSession(gameSession)

    // The cards' animators live as long as the table: the Players tab is built afresh whenever
    // it opens or the side column folds, and a presentation playing then must not lose what it
    // has reached.
    const session = getGameSession()
    const cards = new CardAnimator(session)
    const ticker = new ScoreTicker(session)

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
    <div
        class="action-card"
        style:--coping="url({LOOK_URLS['board-coping-8']})"
        style:--water="url({LOOK_URLS['board-water-12']})"
    >
        <ActionPanel />
    </div>
{/snippet}

<div class="ponte-table" {@attach cards.attach} {@attach ticker.attach}>
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--ponte-ink)"
                disabledColor="text-(--ponte-control-off)"
                borderClass="border-b border-(--ponte-panel-edge)"
                bgClass="bg-(--ponte-panel) shadow-(--ponte-panel-shadow)"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--ponte-ink)"
                    disabledColor="text-(--ponte-control-off)"
                    borderClass="rounded-lg border border-(--ponte-panel-edge)"
                    bgClass="rounded-lg bg-(--ponte-panel) shadow-(--ponte-panel-shadow)"
                />
            </div>
            <DefaultTabs
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--ponte-panel) shadow-(--ponte-panel-shadow) border-2 border-transparent rounded-lg text-(--ponte-ink)"
                inactiveTabClass="text-(--ponte-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(60_40_20/0.25)]"
                contentClass="p-0 mt-0 h-full overflow-auto rounded-none bg-transparent dark:bg-transparent"
            >
                {#snippet playersPanel()}
                    <PlayersPanel {cards} {ticker} />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--ponte-ink-quiet)"
                        messageTextColor="text-(--ponte-ink)"
                        composerTextColor="text-(--ponte-ink)"
                        messageHoverColor="hover:bg-(--ponte-panel-hover)"
                        bgColor="bg-(--ponte-panel) shadow-(--ponte-panel-shadow)"
                        inputBgColor="bg-(--ponte-panel-inset)"
                        inputBorderColor="border-(--ponte-panel-rule)"
                        borderColor="border-(--ponte-panel-edge)"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0">
                {@render turnControls()}
            </div>
            <div class="grow-0 overflow-hidden pt-2" style="flex:1; min-height: 40dvh;">
                <ScalingWrapper
                    justify="center"
                    controls="bottom-left"
                    maxScale={4}
                    maxFitScale={2.5}
                    renderAtViewScale
                    expandable
                >
                    <Board />
                    {#snippet overlay()}
                        <div
                            class="pointer-events-auto absolute right-3 bottom-2 z-10 flex items-center gap-1.5"
                        >
                            <OverlayToggle
                                glyph="A1"
                                label="Coordinates"
                                pressed={gameSession.showCoordinates}
                                onToggle={() => gameSession.toggleCoordinates()}
                            />
                            <OverlayToggle
                                label="Top-down view"
                                title={gameSession.topDownView
                                    ? 'Show tilted view'
                                    : 'Show top-down view'}
                                pressed={gameSession.topDownView}
                                onToggle={() => gameSession.toggleTopDownView()}
                            >
                                <!-- A square seen straight down. -->
                                <svg
                                    viewBox="0 0 16 16"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.4"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <rect x="2.5" y="2.5" width="11" height="11" rx="0.5"></rect>
                                    <path d="M8 2.5 V13.5 M2.5 8 H13.5" stroke-width="1"></path>
                                </svg>
                            </OverlayToggle>
                            <!-- The board turned a quarter either way, as in Tak. -->
                            <OverlayToggle
                                label="Turn anticlockwise"
                                onToggle={() => gameSession.turnBoard(-1)}
                            >
                                <!-- The board's square, an arrow running round its corner to the
                                     left. -->
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M 5.33 -2 V -3.33 A 1.33 1.33 0 0 0 4 -4.67 H 0 M 2 -6.67 L 0 -4.67 L 2 -2.67 M 5.33 0.67 V 4 A 1.33 1.33 0 0 1 4 5.33 H -4 A 1.33 1.33 0 0 1 -5.33 4 V -3.33 A 1.33 1.33 0 0 1 -4 -4.67 H -2.67"
                                        class="line"
                                    ></path>
                                </svg>
                            </OverlayToggle>
                            <OverlayToggle
                                label="Turn clockwise"
                                onToggle={() => gameSession.turnBoard(1)}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M -5.33 -2 V -3.33 A 1.33 1.33 0 0 1 -4 -4.67 H 0 M -2 -6.67 L 0 -4.67 L -2 -2.67 M -5.33 0.67 V 4 A 1.33 1.33 0 0 0 -4 5.33 H 4 A 1.33 1.33 0 0 0 5.33 4 V -3.33 A 1.33 1.33 0 0 0 4 -4.67 H 2.67"
                                        class="line"
                                    ></path>
                                </svg>
                            </OverlayToggle>
                        </div>
                    {/snippet}
                    {#snippet toolbar()}
                        <!-- Full screen is a modal dialog, so the turn controls must come inside it. -->
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                <!-- The dialog paints its own dim backdrop, so full screen redraws the table behind the board. -->
                                <div class="fullscreen-backdrop" aria-hidden="true"></div>
                                <div class="fullscreen-controls">
                                    {@render turnControls()}
                                </div>
                            {/if}
                        </div>
                    {/snippet}
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .ponte-table {
        position: relative;
        isolation: isolate;
        background: var(--ponte-table);
        touch-action: manipulation;
        color: var(--ponte-table-ink);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge.
       The history controls sit above the table there, so the board takes all but a
       sliver of the narrower player cards; the tabs drop their icons to fit. */
    @media (width < 40rem) {
        .ponte-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .ponte-table :global(.side-column) {
            width: 260px;
            min-width: 260px;
        }
    }

    /* The prompt on a stretch of the lagoon framed in the board's coping, as the cards are;
       the water drawn no smaller than on the cards, and stretched across a wide screen rather
       than repeated. */
    .action-card {
        margin: 0 8px;
        border: 7px solid transparent;
        border-image: var(--coping) 54 round;
        background: var(--water) 0 0 / max(640px, 100%) auto;
        box-shadow: var(--ponte-panel-shadow);
        color: var(--ponte-on-water);
        text-shadow: var(--ponte-on-water-shadow);
    }

    .fullscreen-backdrop {
        background: var(--ponte-table-deep);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>
