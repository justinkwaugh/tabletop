<script lang="ts">
    import { TasmaniaHexIds1848 } from '@tabletop/1848'
    import { TitlePrompt } from '@tabletop/18xx-ui'
    import type { Session1848 } from './session.svelte.js'
    let { session }: { session: Session1848 } = $props()
    const money = $derived(session.presentation.money)
    const purchase = $derived(session.compulsoryPurchase)
</script>

{#if session.tasmaniaPicking && session.tasmaniaForced}
    <TitlePrompt text="Place the Tasmania tile on a highlighted hex." />
{:else if session.tasmaniaPicking}
    <TitlePrompt text="Place the Tasmania tile on a light-blue hex.">
        <span class="choices"
            >{#each TasmaniaHexIds1848 as locationId (locationId)}<button
                    class="choice-button"
                    disabled={session.actionsLocked}
                    onclick={() => void session.placeTasmania(locationId)}
                    >Place at {locationId}</button
                >{/each}</span
        >
    </TitlePrompt>
    <p class="note">Or choose a highlighted Tasmania hex on the map.</p>
{:else if session.tasmaniaPlaceable}
    <TitlePrompt
        text="The Tasmanian Railways may place the Tasmania tile beside this build."
        answer={{ label: 'Place the Tasmania tile', onAct: () => session.pickTasmania() }}
    />
{/if}

{#if purchase}
    <section class="borrowing" aria-label="Compulsory train purchase">
        <h3>
            {session.companyName(purchase.companyId)} must buy a train it cannot pay for
        </h3>
        <p class="note">
            Choose a train from the bank. {session.companyInitials(purchase.companyId)} borrows
            {money(purchase.loanValue)} loans from the Bank of England until it can pay, its director
            paying nothing: its price moves {purchase.firstSteps} spaces left for the first loan of the
            turn and {purchase.furtherSteps} for each further one. If the price reaches the receivership
            column first, no train is bought and the company goes into receivership.
        </p>
    </section>
{/if}

<style>
    .note {
        margin: 0 0 4px;
        text-align: center;
        font-size: 12px;
        color: var(--rail-muted, #887969);
    }
    .choices {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
    .borrowing {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        max-width: 560px;
        margin: 6px auto 10px;
        padding: 8px 12px 10px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 8px;
        color: var(--rail-text, #514536);
    }
    h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 650;
        text-align: center;
    }
    .choice-button {
        height: 28px;
        padding: 0 10px;
        border: 1px solid var(--rail-border, #a99983);
        border-radius: 5px;
        background: var(--rail-surface, #fffdf8);
        color: var(--rail-text, #514538);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
    }
    .choice-button:hover:enabled {
        background: var(--rail-surface-raised, #eee5d8);
        border-color: var(--rail-focus, #796047);
    }
    .choice-button:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: 2px;
    }
    .choice-button:disabled {
        opacity: 0.4;
        cursor: default;
    }
</style>
