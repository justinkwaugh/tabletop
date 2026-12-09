<script lang="ts">
    import CompanyActionCard from './CompanyActionCard.svelte'
    import CompanyActionPanel from './CompanyActionPanel.svelte'
    import { counted } from '../presentation/count.js'
    import type { ComponentProps } from 'svelte'
    import type { MoneyFormat } from '../presentation/money.js'
    import type { SoldShareActions } from './soldShareActions.svelte.js'
    let {
        session,
        actions
    }: {
        session: ComponentProps<typeof CompanyActionCard>['session'] & {
            readonly presentation: { money: MoneyFormat }
            readonly busy: boolean
            actionCompanyName(companyId: string): string
        }
        actions: Pick<SoldShareActions<never>, 'poolOptions' | 'redeemPool'>
    } = $props()
    const money = $derived(session.presentation.money)
</script>

<CompanyActionPanel label="Redeem pool shares" heading="Redeem from the pool">
    {#each actions.poolOptions as { companyId, most, price, treasury } (companyId)}
        {@const name = session.actionCompanyName(companyId)}
        <CompanyActionCard
            {session}
            {companyId}
            value={money(price)}
            facts={[{ label: 'Treasury', value: money(treasury) }]}
            actions={Array.from({ length: most }, (_, index) => {
                const shares = index + 1
                return {
                    label: `Redeem ${counted(shares, 'share')}`,
                    detail: `for ${money(shares * price)}`,
                    ariaLabel: `Redeem ${counted(shares, 'share')} of ${name} for ${money(shares * price)}`,
                    disabled: session.busy,
                    onclick: () => void actions.redeemPool(companyId, shares)
                }
            })}
        />
    {/each}
</CompanyActionPanel>
