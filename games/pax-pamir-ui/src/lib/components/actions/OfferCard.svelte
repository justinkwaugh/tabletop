<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { askRow } from '$lib/utils/describe.js'
    import Rupees from '../pieces/Rupees.svelte'
    import StoryParts from '../story/StoryParts.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Stepper from './Stepper.svelte'

    // What a player who refused would settle for: to accept, to decline, or to answer with a price
    // in between.
    const session = getGameSession()
    let { offer }: { offer: (typeof session.offers)[number] } = $props()
    const lower = $derived(offer.lower)
    let price = $derived(lower.at(-1)?.rupees ?? 0)
    const answer = $derived(lower.find((ask) => ask.rupees === price))
</script>

<div class="offer">
    <p>
        <b>{session.nameOf(offer.ask.playerId)}</b> offers{' '}<StoryParts
            row={askRow(offer.ask)}
            live
        />.
        {#if offer.problem}<span class="why">{offer.problem}.</span>{/if}
    </p>
    <div class="answers">
        <button
            type="button"
            class="pp-button"
            disabled={!session.canAct || offer.problem !== undefined}
            onclick={() => session.ask(offer.ask)}>Accept</button
        >
        <button
            type="button"
            class="pp-button quiet"
            disabled={!session.canAct}
            onclick={() => session.declineOffer(offer.ask)}>Decline</button
        >
    </div>
    {#if answer}
        <ChoiceRow>
            {#if lower.length > 1}
                <Stepper
                    value={price}
                    least={lower[0].rupees}
                    most={lower[lower.length - 1].rupees}
                    label="Rupees to propose"
                    onchange={(value) => (price = value)}
                />
            {/if}
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct}
                onclick={() => session.ask(answer)}
                >Propose <Rupees count={price} size={16} /></button
            >
        </ChoiceRow>
    {/if}
</div>

<style>
    .offer {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        max-width: 100%;
        padding: 9px 16px 10px;
        border: 1px solid var(--pp-edge);
        border-radius: 5px;
        background: var(--pp-wool-high);
    }
    p {
        margin: 0;
        font-size: 15px;
        text-wrap: balance;
    }
    .why {
        color: var(--pp-dim);
    }
    .answers {
        display: flex;
        gap: 8px;
    }
</style>
