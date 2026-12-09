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
    import InterFont from '$lib/fonts/Inter-Variable-Latin.woff2'
    import RobotoCondensedFont from '$lib/fonts/RobotoCondensed-Bold-Latin.woff2'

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
<!-- The board and the bar: Inter for words, Roboto Condensed bold for figures. -->
<CustomFont fontFamily="LW Inter" url={InterFont} format="woff2" fontWeight="100 900" />
<CustomFont
    fontFamily="LW Roboto Condensed"
    url={RobotoCondensedFont}
    format="woff2"
    fontWeight="700"
/>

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
            <!-- The bar above the board at every width; the summary and game-end boxes stand in
                 its place. -->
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
    /* The works office, named once. The board is an order book: aged ledger paper with green feint
       rules and red double rules, bound in oxblood buckram with stitched leather corners, lying on
       a riveted blackened-steel desk that carries the bar. Entries in blue-black ink; brass marks
       only what the viewer can choose or what changed. Every texture is drawn in CSS: SVG noise
       for the paper's grain and fibre, the cloth's weave and the steel's brushing, a rivet, the
       engraved locomotive of the book's title line and the rough edge of the clerk's stamp. */
    .lw-table {
        --lw-ink: #1a2e4f;
        --lw-soft: #4f6a5a;
        --lw-faint: #6f8775;
        --lw-line: #a9c6a3;
        --lw-hair: #bcd5b6;
        --lw-dash: #8fb08a;
        --lw-flow: #8fae8a;
        --lw-paper: #e6efdf;
        --lw-card: #eef5e8;
        --lw-raised: #f8fbf5;
        --lw-mine: #2f5a2a12;
        --lw-surround: #ddd5c3;
        --lw-red: #b5402f;
        --lw-red-text: #a63a2b;
        --lw-stamp: #b5402fcc;
        --lw-stamp-faint: #b5402f99;
        --lw-gold: #c98a1c;
        --lw-gold-fill: #f5e0ad;
        --lw-gold-deep: #6b4308;
        --lw-on-gold: #1d1606;
        --lw-on-ink: #ffffff;
        --lw-ink-drop: #0b1626;
        --lw-spin-track: #00000033;
        --lw-tag-grey: #4f6a5a;
        --lw-werk-drop: transparent;
        --lw-stripe: #f8fbf5;
        --lw-tile-ink: #1b1b1b;
        --lw-tile-edge: #0000004d;
        --lw-tile-pale-ink: #6f8775;
        --lw-shape: #1b1b1b;
        --lw-shape-edge: #ffffff;
        --lw-desk: #23282b;
        --lw-desk-top: #2a3033;
        --lw-desk-foot: #1d2124;
        --lw-on-desk: #eef1ee;
        --lw-on-desk-quiet: #eef1ee99;
        --lw-desk-line: #ffffff59;
        --lw-cloth: #5f1d21;
        --lw-corner: #241010;
        --lw-thread: #d9c79a;
        --lw-thread-faint: #d9c79a99;
        --lw-brass: linear-gradient(180deg, #dca33a, #b97a14);
        --lw-brass-light: #ffe2a0;
        --lw-brass-shadow: #f2c76b;
        --lw-on-brass: #241703;
        --lw-plate: linear-gradient(180deg, #e6b552, #b8811f 55%, #9c6a14);
        --lw-plate-light: #ffe7a8;
        --lw-plate-edge: #3d2a0c;
        --lw-plate-shadow: #f6d488;
        --lw-on-plate: #3b2606;
        --lw-words: 'LW Inter', system-ui, sans-serif;
        --lw-figures: 'LW Roboto Condensed', 'Arial Narrow', sans-serif;
        --lw-grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .16 0 0 0 0 .26 0 0 0 0 .14 0 0 0 .11 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
        --lw-fibre: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Cfilter id='f'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.03 .6' numOctaves='2' seed='4' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .2 0 0 0 0 .32 0 0 0 0 .18 0 0 0 .22 -.09'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23f)'/%3E%3C/svg%3E");
        --lw-weave: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='w'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9 .25' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 -.1'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23w)'/%3E%3C/svg%3E");
        --lw-steel: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='s'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.004 .9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23s)'/%3E%3C/svg%3E");
        --lw-rivet: radial-gradient(
            circle at 45% 40%,
            #8a9398 0 1.2px,
            #50585c 2px,
            #15191b 3.2px,
            transparent 3.8px
        );
        --lw-loco: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 26' width='64' height='26'%3E%3Cg fill='%23b5402f'%3E%3Crect x='12' y='9' width='30' height='9' rx='4'/%3E%3Crect x='39' y='3' width='15' height='15' rx='1'/%3E%3Crect x='37' y='1.5' width='19' height='2.5' rx='1'/%3E%3Crect x='15' y='2' width='5' height='8'/%3E%3Crect x='13.5' y='1' width='8' height='2.5' rx='1'/%3E%3Ccircle cx='29' cy='9' r='3.2'/%3E%3Crect x='6' y='17' width='52' height='2'/%3E%3Cpath d='M6 19 L1 25 L9 25 Z'/%3E%3C/g%3E%3Cg fill='none' stroke='%23b5402f' stroke-width='1.6'%3E%3Ccircle cx='19' cy='21.5' r='3.6'/%3E%3Ccircle cx='29' cy='21.5' r='3.6'/%3E%3Ccircle cx='39' cy='21.5' r='3.6'/%3E%3Ccircle cx='50' cy='22.5' r='2.6'/%3E%3Cpath d='M19 21.5 H39'/%3E%3Crect x='42' y='6' width='9' height='6' stroke-width='1.2'/%3E%3C/g%3E%3C/svg%3E");
        --lw-loco-back: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 26' width='64' height='26'%3E%3Cg transform='translate(64 0) scale(-1 1)'%3E%3Cg fill='%23b5402f'%3E%3Crect x='12' y='9' width='30' height='9' rx='4'/%3E%3Crect x='39' y='3' width='15' height='15' rx='1'/%3E%3Crect x='37' y='1.5' width='19' height='2.5' rx='1'/%3E%3Crect x='15' y='2' width='5' height='8'/%3E%3Crect x='13.5' y='1' width='8' height='2.5' rx='1'/%3E%3Ccircle cx='29' cy='9' r='3.2'/%3E%3Crect x='6' y='17' width='52' height='2'/%3E%3Cpath d='M6 19 L1 25 L9 25 Z'/%3E%3C/g%3E%3Cg fill='none' stroke='%23b5402f' stroke-width='1.6'%3E%3Ccircle cx='19' cy='21.5' r='3.6'/%3E%3Ccircle cx='29' cy='21.5' r='3.6'/%3E%3Ccircle cx='39' cy='21.5' r='3.6'/%3E%3Ccircle cx='50' cy='22.5' r='2.6'/%3E%3Cpath d='M19 21.5 H39'/%3E%3Crect x='42' y='6' width='9' height='6' stroke-width='1.2'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
        --lw-rough: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='r'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.55' numOctaves='3' seed='9'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.5 1.4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23r)'/%3E%3C/svg%3E");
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
       and up), tablet, or phone (under 520 px) by its width, which the window alone sets. It is
       the desk: brushed steel, riveted along its top and foot. */
    .table-column {
        container: lw-table / inline-size;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        padding: 8px 0 10px;
        border-radius: 10px;
        background:
            var(--lw-rivet) left 18px top 2px / 44px 8px repeat-x,
            var(--lw-rivet) left 18px bottom 2px / 44px 8px repeat-x,
            var(--lw-steel),
            linear-gradient(180deg, var(--lw-desk-top), var(--lw-desk-foot));
        color: var(--lw-on-desk);
    }

    /* The desk's margin round the bar and the book: narrower on a tablet, none on a phone. */
    .end-box,
    .bar-slot {
        flex: none;
        padding-inline: 14px;
    }

    .board-scroll {
        flex: 1;
        min-height: 40dvh;
        padding-inline: 14px;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior-y: contain;
    }

    /* The brass nameplate screwed to the desk front, under the book. */
    .board-scroll::after {
        content: 'Locomotive Werks';
        display: block;
        width: max-content;
        margin: 6px auto 0;
        padding: 5px 34px 4px;
        border-radius: 3px;
        background:
            radial-gradient(circle at 12px 50%, #7a5410 0 2.4px, #f3cf7c 2.8px, transparent 3.4px),
            radial-gradient(
                circle at calc(100% - 12px) 50%,
                #7a5410 0 2.4px,
                #f3cf7c 2.8px,
                transparent 3.4px
            ),
            repeating-linear-gradient(90deg, #ffffff10 0 1px, transparent 1px 3px), var(--lw-plate);
        box-shadow:
            inset 0 1px 0 var(--lw-plate-light),
            inset 0 -1px 0 var(--lw-gold-deep),
            0 0 0 1px var(--lw-plate-edge),
            0 3px 5px #00000088;
        color: var(--lw-on-plate);
        font: 700 11px var(--lw-words);
        letter-spacing: 0.34em;
        text-shadow: 0 1px 0 var(--lw-plate-shadow);
        text-transform: uppercase;
        white-space: nowrap;
    }

    .end-box + .board-scroll {
        margin-top: 8px;
    }

    /* A phone's desk runs to the column's edge, the bar on top of it. */
    @media (width < 40rem) {
        .table-column {
            padding: 10px 0 0;
            border-radius: 0;
        }
    }

    @container lw-table (width < 860px) {
        .end-box,
        .bar-slot,
        .board-scroll {
            padding-inline: 4px;
        }
    }

    @container lw-table (width < 520px) {
        .end-box,
        .bar-slot,
        .board-scroll {
            padding-inline: 0;
        }

        .board-scroll {
            min-height: 0;
            margin-bottom: 6px;
        }

        .board-scroll::after {
            content: none;
        }
    }
</style>
