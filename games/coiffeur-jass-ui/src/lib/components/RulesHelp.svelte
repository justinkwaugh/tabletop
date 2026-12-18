<script lang="ts">
    import {
        cardId,
        cardPoints,
        ContractValues,
        contractStyle,
        Direction,
        Rank,
        strength,
        Style,
        Suit,
        TieBreak,
        type TrickRule
    } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName } from '$lib/utils/contractText.js'

    // A rules reminder, opened and closed by the "?" button; Escape or a click elsewhere closes it.
    const gameSession = getGameSession()
    const names = $derived(gameSession.cardNames)

    const ContractRules: Readonly<Record<Style | 'joker', string>> = {
        [Style.Trumps]: 'That suit is trumps.',
        [Style.Obenabe]: 'No trumps; high cards win.',
        [Style.Undenufe]: 'No trumps; low cards win.',
        [Style.Slalom]:
            'No trumps; tricks alternate Obenabe and Undenufe. The declarer chooses which comes first.',
        [Style.Gustav]:
            'No trumps; six tricks Obenabe and six Undenufe. The declarer chooses which comes first.',
        joker: 'The declarer names any of the others: a trump suit, Obenabe, Undenufe, Slalom or Gustav.'
    }

    // How each tie is settled: who takes the sticks, who takes the potatoes and who takes nothing.
    type TieRules = { when: string; by: string; high: string; low: string; three: string }
    const Cutting =
        'the higher card ranks higher (A K O U 10 9 8 7 6, whatever the suit), and players who cut the same rank cut again.'
    const TieRules: Readonly<Record<TieBreak, TieRules>> = {
        [TieBreak.Random]: {
            when: `As soon as a tied row is complete, the tied players each cut a card: ${Cutting}`,
            by: '',
            high: 'the higher cut takes the sticks, the other tied player nothing, the third player the potatoes.',
            low: 'the lower cut takes the potatoes, the other tied player nothing, the third player the sticks.',
            three: 'the highest cut takes the sticks, the lowest the potatoes, the middle nothing.'
        },
        [TieBreak.OtherContracts]: {
            when: 'A tied row waits until after the last hand. Then each tied player’s points in all their other contracts are summed.',
            by: `If the sums are equal too, those players each cut a card: ${Cutting}`,
            high: 'the higher sum takes the sticks, the other tied player nothing, the third player the potatoes.',
            low: 'the lower sum takes the potatoes, the other tied player nothing, the third player the sticks.',
            three: 'the highest sum takes the sticks, the lowest the potatoes, the middle nothing.'
        }
    }
    const ties = $derived(TieRules[gameSession.gameState.tieBreak])

    // Each column of the card table: how one kind of suit ranks and counts.
    const Trump = Suit.Acorns
    const Columns: { name: string; suit: Suit; rule: TrickRule; trump: Suit | undefined }[] = [
        { name: 'Trumps', suit: Trump, rule: Trump, trump: Trump },
        { name: 'Side suits', suit: Suit.Shields, rule: Trump, trump: Trump },
        { name: 'Obenabe', suit: Trump, rule: Direction.Obenabe, trump: undefined },
        { name: 'Undenufe', suit: Trump, rule: Direction.Undenufe, trump: undefined }
    ]
    const Ranks = Object.values(Rank)
    const cardRows = Ranks.map((_, place) =>
        Columns.map(({ suit, rule, trump }) => {
            const ranked = Ranks.map((rank) => cardId(suit, rank)).toSorted(
                (a, b) => strength(b, rule) - strength(a, rule)
            )
            const id = ranked[place] ?? cardId(suit, Rank.Six)
            return { rank: Ranks.find((rank) => cardId(suit, rank) === id), points: cardPoints(id, trump) }
        })
    )

    let open = $state(false)
    let root: HTMLElement | undefined = $state()

    const under = $derived(names.rank(Rank.Under))

    function onWindowClick(event: MouseEvent) {
        if (open && root && event.target instanceof Node && !root.contains(event.target)) {
            open = false
        }
    }

    function onWindowKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            open = false
        }
    }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKeydown} />

