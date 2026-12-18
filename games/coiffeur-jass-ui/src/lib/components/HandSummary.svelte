<script lang="ts">
    import {
        card,
        cardPoints,
        LastTrickPoints,
        Suits,
        trumpOfDeclaration,
        type HandResult,
        type SlateResult,
        type PlayerHandScore
    } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        cutCards,
        cutOf,
        describeRow,
        outcomeText,
        potatoesText,
        rowText,
        sticksText
    } from '$lib/utils/actionDescription.js'
    import { capitalized } from '$lib/utils/cardFaces.js'
    import { playedText } from '$lib/utils/contractText.js'
    import ActionText from './ActionText.svelte'
    import type { ScoreSheet } from '$lib/utils/scoreSheet.js'
    import ScoreSheetTable from './ScoreSheetTable.svelte'
    import SuitIcon from './SuitIcon.svelte'

    // `hand` is the hand's number, unknown for a hand from before the history on hand. `sheet` is the
    // score sheet as the hand left it, when it is known; without it the current sheet is shown, and
    // labelled so. `final` marks the game's last hand, and `settled` the tied rows paid after it.
    let {
        result,
        hand,
        sheet,
        final,
        settled,
        onclose
    }: {
        result: HandResult
        hand: number | undefined
        sheet: ScoreSheet | undefined
        final: boolean
        settled: SlateResult | undefined
        onclose: () => void
    } = $props()

    const gameSession = getGameSession()
    const columns = $derived(gameSession.seatsFromMe)
    const names = $derived(gameSession.names)
    const trump = $derived(trumpOfDeclaration(result.declaration))
    const row = $derived.by(() => {
        const text = rowText(result, names)
        return text === undefined
            ? undefined
            : { text, cardIds: cutCards(result.cut ? [result.cut] : []) }
    })
    const tiedRows = $derived(settled?.rows ?? [])
    const cuts = $derived(settled?.cuts ?? [])

    function entryOf(playerId: string) {
        return result.players.find((player) => player.playerId === playerId)
    }

    // A player's points by suit, trumps first, each suit's cards from most points to least.
    function pointGroups(entry: PlayerHandScore) {
        const suits = trump ? [trump, ...Suits.filter((suit) => suit !== trump)] : Suits
        return suits.flatMap((suit) => {
            const cards = entry.pointCards
                .filter((cardId) => card(cardId).suit === suit)
                .map((cardId) => ({
                    index: names.cards.index(card(cardId).rank),
                    points: cardPoints(cardId, trump)
                }))
                .toSorted((a, b) => b.points - a.points)
            const total = cards.reduce((sum, entry) => sum + entry.points, 0)
            return cards.length === 0 ? [] : [{ suit, cards, total }]
        })
    }

    // A player's breakdown opens while the pointer is over their points, and stays open after a
    // click or tap (a phone has no hover) until a second one or a click elsewhere.
    let pinned: string | undefined = $state()

    function onWindowClick(event: MouseEvent) {
        if (
            pinned !== undefined &&
            event.target instanceof Element &&
            !event.target.closest('.points')
        ) {
            pinned = undefined
        }
    }

    function award(sticks: number, potatoes: number): string {
        return sticks > 0 ? sticksText(sticks) : potatoesText(potatoes)
    }

    // The cell just written in view, scrolling no further than it needs.
    function keepCellInView(element: HTMLElement) {
        const row = element.querySelector<HTMLElement>('td.latest')?.closest('tr')
        if (!row) {
            return
        }
        const bottom = row.offsetTop + row.offsetHeight
        if (bottom > element.scrollTop + element.clientHeight) {
            element.scrollTop = bottom - element.clientHeight
        }
    }
</script>

<svelte:window onclick={onWindowClick} />

