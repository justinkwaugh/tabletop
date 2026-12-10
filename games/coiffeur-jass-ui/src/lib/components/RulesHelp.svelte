<script lang="ts">
    import { ContractValues, contractStyle, Rank, Style, TieBreak } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName } from '$lib/utils/contractText.js'

    // A rules reminder: open while the pointer is over the "?" button or its card, and pinned open
    // by a click or tap (a phone has no hover) until a second click, Escape or a click elsewhere.
    const gameSession = getGameSession()
    const names = $derived(gameSession.cardNames)

    const PlainOrder = [
        Rank.Ace,
        Rank.King,
        Rank.Ober,
        Rank.Under,
        Rank.Banner,
        Rank.Nine,
        Rank.Eight,
        Rank.Seven,
        Rank.Six
    ]
    const TrumpOrder = [
        Rank.Under,
        Rank.Nine,
        Rank.Ace,
        Rank.King,
        Rank.Ober,
        Rank.Banner,
        Rank.Eight,
        Rank.Seven,
        Rank.Six
    ]

    const ContractRules: Readonly<Record<Style | 'joker', string>> = {
        [Style.Trumps]: 'That suit is trumps.',
        [Style.Obenabe]: 'No trumps; high cards win.',
        [Style.Undenufe]: 'No trumps; low cards win.',
        [Style.Slalom]:
            'No trumps; tricks alternate Obenabe and Undenufe, the declarer choosing the first.',
        [Style.Gustav]:
            'No trumps; six tricks Obenabe then six Undenufe, or the other way round.',
        joker: 'Any of the others, which the declarer names: any trump suit, Obenabe, Undenufe, Slalom or Gustav.'
    }

    const TieBreakRules: Readonly<Record<TieBreak, string>> = {
        [TieBreak.Random]: 'Then the tie is cut for at random.',
        [TieBreak.OtherContracts]:
            'Then, among the tied players, more points over the other contracts takes the sticks and fewer the potatoes; a tie there too is cut at random.'
    }

    let pinned = $state(false)
    let root: HTMLElement | undefined = $state()

    const under = $derived(names.rank(Rank.Under))
    const ober = $derived(names.rank(Rank.Ober))

    function order(ranks: readonly Rank[]): string {
        return ranks.map((rank) => names.index(rank)).join(' ')
    }

    function onWindowClick(event: MouseEvent) {
        if (pinned && root && event.target instanceof Node && !root.contains(event.target)) {
            pinned = false
        }
    }

    // Escape also lets go of keyboard focus, which would otherwise keep the card open.
    function onWindowKeydown(event: KeyboardEvent) {
        if (event.key !== 'Escape') return
        pinned = false
        const focused = document.activeElement
        if (root && focused instanceof HTMLElement && root.contains(focused)) {
            focused.blur()
        }
    }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKeydown} />

<div class="help" class:pinned bind:this={root}>
    <button
        type="button"
        class="ask"
        aria-label="Rules reminder"
        aria-expanded={pinned}
        aria-controls="coiffeur-jass-rules"
        onclick={() => (pinned = !pinned)}>?</button
    >
    <section id="coiffeur-jass-rules" class="rules" aria-label="Rules reminder">
        <h2>Choosing a contract</h2>
        <ul>
            <li>
                Each hand, the dealer’s left chooses one of their contracts still to play, or
                passes the choice on clockwise. If all three pass, the first player is in the
                barrel and must choose.
            </li>
            <li>
                A player who has played all their contracts is skipped, and then the last to speak
                may not pass.
            </li>
            <li>The declarer leads the first trick; each trick’s winner leads the next.</li>
        </ul>

        <h2>Contracts</h2>
        <dl>
            {#each gameSession.gameState.contracts as contract (contract)}
                <dt>{contractName(contract, names)} <small>×{ContractValues[contract]}</small></dt>
                <dd>{ContractRules[contractStyle(contract) ?? 'joker']}</dd>
            {/each}
        </dl>

        <h2>Card order, high to low</h2>
        <dl>
            <dt>Obenabe, plain suits</dt>
            <dd class="order">{order(PlainOrder)}</dd>
            <dt>Undenufe</dt>
            <dd class="order">{order(PlainOrder.toReversed())}</dd>
            <dt>Trumps</dt>
            <dd class="order">{order(TrumpOrder)}</dd>
        </dl>

        <h2>Card points</h2>
        <ul>
            <li>{under} of trumps 20, 9 of trumps 14</li>
            <li>Aces 11, 10s 10, Kings 4, {ober}s 3, {under}s 2</li>
            <li>Without trumps (Obenabe and Undenufe alike), 8s count 8 each</li>
            <li>The last trick 5 more: 157 in all</li>
        </ul>

        <h2>Playing</h2>
        <ul>
            <li>
                Follow suit if you can. In a trump contract you may trump instead, but only with a
                trump higher than any already in the trick.
            </li>
            <li>
                If you cannot follow suit you may play any card, but not a lower trump than one in
                the trick unless you hold nothing but trumps.
            </li>
            <li>
                When trumps are led you must play a trump if you have one, except that the
                {under} of trumps (the Puur) never has to be played.
            </li>
            <li>
                The highest trump wins the trick, otherwise the best card of the suit led: the
                highest in Obenabe, the lowest in Undenufe.
            </li>
        </ul>

        <h2>Scoring</h2>
        <ul>
            <li>The declarer writes the points they took in their row for the contract.</li>
            <li>
                Every trick is a match, worth 257: 2 sticks to the declarer, 1 potato each to the
                others. No trick writes 0: 2 potatoes to the declarer, 1 stick each to the others.
            </li>
            <li>
                Once all three have played a contract, its row pays its value: that many sticks to
                the highest score, that many potatoes to the lowest.
            </li>
            <li>
                A row with two or three equal scores waits until after the last hand.
                {TieBreakRules[gameSession.gameState.tieBreak]}
            </li>
            <li>
                A stick cancels a potato: on the slate it is struck through the potato. The most
                sticks less potatoes wins. A tie for the most is a draw.
            </li>
        </ul>
    </section>
</div>

<style>
    .help {
        position: relative;
    }

    .ask {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 1px solid rgb(241 231 207 / 0.6);
        color: #f1e7cf;
        font-weight: 800;
        line-height: 1;
    }

    .ask:hover,
    .pinned .ask {
        background: rgb(241 231 207 / 0.15);
    }

    .rules {
        display: none;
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

    /* Bridges the gap below the button, so the pointer can move onto the card without closing it. */
    .rules::before {
        content: '';
        position: absolute;
        top: -8px;
        left: 0;
        right: 0;
        height: 8px;
    }

    .help:hover .rules,
    .help:has(.ask:focus-visible) .rules,
    .pinned .rules {
        display: block;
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

    dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 2px 12px;
    }

    dt {
        opacity: 0.8;
    }

    .order {
        font-weight: 700;
        word-spacing: 0.3em;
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
        .ask {
            width: 24px;
            height: 24px;
            font-size: 0.8rem;
        }

        /* The side columns peek in at the table's edges on a phone. */
        .rules {
            width: calc(100vw - 88px);
            font-size: 0.8rem;
        }
    }
</style>
