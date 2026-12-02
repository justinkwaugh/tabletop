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
    import type { HydratedTakGameState, TakGameState } from '@tabletop/tak'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import { TakGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'

    let { gameSession }: { gameSession: GameSession<TakGameState, HydratedTakGameState> } = $props()
    assert(gameSession instanceof TakGameSession, 'Tak needs its own game session')
    setGameSession(gameSession)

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
    <div class="action-card">
        <ActionPanel />
    </div>
{/snippet}

<div class="tak-table">
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--tak-ink)"
                disabledColor="text-(--tak-control-off)"
                borderClass="border-b border-(--tak-panel-edge)"
                bgClass="bg-(--tak-panel) shadow-(--tak-panel-shadow)"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--tak-ink)"
                    disabledColor="text-(--tak-control-off)"
                    borderClass="rounded-lg border border-(--tak-panel-edge)"
                    bgClass="rounded-lg bg-(--tak-panel) shadow-(--tak-panel-shadow)"
                />
            </div>
            <DefaultTabs
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--tak-panel) shadow-(--tak-panel-shadow) border-2 border-transparent rounded-lg text-(--tak-ink)"
                inactiveTabClass="text-(--tak-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(255_255_255/0.5)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--tak-ink-quiet)"
                        messageTextColor="text-(--tak-ink)"
                        composerTextColor="text-(--tak-ink)"
                        messageHoverColor="hover:bg-(--tak-panel-hover)"
                        bgColor="bg-(--tak-panel) shadow-(--tak-panel-shadow)"
                        inputBgColor="bg-(--tak-panel-inset)"
                        inputBorderColor="border-(--tak-panel-rule)"
                        borderColor="border-(--tak-panel-edge)"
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
                    maxFitScale={1.6}
                    renderAtViewScale
                    expandable
                >
                    <Board />
                    {#snippet overlay()}
                        <!-- Two rows in the bottom-right corner, clear of the zoom controls. -->
                        <div
                            class="pointer-events-auto absolute right-3 bottom-2 z-10 grid grid-cols-4 gap-1.5"
                        >
                            <OverlayToggle
                                label="Tak warning"
                                pressed={gameSession.takWarning}
                                onToggle={() => gameSession.toggle('takWarning')}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path d="M 0 -6.5 L 7 6 H -7 Z" class="line"></path>
                                    <path d="M 0 -2 V 2" class="line"></path>
                                    <circle cy="4.1" r="0.6" class="dot"></circle>
                                </svg>
                            </OverlayToggle>
                            <OverlayToggle
                                label="Square pieces"
                                pressed={gameSession.squarePieces}
                                onToggle={() => gameSession.toggle('squarePieces')}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <rect
                                        x="-5.5"
                                        y="-5.5"
                                        width="11"
                                        height="11"
                                        rx="1.5"
                                        class="line"
                                    ></rect>
                                </svg>
                            </OverlayToggle>
                            <!-- Tall stacks shrink to a height unless a player would rather see
                                 them whole and turn the board to see past them. -->
                            <OverlayToggle
                                label="Stack limit"
                                pressed={gameSession.shrinkStacks}
                                onToggle={() => gameSession.toggle('shrinkStacks')}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path d="M -5 5 H 5 M -5 2 H 5 M -5 -1 H 5" class="line"></path>
                                    <path d="M -6.5 -5 H 6.5" class="line"></path>
                                    <path d="M -2 -7.5 L 0 -5.5 L 2 -7.5" class="line"></path>
                                </svg>
                            </OverlayToggle>
                            <OverlayToggle
                                glyph="A1"
                                label="Coordinates"
                                pressed={gameSession.showCoordinates}
                                onToggle={() => gameSession.toggle('showCoordinates')}
                            />
                            <OverlayToggle
                                label="Flat view"
                                pressed={gameSession.flatBoard}
                                onToggle={() => gameSession.toggle('flatBoard')}
                            >
                                <!-- The board seen straight down: a square grid. -->
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M -6 -6 H 6 V 6 H -6 Z M -2 -6 V 6 M 2 -6 V 6 M -6 -2 H 6 M -6 2 H 6"
                                        class="line thin"
                                    ></path>
                                </svg>
                            </OverlayToggle>
                            <OverlayToggle
                                label="Quarter turn"
                                pressed={gameSession.quarterTurn}
                                onToggle={() => gameSession.toggle('quarterTurn')}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path d="M -5.5 2 A 5.5 5.5 0 1 1 2 5.5" class="line"></path>
                                    <path d="M -0.6 3.2 L 2.2 5.5 L -0.4 7.6" class="line"></path>
                                </svg>
                            </OverlayToggle>
                            <OverlayToggle
                                label="Far side"
                                pressed={gameSession.turned}
                                onToggle={() => gameSession.toggle('turned')}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path d="M -5.5 -1 A 5.5 5.5 0 0 1 4.5 -3.2" class="line"
                                    ></path>
                                    <path d="M 2 -5 L 4.8 -3 L 2.2 -0.8" class="line"></path>
                                    <path d="M 5.5 1 A 5.5 5.5 0 0 1 -4.5 3.2" class="line"></path>
                                    <path d="M -2 5 L -4.8 3 L -2.2 0.8" class="line"></path>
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
    .tak-table {
        position: relative;
        isolation: isolate;
        background: radial-gradient(
            ellipse at 55% 40%,
            var(--tak-table-glow) 0%,
            var(--tak-table) 45%,
            var(--tak-table-deep) 100%
        );
        background-attachment: fixed;
        color: var(--tak-table-ink);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge.
       The history controls sit above the table there, so the board takes all but a
       sliver of the narrower player cards; the tabs drop their icons to fit. */
    @media (width < 40rem) {
        .tak-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .tak-table :global(div:has(+ .game-column)) {
            width: 260px;
            min-width: 260px;
        }
    }

    .action-card {
        margin: 0 8px;
        border-radius: 12px;
        background: var(--tak-panel);
        box-shadow:
            inset 0 0 0 1px var(--tak-panel-edge),
            var(--tak-panel-shadow);
    }

    .fullscreen-backdrop {
        background: var(--tak-table-deep);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>
