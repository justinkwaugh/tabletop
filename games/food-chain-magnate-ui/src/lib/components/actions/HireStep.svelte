<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hireToTrainText } from '$lib/utils/describe.js'
    import { mayHire, type HireOffer } from '$lib/utils/hiring.js'
    import { cardHint, cardName } from '$lib/utils/staff.js'
    import { withArticle } from '@tabletop/food-chain-magnate'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const left = $derived(session.hiresLeft)
    const remind = $derived(session.hireToTrain)
    const hired = $derived(session.hiredToday)

    function noteOn(offer: HireOffer): string {
        if (offer.limitReached) return 'One per chain'
        if (offer.stock > 0) return cardHint(offer.type)
        return offer.borrowed ? 'Train today' : 'None left'
    }
</script>

<div class="fc-row ask">
    <p class="fc-prompt">
        {#if left > 0}
            Choose a card to hire — {left} {left === 1 ? 'hire' : 'hires'} left today.
        {:else}
            No hires left today.
        {/if}
    </p>
</div>
{#if remind}
    <p class="fc-warn remind" role="status">{hireToTrainText(remind.spare)}</p>
{/if}
<div class="cards">
    {#each session.hirable as offer (offer.type)}
        {@const closed = left === 0 || !mayHire(offer)}
        <StaffCard
            card={offer.type}
            note={noteOn(offer)}
            caution={offer.stock > 0 && remind?.cannot.includes(offer.type)
                ? 'Cannot be trained'
                : undefined}
            dim={closed}
            disabled={!session.canAct || closed}
            label="Hire {withArticle(cardName(offer.type))}, {offer.stock} left{offer.limitReached
                ? ', one per chain'
                : ''}"
            onpress={() => session.hire(offer.type)}
        >
            {#snippet corner()}
                <span class="fc-count stock" title="{offer.stock} left in the supply"
                    >{offer.stock}</span
                >
            {/snippet}
        </StaffCard>
    {/each}
</div>
{#if hired.length > 0}
    <div class="fc-row hired">
        <span class="fc-label">Hired today</span>
        <span class="hires">
            {#each hired as hire (hire.id)}
                <StaffCard card={hire.type} onpress={() => (session.shownCard = hire.type)} />
            {/each}
        </span>
    </div>
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .remind {
        margin: 0;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 10px 9px;
        padding: 3px 0 0 6px;
        --staff-width: 72px;
    }
    .hires {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 5px;
        --staff-width: 50px;
    }
    .stock {
        background: var(--fc-paper);
        color: var(--fc-ink);
        border: 1.5px solid var(--fc-ink);
    }
    @media (max-width: 639px) {
        .cards {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            align-items: start;
            gap: 10px 8px;
            --staff-width: 100%;
            --staff-art: 220 / 96;
        }
    }
</style>
