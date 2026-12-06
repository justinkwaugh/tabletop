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
    import type { HydratedVoloGameState, VoloGameState } from '@tabletop/volo'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import { VoloGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'

    let { gameSession }: { gameSession: GameSession<VoloGameState, HydratedVoloGameState> } =
        $props()
    assert(gameSession instanceof VoloGameSession, 'Volo needs its own game session')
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

<div class="volo-table">
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[#2a2519]"
                disabledColor="text-[#bdb4a0]"
                borderClass="border-[#cfc7b4] border-b-2"
                bgClass="bg-[#fbf9f3]"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[#2a2519]"
                    disabledColor="text-[#bdb4a0]"
                    borderClass="rounded-lg border-2 border-[#cfc7b4]"
                    bgClass="rounded-lg bg-[#fbf9f3] shadow-sm"
                />
            </div>
            <DefaultTabs
                activeTabClass="py-1 px-3 bg-[#fbf9f3] border-2 border-transparent rounded-lg text-[#2a2519] shadow-sm"
                inactiveTabClass="text-(--volo-table-ink) py-1 px-3 rounded-lg border-2 border-transparent hover:border-[#b4ac98]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-gray-500"
                        messageTextColor="text-(--volo-ink)"
                        composerTextColor="text-(--volo-ink)"
                        messageHoverColor="hover:bg-(--volo-panel-hover)"
                        bgColor="bg-[#fbf9f3]"
                        inputBgColor="bg-[#fbf9f3]"
                        inputBorderColor="border-[#cfc7b4]"
                        borderColor="border-[#cfc7b4]"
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
                            class="pointer-events-auto absolute top-1 right-3 z-10 flex items-center gap-1.5"
                        >
                            <OverlayToggle
                                glyph="A1"
                                label="Coordinates"
                                hint={gameSession.showCoordinates
                                    ? 'Hide the coordinates'
                                    : 'Show the coordinates round the board'}
                                pressed={gameSession.showCoordinates}
                                onToggle={() => gameSession.toggleCoordinates()}
                            />
                            <!-- Half a turn round, so the far side's birds come nearest. -->
                            <OverlayToggle
                                label="Far side"
                                hint={gameSession.turned
                                    ? 'See the board from your own side again'
                                    : 'See the board from the far side'}
                                pressed={gameSession.turned}
                                onToggle={() => gameSession.toggleTurned()}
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
                            <!-- The edition's plain discs rather than pebbles. -->
                            <OverlayToggle
                                label="Discs"
                                hint={gameSession.discs
                                    ? 'Show the birds as pebbles'
                                    : 'Show the birds as plain discs'}
                                pressed={gameSession.discs}
                                onToggle={() => gameSession.toggleDiscs()}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <ellipse cy="-1.5" rx="6" ry="3" class="line"></ellipse>
                                    <path
                                        d="M -6 -1.5 L -6 1.5 A 6 3 0 0 0 6 1.5 L 6 -1.5"
                                        class="line"
                                    ></path>
                                </svg>
                            </OverlayToggle>
                            <!-- Straight down, as the rules' figures show the sky. -->
                            <OverlayToggle
                                label="Top down"
                                hint={gameSession.flat
                                    ? 'See the board from the near side of the table'
                                    : 'See the board straight down'}
                                pressed={gameSession.flat}
                                onToggle={() => gameSession.toggleFlat()}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="-8 -8 16 16"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M 0 -6.5 L 5.6 -3.25 L 5.6 3.25 L 0 6.5 L -5.6 3.25 L -5.6 -3.25 Z"
                                        class="line"
                                    ></path>
                                    <circle r="1.6" class="line"></circle>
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
    .volo-table {
        background: radial-gradient(
            ellipse at 50% 35%,
            var(--volo-table) 0%,
            var(--volo-table-deep) 100%
        );
        background-attachment: fixed;
        color: var(--volo-ink);
        /* Workaround: iOS holds each tap outside the board (the board's wrapper turns touch
           handling off) to see whether a second makes a double-tap zoom, so the claim strip,
           buttons and cards answered late. Pinch zoom still works. */
        touch-action: manipulation;
    }

    .action-card {
        margin: 0 8px;
        border-radius: 12px;
        background: var(--volo-panel);
        box-shadow:
            inset 0 0 0 1px var(--volo-panel-edge),
            var(--volo-panel-shadow);
    }

    .fullscreen-backdrop {
        background: var(--volo-table-deep);
        position: fixed;
        inset: 0;
        z-index: -1;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>