<section class="summary" aria-label="Hand summary">
    <header>
        <h2>
            {#if hand !== undefined}Hand {hand} ·{/if}
            {gameSession.getPlayerName(result.declarerId)}:
            {playedText(result.contract, result.declaration, names.cards)}
        </h2>
        <button type="button" class="close" aria-label="Close the hand summary" onclick={onclose}
            >×</button
        >
    </header>

    <div class="each" style:--players={columns.length}>
        {#each columns as playerId, column (playerId)}
            {@const entry = entryOf(playerId)}
            {#if entry}
                {@const name = gameSession.getPlayerName(playerId)}
                <div class="side" class:declarer={playerId === result.declarerId}>
                    <span class="who"
                        >{name}{#if playerId === result.declarerId}<small> declarer</small
                            >{/if}</span
                    >
                    <div
                        class="points"
                        class:open={pinned === playerId}
                        class:first={column === 0}
                        class:last={column === columns.length - 1}
                    >
                        <button
                            type="button"
                            class="count"
                            aria-expanded={pinned === playerId}
                            aria-label="{name}: {entry.points} points. Show how they were made"
                            onclick={() => (pinned = pinned === playerId ? undefined : playerId)}
                            >{entry.points}</button
                        >
                        <div class="breakdown" role="tooltip">
                            <span class="heading">{name}’s points</span>
                            {#each pointGroups(entry) as group (group.suit)}
                                <span class="sign"
                                    ><SuitIcon suit={group.suit} style={gameSession.cardStyle} /></span
                                >
                                <span class="suit">
                                    {capitalized(names.cards.suit(group.suit))}
                                    {#if group.suit === trump}<small>trumps</small>{/if}
                                </span>
                                <span class="cards">
                                    {#each group.cards as earned, at (at)}
                                        <span class="card"><b>{earned.index}</b> {earned.points}</span>
                                    {/each}
                                </span>
                                <span class="sum">{group.total}</span>
                            {:else}
                                <span class="none">No cards worth points</span>
                            {/each}
                            {#if entry.lastTrick}
                                <span class="sign"></span>
                                <span class="suit">Last trick</span>
                                <span class="cards"></span>
                                <span class="sum">{LastTrickPoints}</span>
                            {/if}
                            <span class="total">Total</span>
                            <span class="sum total-sum">{entry.points}</span>
                        </div>
                    </div>
                    <span class="who">{entry.tricks} {entry.tricks === 1 ? 'trick' : 'tricks'}</span>
                    {#if entry.sticks > 0 || entry.potatoes > 0}
                        <span
                            class="award"
                            class:gain={entry.sticks > 0}
                            class:loss={entry.potatoes > 0}>{award(entry.sticks, entry.potatoes)}</span
                        >
                    {/if}
                </div>
            {/if}
        {/each}
    </div>
    <p class="rule">{outcomeText(result, names)}.</p>
    {#if row}<p class="rule row"><ActionText line={row} />.</p>{/if}
    {#if tiedRows.length > 0}
        <p class="rule row">
            Tied rows settled: <ActionText
                line={{
                    text: tiedRows
                        .map((tied) => describeRow(tied, names, cutOf(cuts, tied)))
                        .join('; '),
                    cardIds: cutCards(cuts)
                }}
            />.
        </p>
    {/if}

    <h3>{final ? 'Final score sheet' : sheet ? 'Score sheet' : 'Score sheet now'}</h3>
    <div class="sheet" {@attach keepCellInView}>
        <ScoreSheetTable
            sheet={sheet ?? gameSession.scoreSheet}
            latest={{ playerId: result.declarerId, contract: result.contract }}
        />
    </div>
</section>

<style>
    .summary {
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-sizing: border-box;
        width: var(--summary-width, 640px);
        max-height: var(--summary-height, 420px);
        padding: 16px 22px;
        font-size: calc(1.15rem * var(--summary-scale, 1));
        border-radius: 14px;
        background: rgb(16 28 20);
        border: 1px solid rgb(242 201 76 / 0.35);
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        color: #f1e7cf;
    }

    header {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .close {
        width: 1.6em;
        height: 1.6em;
        border-radius: 50%;
        font-size: 1.1em;
        line-height: 1;
        opacity: 0.75;
    }

    .close:hover {
        opacity: 1;
        background: rgb(241 231 207 / 0.15);
    }

    h2 {
        flex: 1;
        font-size: 1.3em;
        font-weight: 700;
    }

    h3 {
        font-size: 0.75em;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.7;
    }

    .each {
        display: grid;
        grid-template-columns: repeat(var(--players), 1fr);
        gap: 12px;
        text-align: center;
    }

    .side {
        display: flex;
        flex-direction: column;
    }

    .who {
        font-size: 0.87em;
        opacity: 0.85;
    }

    .points {
        position: relative;
        align-self: center;
    }

    .count {
        font-size: 2.4em;
        font-weight: 700;
        line-height: 1.1;
        color: #f2c94c;
        cursor: help;
        text-decoration: underline dotted rgb(242 201 76 / 0.5);
        text-decoration-thickness: 2px;
        text-underline-offset: 0.18em;
    }

    .breakdown {
        display: none;
        position: absolute;
        top: calc(100% + 4px);
        left: 50%;
        translate: -50% 0;
        z-index: 5;
        grid-template-columns: 1.1em auto auto auto;
        align-items: center;
        gap: 4px 8px;
        width: max-content;
        max-width: 22em;
        padding: 10px 12px;
        border-radius: 10px;
        background: #f7f3ec;
        color: #2b2620;
        border: 1px solid #b9ae95;
        box-shadow: 0 4px 0 rgb(0 0 0 / 0.35);
        font-size: 0.85em;
        text-align: left;
    }

    /* Bridges the gap above, so the pointer can move onto the breakdown without closing it. */
    .breakdown::before {
        content: '';
        position: absolute;
        top: -6px;
        left: 0;
        right: 0;
        height: 6px;
    }

    .first .breakdown {
        left: 0;
        translate: 0 0;
    }

    .last .breakdown {
        left: auto;
        right: 0;
        translate: 0 0;
    }

    .points:hover .breakdown,
    .points:has(.count:focus-visible) .breakdown,
    .points.open .breakdown {
        display: grid;
    }

    .heading {
        grid-column: 1 / -1;
        font-weight: 700;
    }

    .sign {
        width: 1.1em;
        height: 1.1em;
    }

    .suit {
        white-space: nowrap;
    }

    .suit small {
        margin-left: 2px;
        font-size: 0.75em;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #8a6a10;
    }

    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 8px;
    }

    .card {
        white-space: nowrap;
    }

    .card b {
        font-weight: 800;
    }

    .sum {
        text-align: right;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .none {
        grid-column: 1 / -1;
        font-style: italic;
        opacity: 0.75;
    }

    .total {
        grid-column: 1 / 4;
        padding-top: 4px;
        border-top: 1px solid #b9ae95;
        font-weight: 700;
    }

    .total-sum {
        padding-top: 4px;
        border-top: 1px solid #b9ae95;
    }

    .award {
        font-weight: 700;
    }

    .rule {
        text-align: center;
        font-size: 0.9em;
    }

    .rule.row {
        font-weight: 600;
    }

    .sheet {
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
        scrollbar-color: rgb(241 231 207 / 0.55) rgb(241 231 207 / 0.08);
    }

    .declarer .who small {
        margin-left: 4px;
        font-size: 0.75em;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #f2c94c;
    }

    .gain {
        color: #8fdcaa;
    }

    .loss {
        color: #f0a093;
    }
</style>
