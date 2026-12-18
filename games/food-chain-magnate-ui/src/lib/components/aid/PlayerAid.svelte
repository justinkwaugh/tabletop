<script lang="ts">
    import {
        milestonesInPlay,
        EmployeeType,
        removedAfterRound,
        withArticle
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import {
        armsOf,
        careerChart,
        type Career,
        type CareerNode,
        type Rung
    } from '$lib/utils/careers.js'
    import { milestoneFill } from '$lib/utils/milestoneNews.js'
    import { modal } from '$lib/utils/modal.js'
    import { moduleNotes, scenarioNote } from '$lib/utils/moduleNotes.js'
    import { list } from '$lib/utils/describe.js'
    import { cardHint, cardName, departmentOf } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const tab = $derived(session.aidOpen)

    const chart = $derived(careerChart(gameState.cardsInPlay()))
    const milestones = $derived(
        milestonesInPlay(session.rules.modules).map((milestone) => ({
            ...milestone,
            holders: gameState.players
                .filter((player) => player.has(milestone.id))
                .map((player) => ({
                    playerId: player.playerId,
                    chain: session.chain(player.playerId)
                })),
            closed: !gameState.milestoneOpen(milestone.id),
            until: removedAfterRound(milestone.id, session.rules.modules)
        }))
    )
    const modules = $derived(moduleNotes(session.rules.modules))
    const scenario = $derived(scenarioNote(session.rules.scenario))
    function close() {
        session.aidOpen = undefined
    }
</script>

{#snippet heading(career: Career)}
    <h3 class="fc-label">
        {career.tree.type === EmployeeType.BaristaTrainee
            ? 'Coffee'
            : departmentOf(career.tree.type).name}
    </h3>
{/snippet}

{#snippet joins(career: Career)}
    {#each career.joined as entry (entry.type)}
        <div class="joined">
            <span class="fc-soft from">
                From {list(
                    entry.from.map((type) => withArticle(cardName(type).toLowerCase())),
                    'or'
                )}
            </span>
            <span class="link">{@render arrow()}</span>
            {@render face(entry.type)}
        </div>
    {/each}
{/snippet}

{#snippet face(type: EmployeeType)}
    {@const stock = gameState.stockOf(type)}
    <StaffCard
        card={type}
        note={cardHint(type)}
        dim={stock === 0}
        onpress={() => (session.shownCard = type)}
    >
        {#snippet corner()}
            <span class="fc-count stock">{stock}</span>
        {/snippet}
    </StaffCard>
{/snippet}

{#snippet arrow(down = false)}
    <span class="shaft"></span>
    <svg class="head" class:turned={down} viewBox="0 0 8 12" aria-hidden="true">
        <path d="M1.5 1.5L6.5 6L1.5 10.5"></path>
    </svg>
{/snippet}

{#snippet branch(node: CareerNode)}
    {@const arms = armsOf(node)}
    <div class="node">
        {@render face(node.type)}
        {#if node.next.length > 0}
            <div class="kids" class:fork={arms.onward.length + Math.min(arms.last.length, 1) > 1}>
                {#each arms.onward as kid (kid.type)}
                    <div class="kid">
                        <span class="link">{@render arrow()}</span>
                        {@render branch(kid)}
                    </div>
                {/each}
                {#if arms.last.length > 0}
                    <div class="kid">
                        <span class="link">{@render arrow()}</span>
                        <span class="group" class:many={arms.last.length > 1}>
                            {#each arms.last as type (type)}
                                {@render face(type)}
                            {/each}
                        </span>
                    </div>
                {/if}
            </div>
        {/if}
    </div>
{/snippet}

{#snippet ladder(rungs: readonly Rung[])}
    <div class="ladder">
        {#each rungs as rung, index (rung.type)}
            <div class="rung">
                <span class="spine">
                    {@render face(rung.type)}
                    {#if index < rungs.length - 1}
                        <span class="down">{@render arrow(true)}</span>
                    {/if}
                </span>
                {#if rung.sides.length > 0}
                    <span class="link">{@render arrow()}</span>
                    <span class="sides" class:many={rung.sides.length > 1}>
                        {#each rung.sides as side (side)}
                            {@render face(side)}
                        {/each}
                    </span>
                {/if}
            </div>
        {/each}
    </div>
{/snippet}

{#snippet column(careers: readonly Career[])}
    {#each careers as career (career.tree.type)}
        <section>
            {@render heading(career)}
            {#if career.ladder}
                {@render ladder(career.ladder)}
            {:else}
                {@render branch(career.tree)}
            {/if}
            {@render joins(career)}
        </section>
    {/each}
{/snippet}

{#if tab}
    <dialog
        class="aid"
        aria-label="The menu card"
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="fc-sheet">
            <header>
                <h2>The menu</h2>
                <span class="tabs">
                    <button
                        type="button"
                        class="fc-button quiet"
                        class:on={tab === 'staff'}
                        aria-pressed={tab === 'staff'}
                        onclick={() => (session.aidOpen = 'staff')}>Staff</button
                    >
                    {#if session.rules.milestones}
                        <button
                            type="button"
                            class="fc-button quiet"
                            class:on={tab === 'milestones'}
                            aria-pressed={tab === 'milestones'}
                            onclick={() => (session.aidOpen = 'milestones')}>Milestones</button
                        >
                    {/if}
                    {#if modules.length > 0}
                        <button
                            type="button"
                            class="fc-button quiet"
                            class:on={tab === 'modules'}
                            aria-pressed={tab === 'modules'}
                            onclick={() => (session.aidOpen = 'modules')}>Modules</button
                        >
                    {/if}
                    <button type="button" class="fc-button quiet" onclick={close}>Close</button>
                </span>
            </header>
            <div class="body">
                {#if tab === 'staff'}
                    <p class="fc-soft lead">
                        Every card in the game, with the number left in the supply. An arrow leads
                        to what a card trains into. Each arrow is one training. Choose a card to see
                        what it does.
                    </p>
                    <div class="chart">
                        <div class="column">
                            {@render column(chart.columns[0])}
                        </div>
                        <div class="column">
                            {@render column(chart.columns[1])}
                            <section>
                                <h3 class="fc-label">Cannot be trained</h3>
                                <div class="cards">
                                    {#each chart.ends as type (type)}
                                        {@render face(type)}
                                    {/each}
                                </div>
                            </section>
                        </div>
                    </div>
                {:else if tab === 'modules'}
                    <p class="fc-soft lead">
                        This game uses these modules from The Ketchup Mechanism &amp; Other Ideas.
                    </p>
                    <ul class="modules">
                        {#if scenario}
                            <li>
                                <h3 class="fc-label">{scenario.name} scenario</h3>
                                {#each scenario.rules as rule (rule)}
                                    <p>{rule}</p>
                                {/each}
                            </li>
                        {/if}
                        {#each modules as note (note.module)}
                            <li>
                                <h3 class="fc-label">{note.name}</h3>
                                {#each note.rules as rule (rule)}
                                    <p>{rule}</p>
                                {/each}
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p class="fc-soft lead">
                        A milestone goes to everyone who reaches it in the turn it is first reached.
                    </p>
                    <ul class="milestones">
                        {#each milestones as milestone (milestone.id)}
                            <li class:closed={milestone.closed && milestone.holders.length === 0}>
                                <img
                                    class="art"
                                    src={MILESTONE_ART[milestone.id]}
                                    style:background={milestoneFill(milestone.id)}
                                    alt=""
                                    draggable="false"
                                />
                                <span class="text">
                                    <b>{milestone.name}</b>
                                    <span>{milestone.effect}</span>
                                </span>
                                <span class="holders">
                                    {#each milestone.holders as holder (holder.playerId)}
                                        <img
                                            src={holder.chain.art.logo}
                                            alt={session.nameOf(holder.playerId)}
                                            title={session.nameOf(holder.playerId)}
                                            draggable="false"
                                        />
                                    {:else}
                                        <span class="fc-caps state"
                                            >{milestone.closed
                                                ? 'Gone'
                                                : milestone.until !== undefined
                                                  ? `Turn ${milestone.until} at the latest`
                                                  : 'Open'}</span
                                        >
                                    {/each}
                                </span>
                            </li>
                        {/each}
                    </ul>
                {/if}
            </div>
        </div>
    </dialog>
{/if}

<style>
    .aid {
        width: min(96vw, 900px);
    }
    .tabs {
        display: flex;
        gap: 6px;
    }
    .tabs :global(.fc-button) {
        min-height: 32px;
        padding: 3px 12px;
        font-size: 14px;
        box-shadow: none;
    }
    .lead {
        margin: 0 0 10px;
        font-size: 14px;
    }
    .modules {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 12px 22px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .modules li {
        padding-top: 8px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .modules h3 {
        margin: 0 0 4px;
        color: var(--fc-ink);
    }
    .modules p {
        margin: 0 0 4px;
        font-size: 14px;
        line-height: 1.35;
    }
    section + section {
        margin-top: 16px;
    }
    h3 {
        margin: 0 0 9px;
    }
    .chart {
        display: grid;
        grid-template-columns: minmax(0, auto) minmax(0, 1fr);
        align-items: start;
        gap: 14px 26px;
        padding-left: 6px;
        --staff-width: 76px;
        --card-gap: 10px;
        --link: 26px;
        --trunk: 9px;
        --arrow-y: calc(var(--staff-width) * 0.5);
    }
    .column {
        min-width: 0;
    }
    .joined {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 10px;
    }
    .from {
        max-width: 150px;
        font-size: 13px;
        line-height: 1.25;
    }
    .cards,
    .group,
    .sides {
        display: flex;
        flex-wrap: wrap;
        gap: 11px var(--card-gap);
        min-width: 0;
    }
    .cards {
        column-gap: 10px;
    }
    .rung,
    .node,
    .kid {
        display: flex;
        align-items: flex-start;
    }
    .kids {
        display: flex;
        flex-direction: column;
        gap: 11px;
    }
    .link {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        width: var(--link);
        height: 12px;
        margin-top: calc(var(--arrow-y) - 6px);
        padding: 0 3px;
    }
    .shaft {
        flex: 1;
        height: 2px;
        margin-right: -5px;
        background: var(--fc-ink);
    }
    .head {
        flex-shrink: 0;
        width: 8px;
        height: 12px;
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .rung {
        align-items: stretch;
    }
    .spine {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
    }
    .sides {
        align-self: flex-start;
        padding-bottom: 12px;
    }
    .down {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: center;
        min-height: 26px;
        padding: 3px 0 4px;
    }
    .down .shaft {
        width: 2px;
        height: auto;
        margin: 0 0 -7px;
    }
    .head.turned {
        transform: rotate(90deg);
    }
    .kid {
        position: relative;
    }
    .fork > .kid::before {
        content: '';
        position: absolute;
        top: 0;
        bottom: -11px;
        left: var(--trunk);
        border-left: 2px solid var(--fc-ink);
    }
    .fork > .kid:first-child::before {
        top: calc(var(--arrow-y) - 1px);
    }
    .fork > .kid:last-child::before {
        bottom: auto;
        height: calc(var(--arrow-y) + 1px);
    }
    .fork > .kid:not(:first-child) > .link {
        padding-left: var(--trunk);
    }
    /* The cards a card may train into that share a row lie on one tray: any one of them, not one
       after the other. */
    .many {
        --tray: 6px;
    }
    .many {
        padding: var(--tray);
        margin: calc(-1 * var(--tray)) 0;
        border: 1.5px dashed var(--fc-ink-soft);
        border-radius: 11px;
        background: color-mix(in srgb, var(--fc-ink) 7%, transparent);
    }
    .sides.many {
        margin-bottom: calc(12px - var(--tray));
    }
    .stock {
        background: var(--fc-paper);
        color: var(--fc-ink);
        border: 1.5px solid var(--fc-ink);
    }
    .milestones {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .milestones li {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 0;
        border-bottom: 1.5px dashed var(--fc-paper-edge);
        font-size: 14px;
        line-height: 1.25;
    }
    .milestones li.closed {
        opacity: 0.5;
    }
    .art {
        width: 64px;
        flex-shrink: 0;
        border: 1.5px solid var(--fc-ink);
        border-radius: 5px;
    }
    .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
    }
    .holders {
        display: flex;
        gap: 3px;
        flex-shrink: 0;
    }
    .holders img {
        width: 28px;
        height: 28px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .state {
        font-size: 12.5px;
        color: var(--fc-ink-soft);
    }
    @media (max-width: 639px) {
        h2 {
            display: none;
        }
        .aid :global(.body) {
            padding-inline: 12px;
        }
        .chart {
            grid-template-columns: minmax(0, 1fr);
            padding-left: 4px;
            --staff-width: 60px;
            --card-gap: 5px;
            --link: 16px;
        }
        .fork {
            --link: 26px;
        }
        .many {
            --tray: 4px;
        }
    }
</style>
