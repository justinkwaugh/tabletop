<script lang="ts">
    import {
        Calls,
        card,
        deckOf,
        fewestCards,
        isTrump,
        PlainRanks,
        type Rank,
        Side,
        Suit,
        Suits
    } from '@tabletop/doppelkopf'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { faceLabel, isRed, RankLetters, SuitSymbols } from '$lib/utils/cardText.js'
    import { liftedTrumps, trumpChanges } from '$lib/utils/pigText.js'
    import { callName, SideNames } from '$lib/utils/sideText.js'

    // The (?) in the header: the cards, the announcements and the score, in one dialog.
    const gameSession = getGameSession()
    const variants = $derived(gameSession.gameState.variants)
    const handSize = $derived(gameSession.gameState.handSize())
    const ranks = $derived(new Set(deckOf(variants.withoutNines).map((card) => card.rank)))
    const ranking = $derived(gameSession.gameState.ranking())
    const trumps = $derived(ranking.trumps.filter(({ rank }) => ranks.has(rank)))
    // Why the trumps shown are not the usual ones. The cards that rank otherwise than usual are
    // outlined: trumps declared to the top, a solo's new trumps, and trumps back in their suits.
    const changes = $derived(
        trumpChanges(gameSession.gameState, {
            name: (playerId) => gameSession.getPlayerName(playerId)
        })
    )
    const lifted = $derived(liftedTrumps(gameSession.gameState))
    // A plain suit's ranks from high to low, with their points.
    const points = $derived(
        deckOf(variants.withoutNines)
            .filter(({ suit, id }) => suit === card('clubs-A-1').suit && id.endsWith('-1'))
            .map(({ rank, points }) => ({ letter: RankLetters[rank], worth: points }))
    )
    // The suits outside the trumps, those holding the same ranks together: never more than two rows.
    // Outlined are a suit that is usually all trumps, and a rank that usually is in each suit here.
    const plainSuits = $derived.by(() => {
        const rows: { suits: Suit[]; ranks: Rank[] }[] = []
        for (const suit of Suits) {
            const plain = PlainRanks.filter(
                (rank) => ranks.has(rank) && !isTrump(`${suit}-${rank}-1`, ranking)
            )
            const same = rows.find((row) => row.ranks.join() === plain.join())
            if (same) {
                same.suits.push(suit)
            } else if (plain.length > 0) {
                rows.push({ suits: [suit], ranks: plain })
            }
        }
        return rows.map((row) => ({
            suits: row.suits.map((suit) => ({
                suit,
                unusual: row.ranks.every((rank) => isTrump(`${suit}-${rank}-1`))
            })),
            cards: row.ranks.map((rank) => ({
                rank,
                unusual: row.suits.every((suit) => isTrump(`${suit}-${rank}-1`))
            }))
        }))
    })
    const order = $derived(
        [
            ...(variants.fiveNinesRedeal ? ['Misdeal (Five 9’s)'] : []),
            variants.compulsorySolo ? 'compulsory solo, solo' : 'solo',
            ...(variants.armut ? ['Armut'] : []),
            'Hochzeit'
        ].join(', ')
    )
    const unusualTrump = (id: string, index: number) => index < lifted || !isTrump(id)
    const hyperFace = $derived(variants.withoutNines ? '♦K' : '♦9')

    const Solos = [
        ['Queens or Jacks', 'Only they are trumps'],
        ['♣, ♠, ♥ or ♦', 'That suit is trumps in place of diamonds'],
        ['Aces (Fleischloser)', 'No trumps']
    ]
    let dialog: HTMLDialogElement | undefined = $state()

    const Scores = [
        ['Won', '1'],
        ['Losers under 90, 60, 30, without a trick', '1 each'],
        ['Re or Kontra announced', '2 each'],
        ['No 90, no 60, no 30, schwarz announced', '1 each'],
        ['120 against no 90, 90 against no 60, 60 against no 30, 30 against schwarz', '1 each'],
        ['Kontra won, against the Queens', '1'],
        ['Doppelkopf: a trick of 40 or more', '1'],
        ['Fox: the other side’s ♦A won', '1'],
        ['Charlie: ♣B wins the last trick', '1']
    ]

    // A click on the backdrop, outside the panel, closes it.
    function onDialogClick(event: MouseEvent) {
        if (event.target === dialog) {
            dialog?.close()
        }
    }
