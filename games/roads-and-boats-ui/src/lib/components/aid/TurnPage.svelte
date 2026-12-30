<script lang="ts">
    import {
        ARTWORK_POINTS,
        CHEAP_BRICKS,
        FIRST_BRICK_COST,
        IRRIGATION_BRICK,
        LAST_BRICK,
        Module,
        PHASES,
        Phase,
        ROW_POINTS,
        SOLO_TURNS,
        WEALTH,
        goodsOf
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import GoodTile from '../ui/GoodTile.svelte'

    const session = getGameSession()
    const { gameState } = $derived(session)

    const RULES: Record<Phase, readonly string[]> = {
        [Phase.Production]: [
            'Producers and mines work by themselves, and so do factories on tiles where nobody has a transporter. Where you have a transporter, you can turn goods into other goods or make transporters. When production ends, the factories there use up what you left on the ground.',
            'Two of your donkeys that are alone on a pasture can breed a third. Two geese that are alone on a pasture always hatch a third.'
        ],
        [Phase.Movement]: [
            'Move each of your transporters. They can load and unload goods along the way.'
        ],
        [Phase.Building]: [
            'Build on tiles where you have a transporter, with the goods on it and on the tile. A tile has room for one building.',
            `Until brick ${IRRIGATION_BRICK} is laid, a desert takes only roads and walls. Then all deserts become pastures.`
        ],
        [Phase.Wonder]: [
            'If you have a transporter at home, you can pay for bricks with any goods that are there.',
            `Your first brick of the turn costs ${FIRST_BRICK_COST.cheap} good, and each one after it 1 more than the last. Once ${CHEAP_BRICKS} bricks are laid, the first costs ${FIRST_BRICK_COST.dear}.`,
            'A neutral brick is laid when everybody is done.'
        ]
    }
    const isNow = (phase: Phase) => !session.inSetup && !session.over && session.phase === phase
</script>

<div class="page">
    <section>
        <h3>The phases of a turn</h3>
        <ol>
            {#each PHASES as phase, index (phase)}
                <li aria-current={isNow(phase) ? 'step' : undefined}>
                    <i>{index + 1}</i>
                    <div>
                        <b>{PHASE_NAMES[phase]}</b>
                        {#each RULES[phase] as rule (rule)}<p>{rule}</p>{/each}
                    </div>
                </li>
            {/each}
        </ol>
        {#if !gameState.solo}
            <p>
                {#if gameState.oneAtATime}
                    Players take their turns in the order of play. Everybody finishes a phase before
                    the next one begins. Anybody can ask for a new order before the first player
                    starts a phase.
                {:else}
                    Everybody plays at the same time. Where players could get in each other’s way,
                    the order of play decides who goes first. You can ask for a new order until you
                    do something in a phase or wait for somebody.
                {/if}
            </p>
            {#if !gameState.oneAtATime}
                <p>
                    If you make goods, move or build where others could still come first, it waits
                    for them. Only you see it, marked with a clock, and you can play on to the end
                    of your turn. For that you then accept the order of play as it is.
                </p>
            {/if}
        {/if}
    </section>
    <section>
        <h3>Points at the end</h3>
        <div class="riches">
            {#each goodsOf(WEALTH) as { good, count } (good)}
                <span><GoodTile {good} size={38} /><b>{count}</b></span>
            {/each}
        </div>
        <p>Goods count only on your transporters. What lies on the ground is worth nothing.</p>
        {#if gameState.plays(Module.Art)}
            <p>
                Each work of art on your transporters is worth {ARTWORK_POINTS} points, and {ARTWORK_POINTS}
                more for every exhibition of yours that counted.
            </p>
        {/if}
        <p>
            Each row of the wonder is worth {ROW_POINTS} points. The players share them by how many of
            its bricks they laid, rounded down. Neutral bricks take no share.
        </p>
        <h3>End of the game</h3>
        {#if gameState.solo}
            <p>The game ends after {SOLO_TURNS} turns.</p>
        {:else}
            <p>
                The game ends when brick {LAST_BRICK[gameState.players.length]} of the wonder is laid,
                or neutral brick {gameState.lastNeutralBrick}. If players are tied, whoever is
                closest to the temple wins.
            </p>
        {/if}
    </section>
</div>

<style>
    .page {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
        gap: 20px 34px;
    }

    section {
        display: grid;
        gap: 10px;
        align-content: start;
    }

    h3 {
        margin: 0;
        font: 900 21px/1 var(--rb-cut);
    }

    h3:not(:first-child) {
        margin-top: 12px;
    }

    ol {
        display: grid;
        gap: 14px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: 30px minmax(0, 1fr);
        gap: 10px;
    }

    i {
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        font: 900 17px/1 var(--rb-cut);
    }

    [aria-current] i {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    li b {
        font-size: 17.5px;
        font-weight: 800;
        line-height: 30px;
    }

    li p + p {
        margin-top: 5px;
    }

    p {
        margin: 0;
        font-size: 16px;
        line-height: 1.2;
    }

    .riches {
        display: flex;
        gap: 24px;
    }

    .riches span {
        display: flex;
        gap: 9px;
        align-items: center;
    }

    .riches b {
        font: 900 24px/1 var(--rb-cut);
    }
</style>
