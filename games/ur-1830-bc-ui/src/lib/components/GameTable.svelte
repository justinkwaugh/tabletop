<script lang="ts">
    import { untrack } from 'svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        HistoryControls,
        ScalingWrapper,
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedUrGameState, UrGameState } from '@tabletop/ur-1830-bc'
    import { UrGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import cinzel from '$lib/fonts/Cinzel-Latin.woff2'
    import inter from '$lib/fonts/Inter-Variable-Latin.woff2'
    import garamond from '$lib/fonts/EBGaramond-Latin.woff2'
    import ruqaa from '$lib/fonts/ArefRuqaa-Latin.woff2'
    import PrintedBoard, { printedBoardSize } from './printed/PrintedBoard.svelte'
    import ActionArea from './actions/ActionArea.svelte'
    import Header from './Header.svelte'
    import InvasionWarning from './InvasionWarning.svelte'
    import History from './History.svelte'
    import HistoryMapDialog from './HistoryMapDialog.svelte'
    import LandPrices from './board/LandPrices.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import RealmPanel from './RealmPanel.svelte'
    import WaterSend from './board/WaterSend.svelte'

    let { gameSession }: { gameSession: GameSession<UrGameState, HydratedUrGameState> } = $props()
    const session = untrack(() => {
        assert(gameSession instanceof UrGameSession, 'Ur, 1830 BC needs its own session')
        return gameSession
    })
    setGameSession(session)

    // The states and nations take a pane of their own on wide screens (the end column beside the
    // map) and on phones (the page a swipe past the map); between the two they follow the map
    // down the column.
    const realmPane = new MediaQuery('(width < 40rem), (min-width: 1280px)')

    const boardSize = printedBoardSize()
    const boardAspect = `${boardSize.width} / ${boardSize.height}`
</script>

<CustomFont fontFamily="Ur Cinzel" url={cinzel} format="woff2" fontWeight="400 900" />
<CustomFont fontFamily="Ur Ruqaa" url={ruqaa} format="woff2" fontWeight="400" />
<CustomFont fontFamily="Ur Garamond" url={garamond} format="woff2" fontWeight="400 800" />
<CustomFont fontFamily="Ur Inter" url={inter} format="woff2" fontWeight="100 900" />

<div class="ur-table" data-testid="ur-table" style:--board-aspect={boardAspect}>
    <DefaultTableLayout
        showEndSidebar={realmPane.current}
        phoneColumns={{ sidePeekVw: 5, paged: true, sideWidth: '90dvw' }}
    >
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--ur-shell)]"
                disabledColor="text-[var(--ur-shell)]/40"
                borderClass="border-b border-[var(--ur-shell)]/30"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--ur-shell)]"
                    disabledColor="text-[var(--ur-shell)]/40"
                    borderClass="rounded-[6px] border border-[var(--ur-shell)]/30"
                />
            </div>
            <!-- The panels keep the wheel: past a panel's end the page does not scroll. -->
            <DefaultTabs
                playersTitle="Players"
                contentClass="relative p-0 mt-0 dark:bg-transparent h-full overflow-auto overscroll-contain rounded-lg"
                activeTabClass="py-1 px-3 rounded-[6px] bg-[var(--ur-shell)] text-[var(--ur-bitumen)] font-bold"
                inactiveTabClass="py-1 px-3 rounded-[6px] text-[var(--ur-shell)] font-bold hover:bg-[var(--ur-shell)]/15"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--ur-bitumen)]/70"
                        messageTextColor="text-[var(--ur-bitumen)]"
                        composerTextColor="text-[var(--ur-bitumen)]"
                        messageHoverColor="hover:bg-[var(--ur-clay)]/40"
                        bgColor="bg-[var(--ur-shell)]"
                        inputBgColor="bg-[var(--ur-shell)]"
                        inputBorderColor="border-[var(--ur-bitumen)]/30"
                        borderColor="border-[var(--ur-bitumen)]/30"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet endContent()}
            <div class="pane">
                <RealmPanel />
            </div>
        {/snippet}
        {#snippet gameContent()}
            <div class="column">
                <Header />
                <div class="action-area">
                    <InvasionWarning />
                    <ActionArea />
                </div>
                <div class="price-strip">
                    <LandPrices prices={session.gameState.prices} />
                </div>
                <div class="board-frame" class:alone={realmPane.current}>
                    <!-- On a phone the whole map would be too small to tap: it rests filling the
                         frame's height instead, and pans sideways to the rest. -->
                    <ScalingWrapper
                        justify="center"
                        controls="bottom-left"
                        maxScale={2}
                        coverBelowScale={0.4}
                        renderAtViewScale
                        expandable
                    >
                        {#snippet toolbar()}
                            <WaterSend />
                        {/snippet}
                        <PrintedBoard />
                    </ScalingWrapper>
                </div>
                {#if !realmPane.current}
                    <div class="under">
                        <RealmPanel />
                    </div>
                {/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
    <HistoryMapDialog />
</div>

<style>
    .ur-table {
        background: var(--ur-page);
        color: var(--ur-text);
    }
    /* Each scrolling pane is positioned, so the hidden labels in it scroll with it: anchored any
       higher, those past the pane's end stretch the table and the whole table scrolls. */
    .column,
    .pane {
        position: relative;
    }
    .column {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        overflow-y: auto;
    }
    .pane {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
    }
    .under {
        margin: 0 8px 8px;
    }
    /* The scribe's tablet: shell, bordered in bitumen. */
    .action-area {
        flex-shrink: 0;
        margin: 4px 8px 0;
        border: 2px solid var(--ur-tablet-edge, var(--ur-bitumen));
        border-radius: 8px;
        background: var(--ur-tablet, var(--ur-shell));
    }
    /* Under the invasion warning the state's band is no longer the tablet's top edge. */
    .action-area :global(.warning + .panel .state-band) {
        border-radius: 0;
    }
    .price-strip {
        flex-shrink: 0;
        margin: 4px 8px 0;
        padding: 5px 12px;
        border: 2px solid var(--ur-tablet-edge, var(--ur-bitumen));
        border-radius: 8px;
        background: var(--ur-tablet, var(--ur-shell));
    }
    /* Under the map the realm follows, so the frame is as tall as the map fitted to its width. */
    .board-frame {
        position: relative;
        flex: 0 0 auto;
        aspect-ratio: var(--board-aspect);
        max-height: 80dvh;
        margin: 8px 8px 8px;
        overflow: hidden;
        border-radius: 8px;
    }
    /* Beside the realm's pane the map takes the rest of the column. */
    .board-frame.alone {
        flex: 1 1 auto;
        aspect-ratio: auto;
        max-height: none;
        min-height: 50dvh;
    }
    @media (max-width: 639px) {
        .action-area,
        .price-strip {
            margin: 4px 6px 0;
        }
        .price-strip {
            padding: 4px 8px;
        }
        .board-frame {
            margin: 6px;
        }
    }
</style>
