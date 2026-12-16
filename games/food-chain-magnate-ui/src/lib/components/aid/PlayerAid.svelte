<script lang="ts">
    import { MILESTONES, type EmployeeType } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import { careerChart, type Career, type CareerNode } from '$lib/utils/careers.js'
    import { milestoneFill } from '$lib/utils/milestoneNews.js'
    import { modal } from '$lib/utils/modal.js'
    import { cardHint, departmentOf } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const tab = $derived(session.aidOpen)

    const chart = careerChart()
    const ladders = chart.careers.filter((career) => career.ladder !== undefined)
    const lines = chart.careers.filter((career) => career.ladder === undefined)
    const milestones = $derived(
        MILESTONES.map((milestone) => ({
            ...milestone,
            holders: gameState.players
                .filter((player) => player.has(milestone.id))
                .map((player) => ({
                    playerId: player.playerId,
                    chain: session.chain(player.playerId)
                })),
            closed: !gameState.milestoneOpen(milestone.id)
        }))
    )
    function close() {
        session.aidOpen = undefined
    }
</script>

{#snippet heading(career: Career)}
    <h3 class="fc-label">{departmentOf(career.tree.type).name}</h3>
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
    <div class="node">
        {@render face(node.type)}
        {#if node.next.length > 0}
            <div class="kids" class:fork={node.next.length > 1}>
                {#each node.next as kid (kid.type)}
                    <div class="kid">
                        <span class="link">{@render arrow()}</span>
                        {@render branch(kid)}
                    </div>
                {/each}
            </div>
        {/if}
    </div>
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
                    <button type="button" class="fc-button quiet" onclick={close}>Close</button>
                </span>
            </header>
            <div class="body">
                {#if tab === 'staff'}
                    <p class="fc-soft lead">
                        Every card in the game, with the number left in the stock. An arrow leads to
                        what a card trains into, one training each. Choose a card for what it does.
                    </p>
                    <div class="chart">
                        <div class="column">
                            {#each ladders as career (career.tree.type)}
                                {@render heading(career)}
                                <div class="ladder">
                                    {#each career.ladder ?? [] as rung, index (rung.type)}
                                        <div class="rung">
                                            <span class="spine">
                                                {@render face(rung.type)}
                                                {#if index < (career.ladder ?? []).length - 1}
                                                    <span class="down">{@render arrow(true)}</span>
                                                {/if}
                                            </span>
                                            {#if rung.sides.length > 0}
                                                <span class="link">{@render arrow()}</span>
                                                <span class="sides">
                                                    {#each rung.sides as side (side)}
                                                        {@render face(side)}
                                                    {/each}
                                                </span>
                                            {/if}
                                        </div>
                                    {/each}
                                </div>
                            {/each}
                        </div>
                        <div class="column">
                            {#each lines as career (career.tree.type)}
                                <section>
                                    {@render heading(career)}
                                    {@render branch(career.tree)}
                                </section>
                            {/each}
                            <section>
                                <h3 class="fc-label">Can’t be trained</h3>
                                <div class="cards">
                                    {#each chart.ends as type (type)}
                                        {@render face(type)}
                                    {/each}
                                </div>
                            </section>
                        </div>
                    </div>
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
                                            >{milestone.closed ? 'Gone' : 'Open'}</span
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
    section + section {
        margin-top: 12px;
    }
    h3 {
        margin: 0 0 9px;
    }
    .chart {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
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
    .cards,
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
            padding-left: 4px;
            --staff-width: 60px;
            --card-gap: 5px;
            --link: 16px;
        }
        .fork {
            --link: 26px;
        }
    }
</style>