<div class="help" bind:this={root}>
    <button
        type="button"
        class="header-button ask"
        aria-label="Rules reminder"
        title="Rules reminder"
        aria-expanded={open}
        aria-controls="coiffeur-jass-rules"
        onclick={() => (open = !open)}>?</button
    >
    {#if open}
        <section id="coiffeur-jass-rules" class="rules" aria-label="Rules reminder">
            <h2>Choosing a contract</h2>
            <ul>
                <li>
                    <b>Forehand</b> (the player on the dealer’s left) speaks first: they choose one
                    of their contracts still to play, or pass. The choice then goes clockwise.
                </li>
                <li>If everyone passes, Forehand is in the barrel and must choose.</li>
                <li>
                    A player with no contracts left is skipped. Once Forehand has none left, the
                    choice cannot come back to them, so the last player asked must choose. A
                    player who is the only one with contracts left must choose.
                </li>
                <li>The declarer leads the first trick; each trick’s winner leads the next.</li>
            </ul>

            <h2>Contracts</h2>
            <table class="contracts">
                <thead>
                    <tr><th>Contract</th><th>Sticks</th><th>Notes</th></tr>
                </thead>
                <tbody>
                    {#each gameSession.gameState.contracts as contract (contract)}
                        <tr>
                            <th scope="row">{contractName(contract, names)}</th>
                            <td class="worth">{ContractValues[contract]}</td>
                            <td>{ContractRules[contractStyle(contract) ?? 'joker']}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>

            <h2>Cards, high to low</h2>
            <table class="cards">
                <thead>
                    <tr class="groups">
                        <th scope="colgroup" colspan="2">Trump contracts</th>
                        <th scope="colgroup" colspan="2" class="split">No trumps</th>
                    </tr>
                    <tr>
                        {#each Columns as { name }, column (name)}
                            <th scope="col" class:split={column > 1}>{name}</th>
                        {/each}
                    </tr>
                </thead>
                <tbody>
                    {#each cardRows as row, place (place)}
                        <tr>
                            {#each row as { rank, points }, column (column)}
                                <td class:split={column > 1}>
                                    {rank ? names.index(rank) : ''}{#if points > 0}<small
                                            >({points})</small
                                        >{/if}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
            <p class="note">
                Card points in brackets. Slalom and Gustav tricks follow Obenabe or Undenufe,
                depending on the trick. The last trick scores 5 more: 157 in all.
            </p>

            <h2>Playing</h2>
            <p>In a non-trump contract: follow suit if you can, otherwise play any card.</p>
            <p>In a trump contract:</p>
            <table class="plays">
                <thead>
                    <tr><th>Led</th><th>You hold that suit</th><th>You don’t</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <th scope="row">Trumps</th>
                        <td>Play a trump.*</td>
                        <td>Any card.</td>
                    </tr>
                    <tr>
                        <th scope="row">Another suit</th>
                        <td>Follow suit, or trump higher than any trump in the trick.</td>
                        <td>
                            Any card, but no trump lower than one in the trick, unless you hold
                            only trumps.
                        </td>
                    </tr>
                </tbody>
            </table>
            <p class="note">
                * The {under} of trumps (the Puur) never has to be played: if it is your only
                trump, play any card.
            </p>
            <p>
                The highest trump wins the trick; otherwise the best card of the suit led (the
                highest in Obenabe, the lowest in Undenufe).
            </p>

            <h2>Scoring</h2>
            <ul>
                <li>The declarer writes their points in the contract’s row.</li>
                <li>
                    Taking every trick (a match) writes 257: the declarer takes 2 sticks, the others
                    a potato each. Taking no trick (a match against) writes 0: the declarer takes 2
                    potatoes, the others a stick each.
                </li>
                <li>
                    Once all three have played a contract, the highest in its row takes its value
                    in sticks, the lowest the same in potatoes.
                </li>
                <li>
                    {ties.when}
                    <ul class="ties">
                        <li><b>Two tie for highest:</b> {ties.high}</li>
                        <li><b>Two tie for lowest:</b> {ties.low}</li>
                        <li><b>All three tie:</b> {ties.three}</li>
                    </ul>
                    {ties.by}
                </li>
                <li>
                    A stick cancels a potato. Most sticks less potatoes wins; a tie for most is a
                    draw. The slate button shows them all.
                </li>
            </ul>
        </section>
    {/if}
</div>

<style>
    .help {
        position: relative;
    }

    .rules {
        position: absolute;
        top: calc(100% + 6px);
        right: 0;
        z-index: 30;
        box-sizing: border-box;
        width: min(380px, calc(100vw - 24px));
        max-height: min(70vh, 560px);
        overflow: auto;
        overscroll-behavior: contain;
        padding: 12px 16px;
        border-radius: 12px;
        background: rgb(16 28 20);
        border: 1px solid rgb(242 201 76 / 0.35);
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
        color: #f1e7cf;
        font-size: 0.85rem;
        font-weight: 400;
        line-height: 1.35;
        text-align: left;
    }

    h2 {
        margin: 10px 0 4px;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #f2c94c;
    }

    h2:first-child {
        margin-top: 0;
    }

    table {
        width: 100%;
        border-collapse: collapse;
    }

    th,
    td {
        padding: 2px 4px;
        text-align: left;
        vertical-align: top;
    }

    thead th {
        font-size: 0.7rem;
        font-weight: 400;
        opacity: 0.7;
        border-bottom: 1px solid rgb(242 201 76 / 0.35);
    }

    tbody th {
        font-weight: 700;
        white-space: nowrap;
    }

    .worth {
        text-align: center;
    }

    .cards td {
        font-weight: 700;
        white-space: nowrap;
    }

    .cards small {
        margin-left: 2px;
    }

    /* Lines part the trump contracts' columns from Obenabe, and Obenabe from Undenufe. */
    .cards .split {
        border-left: 1px solid rgb(242 201 76 / 0.35);
        padding-left: 6px;
    }

    .groups th {
        border-bottom: none;
        color: #f2c94c;
        opacity: 0.9;
    }

    .ties {
        margin: 2px 0;
    }

    .note {
        margin-top: 3px;
        font-size: 0.75rem;
        opacity: 0.75;
    }

    p + p,
    p + table,
    table + p {
        margin-top: 4px;
    }

    /* The grid of plays: a cell for each kind of lead and whether you hold its suit. */
    .plays th,
    .plays td {
        border: 1px solid rgb(242 201 76 / 0.35);
        padding: 4px 6px;
    }

    .plays thead th {
        color: #f2c94c;
        opacity: 1;
    }

    .plays tbody th {
        white-space: normal;
    }

    ul {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding-left: 1.2em;
    }

    ul {
        list-style: disc;
    }

    small {
        font-weight: 400;
        opacity: 0.65;
    }

    @media (max-width: 640px) {
        /* The side columns peek in at the table's edges on a phone. */
        .rules {
            width: calc(100vw - 88px);
            font-size: 0.8rem;
        }
    }
</style>
