<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    let { session }: { session: EighteenXXSessionView } = $props()
    const money = $derived(session.presentation.money)
    const companyId = $derived(session.loans.operatingCompanyId)
    const interest = $derived(session.loans.settlementInterest)
</script>

{#if companyId}
    {@const id = companyId}
    {@const name = session.actionCompanyName(id)}
    <section aria-label="Loans">
        <h2>{name} · Loans</h2>
        <p>{name} may buy privates before it repays its loans.</p>
        <button onclick={() => void session.loans.settle(id)}
            >{interest ? `Pay ${money(interest)} interest and repay loans` : 'Repay loans'}</button
        >
    </section>
{/if}

<style>
    section {
        padding: 4px 0;
        color: var(--rail-text, #514536);
        font-size: 12px;
        text-align: center;
    }
    h2 {
        margin: 0 0 4px;
        font-size: 13px;
    }
    p {
        margin: 0 0 8px;
    }
    button {
        padding: 7px 12px;
        font: inherit;
        color: inherit;
        cursor: pointer;
        background: var(--rail-surface, #fffdf8);
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 7px;
    }
    button:hover {
        background: var(--rail-surface-raised, #efe7db);
    }
    button:focus-visible {
        outline: 2px solid #a87948;
        outline-offset: 2px;
    }
</style>
