<script lang="ts">
    // A player aid: how the game starts, the turn, its eight options as the rulebook lists them, the attack's points,
    // and how to win.
    const OPTIONS: { name: string; text: string }[] = [
        { name: 'Draw', text: 'Draw three more cards, four in all this turn.' },
        { name: 'Grow', text: 'Replace one of your pyramids with the next larger size.' },
        { name: 'Spawn', text: 'Add a small pyramid to a card you occupy.' },
        {
            name: 'Build',
            text: 'Add a number card from your hand to the board beside a card you occupy.'
        },
        { name: 'Move', text: 'Slide one of your pyramids onto a card beside it.' },
        {
            name: 'Demolish or convert',
            text: 'Spend face cards and aces worth at least a pyramid’s pips, on a card you occupy or one beside it, to remove it, or to swap it for one of yours no larger. Spend only cards the attack needs. Points left over draw one or two cards.'
        },
        {
            name: 'Fly',
            text: 'Discard an ace to move a card you occupy, pyramids and all, beside another card, leaving no cards cut off (a corner is enough to join them).'
        },
        {
            name: 'Hatch',
            text: 'With no pyramids on the board, build a number card anywhere and put a small on it.'
        }
    ]
</script>

<div class="guide">
    <h3>Starting</h3>
    <p class="text">
        Everyone bids a number card face down: it is the card you start on. The highest goes first
        and the rest follow in order, level bids in an order dealt at random. The first card is laid
        in the middle; the others lay theirs beside any card in turn order, each with a small
        pyramid on it.
    </p>
    <h3>Your turn</h3>
    <p class="text">
        Draw a card, then take one of the options below. At the end of your turn, discard down to
        six cards. When the deck runs out, the discards are shuffled into a new one. Growing and
        spawning need the size in your stash.
    </p>
    <h3>Options</h3>
    {#each OPTIONS as option (option.name)}
        <div class="row"><strong>{option.name}.</strong> {option.text}</div>
    {/each}
    <h3>Attack points</h3>
    <p class="text">A king is worth 3, a queen 2, a jack or an ace 1.</p>
    <h3>Winning</h3>
    <p class="text">
        Control (be the only color on) all three cards of a power block: three cards in a line or an
        L, either all the same number or a run of one suit in any order.
    </p>
    <h3>Running out</h3>
    <p class="text">
        With no cards left in the deck or the discards, you play on without drawing, and may pass.
        If nobody can win, call the game to end it.
    </p>
</div>

<style>
    .guide {
        width: min(440px, 92vw);
        max-height: 70dvh;
        overflow-y: auto;
        padding: 10px 14px 12px;
        background: var(--ct-panel);
        color: var(--ct-ink);
        font-size: 13px;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
    }

    h3 {
        margin: 6px 0 4px;
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ct-gold);
    }

    .row {
        padding: 3px 0;
        border-bottom: 1px solid var(--ct-panel-rule);
    }

    .text {
        margin: 2px 0 4px;
    }
</style>
