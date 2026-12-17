<script lang="ts">
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
    const money = $derived(session.presentation.money)
</script>

{#if session.treasurySales.length && session.shortfall}
    <section class="title-panel" aria-label="Treasury shares">
        <span
            >{session.actionCompanyName(session.shortfall.companyId)} is {money(
                session.shortfall.amount
            )} short. It may sell treasury shares first.</span
        >
        <div class="choices">
            {#each session.treasurySales as sale (sale.sales[0].shares)}
                <button
                    class="choice"
                    disabled={!session.canChooseAction}
                    onclick={() => void session.sellTreasury(sale)}
                    >Sell {sale.sales[0].shares}
                    {sale.sales[0].shares === 1 ? 'share' : 'shares'} for {money(
                        sale.proceeds
                    )}</button
                >
            {/each}
        </div>
    </section>
{/if}
