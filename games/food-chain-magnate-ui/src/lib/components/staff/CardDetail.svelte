<script lang="ts">
    import { CEO, EMPLOYEES, employeeDefinition } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modal } from '$lib/utils/modal.js'
    import { cardArt, cardFacts, cardName, departmentOf } from '$lib/utils/staff.js'
    import StaffCard from './StaffCard.svelte'

    const session = getGameSession()
    const card = $derived(session.shownCard)
    const definition = $derived(card && card !== CEO ? employeeDefinition(card) : undefined)
    const from = $derived(
        card && card !== CEO
            ? EMPLOYEES.filter((other) => other.trainsTo.includes(card)).map((other) => other.type)
            : []
    )
    function close() {
        session.shownCard = undefined
    }
</script>

{#if card}
    <dialog
        class="detail"
        aria-label={cardName(card)}
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="fc-sheet">
            <header>
                <h2>{cardName(card)}</h2>
                <button type="button" class="fc-button quiet" onclick={close}>Close</button>
            </header>
            <div class="body">
                <img class="art" src={cardArt(card)} alt="" draggable="false" />
                <div class="text">
                    <p class="department fc-label">{departmentOf(card).name}</p>
                    <ul>
                        {#each cardFacts(card, session.gameState.ceoSlots, session.me) as fact (fact)}
                            <li>{fact}</li>
                        {/each}
                    </ul>
                    {#if definition}
                        <p class="stock">
                            <span class="fc-count"
                                >{session.gameState.stockOf(definition.type)}</span
                            >
                            left in the stock
                        </p>
                        {#if from.length > 0}
                            <h3 class="fc-label">Trained from</h3>
                            <div class="cards">
                                {#each from as type (type)}
                                    <StaffCard
                                        card={type}
                                        onpress={() => (session.shownCard = type)}
                                    />
                                {/each}
                            </div>
                        {/if}
                        {#if definition.trainsTo.length > 0}
                            <h3 class="fc-label">Trains to</h3>
                            <div class="cards">
                                {#each definition.trainsTo as type (type)}
                                    <StaffCard
                                        card={type}
                                        onpress={() => (session.shownCard = type)}
                                    />
                                {/each}
                            </div>
                        {/if}
                    {/if}
                </div>
            </div>
        </div>
    </dialog>
{/if}

<style>
    .detail {
        width: min(94vw, 600px);
    }
    .body {
        display: flex;
        gap: 16px;
        align-items: flex-start;
    }
    .art {
        width: 210px;
        flex-shrink: 0;
        border: 2px solid var(--fc-ink);
        border-radius: 8px;
    }
    .text {
        flex: 1;
        min-width: 0;
    }
    .department {
        margin: 0 0 6px;
    }
    ul {
        margin: 0 0 10px;
        padding-left: 18px;
        list-style: disc;
        font-size: 15px;
        line-height: 1.35;
    }
    li + li {
        margin-top: 4px;
    }
    .stock {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0 0 10px;
        font-weight: 600;
    }
    h3 {
        margin: 10px 0 7px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        --staff-width: 62px;
    }
    @media (max-width: 520px) {
        .body {
            flex-direction: column;
            align-items: center;
        }
        .art {
            width: 150px;
        }
        .text {
            align-self: stretch;
        }
    }
</style>
