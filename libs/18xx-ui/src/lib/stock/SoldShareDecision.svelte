<script lang="ts">
    import DecisionResponse from '../finance/DecisionResponse.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import { counted } from '../presentation/count.js'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import type { MoneyFormat } from '../presentation/money.js'
    import type { SoldShareActions } from './soldShareActions.svelte.js'
    let {
        session,
        actions
    }: {
        session: {
            readonly presentation: { money: MoneyFormat }
            readonly busy: boolean
            readonly mapView: { stations: Readonly<Record<string, StationAppearance>> }
            actionCompanyName(companyId: string): string
        }
        actions: Pick<SoldShareActions<never>, 'prompt' | 'canDecide' | 'decide'>
    } = $props()
    const money = (amount: number) => session.presentation.money(amount)
</script>

{#if actions.prompt}
    {@const prompt = actions.prompt}
    <section class="centered-panel" aria-label="Sold shares">
        <DecisionResponse
            label="Sold shares"
            acceptLabel={`Redeem for ${money(prompt.cost)}`}
            declineLabel={prompt.declinedPrice === prompt.price
                ? 'Let them go'
                : `Let the price drop to ${money(prompt.declinedPrice)}`}
            disabled={session.busy || !actions.canDecide}
            onAccept={() => actions.decide(true)}
            onDecline={() => actions.decide(false)}
        >
            <CompanyToken appearance={session.mapView.stations[prompt.companyId]} size={24} />
            <strong>{session.actionCompanyName(prompt.companyId)}</strong>
            <span
                >{counted(prompt.shares, 'share')} sold. Its treasury of {money(prompt.treasury)} may
                redeem {prompt.shares === 1 ? 'it' : 'them'} to keep the price at {money(
                    prompt.price
                )}.</span
            >
        </DecisionResponse>
    </section>
{/if}
