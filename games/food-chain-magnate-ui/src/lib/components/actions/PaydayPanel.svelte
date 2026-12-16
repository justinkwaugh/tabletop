<script lang="ts">
    import { SALARY, drawsSalary } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardName, money } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const me = $derived(session.me)
    const fired = $derived(new Set(session.fired))
    const salaried = $derived(
        (me?.employees ?? [])
            .filter((employee) => me !== undefined && drawsSalary(me, employee))
            .map((employee) => ({ employee, busy: gameState.isBusy(employee.id) }))
    )
    const unpaid = $derived((me?.employees ?? []).length - salaried.length)
    const bill = $derived(session.bill)
</script>

<div class="fc-panel">
    <p class="fc-prompt">Choose staff to let go before paying salaries.</p>
    <div class="cards">
        {#each salaried as entry (entry.employee.id)}
            <StaffCard
                card={entry.employee.type}
                struck={fired.has(entry.employee.id)}
                note={entry.busy ? 'On a campaign' : undefined}
                label="{fired.has(entry.employee.id) ? 'Keep' : 'Let go of'} the {cardName(
                    entry.employee.type
                )}"
                disabled={!session.canAct}
                onpress={() => session.toggleFired(entry.employee.id)}
            />
        {/each}
    </div>
    {#if unpaid > 0}
        <p class="fc-soft rest">
            {unpaid === 1 ? 'One other employee draws' : `${unpaid} other employees draw`} no salary.
        </p>
    {/if}
    {#if session.paydayProblem}
        <p class="fc-warn problem">{session.paydayProblem}. You have {money(me?.cash ?? 0)}.</p>
    {/if}
    {#if bill}
        <div class="fc-row bill">
            <span class="figure">
                <span class="fc-label">Salaries</span>
                <span class="amount">{bill.salaried} × {money(SALARY)} = {money(bill.gross)}</span>
            </span>
            {#if bill.discount > 0}
                <span class="figure">
                    <span class="fc-label">Discount</span>
                    <span class="amount">{money(-bill.discount)}</span>
                </span>
            {/if}
            <button
                type="button"
                class="fc-button"
                disabled={!session.canAct || session.paydayProblem !== undefined}
                onclick={() => session.paySalaries()}>Pay {money(bill.due)}</button
            >
        </div>
    {/if}
</div>

<style>
    .problem,
    .rest {
        margin: 0;
        font-size: 14px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 9px 8px;
        --staff-width: 62px;
    }
    .bill {
        gap: 8px 22px;
        padding-top: 9px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .figure {
        display: flex;
        align-items: baseline;
        gap: 7px;
    }
    .amount {
        font-family: var(--fc-caps);
        font-size: 19px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
    }
</style>