</script>

<button
    type="button"
    class="help"
    aria-label="Rules"
    title="Rules"
    aria-haspopup="dialog"
    onclick={() => dialog?.showModal()}>?</button
>

<dialog
    bind:this={dialog}
    class="reference"
    aria-label="Rules"
    onclick={onDialogClick}
>
    <div class="panel">
        <header>
            <h2>Rules</h2>
            <button
                type="button"
                class="close"
                aria-label="Close"
                onclick={() => dialog?.close()}>×</button
            >
        </header>

        <h3>Sides</h3>
        <p>
            The two players with the <strong>♣D</strong> are {SideNames[Side.Re]}; the others are
            {SideNames[Side.Kontra]}. A player with both who says gesund plays alone, for three times the score.
            {SideNames[Side.Re]} needs 121 points, {SideNames[Side.Kontra]} 120.
        </p>

        <h3>Reservations</h3>
        <p>
            Everyone at once says gesund for a normal game, or Vorbehalt for a reservation. Then,
            from Forehand, each names theirs only if it beats every one named before:
            {order}.
        </p>
        <p>
            <strong>Hochzeit:</strong> with both ♣D. The first other player to win one of the first
            three tricks is your partner; if none does, you play alone.
        </p>
        {#if variants.armut}
            <p>
                <strong>Armut:</strong> with three trumps or fewer, pass three cards, all your trumps
                among them. From your left, the first player to take them gives back any three and
                partners you. If nobody takes them, the hand is dealt again.
            </p>
        {/if}
        {#if variants.fiveNinesRedeal}
            <p>
                <strong>Five nines:</strong> a hand with five nines or more is dealt again, unless
                it could give an Armut: then it may give one, or call a Misdeal.
            </p>
        {/if}
        <p>
            <strong>Solo:</strong> alone against three, for three times the score and no extra
            points.{variants.compulsorySolo
                ? ' Everyone must play one, which they lead, and the dealer deals again after it.'
                : ''}
        </p>
        <table>
            <tbody>
                {#each Solos as [name, meaning] (name)}
                    <tr><td class="name">{name}</td><td>{meaning}</td></tr>
                {/each}
            </tbody>
        </table>

        <h3>Trumps</h3>
        {#if changes.length > 0}
            <p class="changed">
                <strong>This hand only</strong>
                {#each changes as change (change)}<span>{change}</span>{/each}
            </p>
        {/if}
        <p class="faces ranking">
            {#each trumps as { suit, rank }, index (`${suit}${rank}`)}
                {@const id = `${suit}-${rank}-1`}
                <span class="ranked"
                    ><span class:red={isRed(suit)} class:unusual={unusualTrump(id, index)}
                        >{faceLabel(suit, rank)}</span
                    >{#if index < trumps.length - 1}<span class="over">&gt;</span>{/if}</span
                >
            {:else}
                None
            {/each}
        </p>
        {#if variants.schweine}
            <p class="note">
                <strong>Schweine:</strong> both ♦A in one hand, declared as the first is played,
                rank above everything. Not in a solo.
            </p>
            {#if variants.hyperschweine}
                <p class="note">
                    <strong>Hyperschweine:</strong> after Schweine, both {hyperFace} in one hand,
                    declared the same way, rank above them.
                </p>
            {/if}
        {/if}
        <p class="note">
            Of two equal cards the first wins{variants.secondDulleWins && isTrump('hearts-10-1', ranking)
                ? ', but of two ♥10 trumps the second, except in the last trick'
                : ''}.
        </p>

        <h3>Other suits</h3>
        {#each plainSuits as { suits, cards } (suits[0].suit)}
            <p class="faces ranking">
                <span class="suits"
                    >{#each suits as { suit, unusual } (suit)}<span
                            class:red={isRed(suit)}
                            class:unusual>{SuitSymbols[suit]}</span
                        >{/each}</span
                >
                {#each cards as { rank, unusual }, index (rank)}
                    <span class="ranked"
                        ><span class:unusual>{RankLetters[rank]}</span
                        >{#if index < cards.length - 1}<span class="over">&gt;</span>{/if}</span
                    >
                {/each}
            </p>
        {/each}

        <h3>Points</h3>
        <p class="faces">
            {#each points as { letter, worth } (letter)}<span>{letter} = {worth}</span>{/each}
        </p>

        <h3>Announcements</h3>
        <table>
            <thead><tr><th>Say</th><th class="num">With at least</th></tr></thead>
            <tbody>
                {#each Calls as call (call)}
                    <tr>
                        <td class="name"
                            >{call === Calls[0]
                                ? `${SideNames[Side.Re]} or ${SideNames[Side.Kontra]}`
                                : callName(Side.Re, call)}</td
                        >
                        <td class="num">{fewestCards(call, handSize)} cards</td>
                    </tr>
                {/each}
            </tbody>
        </table>
        <p class="note">
            {SideNames[Side.Re]} or {SideNames[Side.Kontra]} may answer the other side with one card
            fewer.{variants.forcedAnnouncement
                ? ` A first trick worth 30 or more makes its winner announce ${SideNames[Side.Re]} or ${SideNames[Side.Kontra]}; in a Hochzeit, the trick after the partner is found.`
                : ''}
        </p>

        <h3>Score</h3>
        <table>
            <tbody>
                {#each Scores as [what, worth] (what)}
                    <tr><td>{what}</td><td class="num">{worth}</td></tr>
                {/each}
            </tbody>
        </table>
    </div>
</dialog>

<style>
    .help {
        width: 1.7em;
        height: 1.7em;
        border: 1px solid rgb(242 201 76 / 0.7);
        border-radius: 50%;
        background: none;
        color: #f2c94c;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
    }

    .help:hover,
    .help:focus-visible {
        background: rgb(242 201 76 / 0.15);
    }

    .reference {
        width: min(620px, calc(100vw - 16px));
        max-width: none;
        max-height: calc(100dvh - 32px);
        margin: auto;
        padding: 0;
        border: 1px solid rgb(242 201 76 / 0.35);
        border-radius: 14px;
        background: rgb(16 28 20);
        color: #f1e7cf;
    }

    .reference::backdrop {
        background: rgb(0 0 0 / 0.55);
    }

    .panel {
        padding: 14px 18px 18px;
        font-size: 0.85rem;
        font-weight: 400;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    h2 {
        font-size: 1.2rem;
        font-weight: 700;
    }

    p + p {
        margin-top: 6px;
    }

    h3 {
        margin: 14px 0 4px;
        color: #f2c94c;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .close {
        width: 1.6em;
        height: 1.6em;
        border-radius: 50%;
        font-size: 1.2rem;
        line-height: 1;
        opacity: 0.75;
    }

    .close:hover {
        opacity: 1;
        background: rgb(241 231 207 / 0.15);
    }

    table {
        width: 100%;
        border-collapse: collapse;
    }

    th {
        padding: 2px 6px 4px;
        border-bottom: 1px solid rgb(242 201 76 / 0.45);
        color: #f2c94c;
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-align: left;
        text-transform: uppercase;
    }

    td {
        padding: 4px 6px 0;
        vertical-align: baseline;
    }

    .num {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }

    .name {
        font-weight: 600;
        white-space: nowrap;
    }

    .faces {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 12px;
        font-weight: 600;
    }

    /* The trumps below are this hand's, not the usual ones. */
    .changed {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 14px;
        margin-bottom: 6px;
        padding: 4px 10px;
        border-left: 3px solid #eba9ac;
        background: rgb(235 169 172 / 0.14);
    }

    .changed strong {
        color: #eba9ac;
    }

    .ranking {
        gap: 4px 8px;
    }

    .ranked {
        display: inline-flex;
        align-items: baseline;
        gap: 8px;
    }

    .suits {
        display: inline-flex;
        gap: 8px;
        min-width: 2.8em;
        margin-right: 4px;
    }

    .over {
        font-weight: 400;
        opacity: 0.55;
    }

    .unusual {
        padding: 0 5px;
        border-radius: 4px;
        outline: 1px solid #eba9ac;
    }

    .red {
        color: #f0a093;
    }

    tbody td {
        padding-bottom: 3px;
        border-top: 1px solid rgb(241 231 207 / 0.08);
    }

    .note {
        margin-top: 8px;
        font-size: 0.78rem;
        opacity: 0.75;
    }

    @media (max-width: 640px) {
        .panel {
            padding: 10px 10px 14px;
            font-size: 0.78rem;
        }
    }
</style>
