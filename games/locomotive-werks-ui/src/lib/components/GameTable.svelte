<script lang="ts">
    import {
        DefaultTableLayout,
        CustomFont,
        GameSession,
        GameChat,
        HistoryControls,
        DefaultTabs
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedLwGameState, LwProjectedState } from '@tabletop/locomotive-werks'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import ControlBar from '$lib/components/ControlBar.svelte'
    import RoundEnd from '$lib/components/RoundEnd.svelte'
    import { LwGameSession } from '$lib/model/session.svelte'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte'
    import { WIDE_STRIP, stripLayout, useStripLayout } from '$lib/utils/boardLayout.js'
    import LibreBaskervilleFont from '$lib/fonts/LibreBaskerville.woff2'
    import LibreBaskervilleItalicFont from '$lib/fonts/LibreBaskerville-Italic.woff2'
    import PlayfairFont from '$lib/fonts/PlayfairDisplay-BlackItalic.woff2'
    import AbrilFont from '$lib/fonts/AbrilFatface.woff2'

    let { gameSession }: { gameSession: GameSession<LwProjectedState, HydratedLwGameState> } =
        $props()
    assert(gameSession instanceof LwGameSession, 'Locomotive Werks needs its own session')
    setGameSession(gameSession)
    const lwSession = getGameSession()

    // Under 520 px the game column is a phone: the board narrows (as its container queries do)
    // and its dice take the narrow strip, which the dice animators read too.
    const PHONE_WIDTH = 520
    let phone = $state(false)

    function watchWidth(column: HTMLDivElement) {
        const observer = new ResizeObserver(([entry]) => {
            const narrow = entry.contentRect.width < PHONE_WIDTH
            useStripLayout(stripLayout(narrow))
            phone = narrow
        })
        observer.observe(column)
        return () => {
            observer.disconnect()
            useStripLayout(WIDE_STRIP)
        }
    }
</script>

<!-- Taxes and Market Demands keep their summary box, and the game end its box, in the bar's place.
     While a press saves, the summary's button sits under a light veil. -->
{#snippet endBox()}
    {#if gameSession.gameState.result}
        {#if lwSession.gameOver}
            <div class="action-area"><RoundEnd end={lwSession.gameOver} /></div>
        {/if}
    {:else if lwSession.roundEnd}
        <div class="action-area" class:busy={lwSession.busy} aria-busy={lwSession.busy}>
            <RoundEnd end={lwSession.roundEnd} />
        </div>
    {/if}
{/snippet}

<CustomFont
    fontFamily="LW Baskerville"
    url={LibreBaskervilleFont}
    format="woff2"
    fontWeight="400 700"
/>
<CustomFont
    fontFamily="LW Baskerville"
    url={LibreBaskervilleItalicFont}
    format="woff2"
    fontWeight="400 700"
    fontStyle="italic"
/>
<CustomFont fontFamily="LW Playfair" url={PlayfairFont} format="woff2" fontWeight="900" />
<CustomFont fontFamily="LW Abril" url={AbrilFont} format="woff2" fontWeight="400" />

<div class="lw-table">
    <!-- On a phone the board takes the whole width: the side column sits a swipe away, one
         column per swipe, instead of peeking in over the board's edge. -->
    <DefaultTableLayout phoneColumns={{ sidePeekVw: 0, paged: true }}>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[#2b2418]"
                disabledColor="text-[#6f6450]"
                borderClass="border-[#2b2418] border-b-2"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[#2b2418]"
                    disabledColor="text-[#6f6450]"
                    borderClass="rounded-lg border-2 border-[#2b2418]"
                />
            </div>
            <DefaultTabs
                playersTitle="Engineers"
                activeTabClass="py-1 px-3 bg-[#2b2418] border-2 border-transparent rounded-lg text-[#fffdf8]"
                inactiveTabClass="text-[#2b2418] py-1 px-3 rounded-lg border-2 border-transparent hover:border-[#2b2418]"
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
                        bgColor="bg-black"
                        inputBgColor="bg-black"
                        inputBorderColor="border-gray-500"
                        borderColor="border-gray-500"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <!-- The bar above the board, at the foot of the column on a phone; the summary and
                 game-end boxes stand in its place. -->
            <div class="table-column" {@attach watchWidth}>
                {#if gameSession.gameState.result || lwSession.roundEnd}
                    <div class="end-box">{@render endBox()}</div>
                {:else}
                    <div class="bar-slot"><ControlBar /></div>
                {/if}
                <div class="board-scroll">
                    <Board {phone} />
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    /* The board's colours, named once: a warm flat surface, its header a step darker, raised
       controls a step lighter, hairlines in a darker shade of the same hue, and one amber accent
       for what the viewer can act on or what changed. */
    .lw-table {
        --lw-ink: #2b2418;
        --lw-soft: #6f6450;
        --lw-faint: #a89f8b;
        --lw-line: #ddd3bf;
        --lw-hair: #ebe4d5;
        --lw-dash: #c9bea6;
        --lw-flow: #b8ad94;
        --lw-paper: #f2ecdf;
        --lw-card: #fbf9f3;
        --lw-raised: #fffdf8;
        --lw-mine: #f6efe2;
        --lw-surround: #ddd5c3;
        --lw-gold: #b5790a;
        --lw-gold-fill: #fbe7b5;
        --lw-gold-drop: #e2c98f;
        --lw-gold-deep: #7d5300;
        --lw-on-gold: #ffffff;
        --lw-on-ink: #ffffff;
        --lw-ink-drop: #000000;
        --lw-spin-track: #ffffff4d;
        --lw-tag-grey: #6f6450;
        --lw-werk-drop: #00000047;
        --lw-stripe: #fffdf8;
        --lw-tile-ink: #1b1b1b;
        --lw-tile-edge: #0000002e;
        --lw-shape: #1b1b1b;
        --lw-shape-edge: #ffffff;
        --lw-serif: Times, 'Times New Roman', 'TeX Gyre Termes', 'Nimbus Roman', serif;
        background: var(--lw-surround);
    }

    /* The boxes in the summary lay out by its width, not the window's: below 56rem (a phone, or a
       tablet beside the sidebar) they stack their columns. */
    .action-area {
        container: lw-action / inline-size;
        border: 2px solid #232d36;
        border-radius: 12px;
        background: #e9eef2;
        box-shadow: 0 2px 6px rgba(16, 28, 40, 0.18);
    }

    /* The veil: a light layer over each control's own colours, with no hover or press. */
    .busy :global(:is(button, label):not(.saving)) {
        position: relative;
        pointer-events: none;
    }

    .busy :global(:is(button, label):not(.saving))::after {
        content: '';
        position: absolute;
        inset: -2px;
        border-radius: inherit;
        background: rgba(240, 244, 247, 0.62);
    }

    /* The game column is the layout's container: the bar and the board choose desktop (860 px
       and up), tablet, or phone (under 520 px) by its width, which the window alone sets. */
    .table-column {
        container: lw-table / inline-size;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        padding: 0 8px;
    }

    .end-box,
    .bar-slot {
        flex: none;
    }

    .board-scroll {
        flex: 1;
        min-height: 40dvh;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior-y: contain;
    }

    .end-box + .board-scroll {
        margin-top: 8px;
    }

    /* A phone's board runs to the column's edge. */
    @media (width < 40rem) {
        .table-column {
            padding: 0;
        }
    }

    @container lw-table (width < 520px) {
        .bar-slot {
            order: 2;
        }

        .board-scroll {
            min-height: 0;
            margin-bottom: 6px;
        }
    }
</style>
