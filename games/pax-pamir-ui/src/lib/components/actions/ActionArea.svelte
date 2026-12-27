<script lang="ts">
    import { SpecialAction } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionStory } from '$lib/utils/describe.js'
    import Clipping from '../news/Clipping.svelte'
    import GameEndPanel from '../news/GameEndPanel.svelte'
    import StoryLine from '../story/StoryLine.svelte'
    import ActingPanel from './ActingPanel.svelte'
    import AimPanel from './AimPanel.svelte'
    import AnswerPanel from './AnswerPanel.svelte'
    import CampaignPanel from './CampaignPanel.svelte'
    import ConsolidatePanel from './ConsolidatePanel.svelte'
    import DebtPanel from './DebtPanel.svelte'
    import DropPanel from './DropPanel.svelte'
    import EarnedPanel from './EarnedPanel.svelte'
    import ExposurePanel from './ExposurePanel.svelte'
    import GiftPanel from './GiftPanel.svelte'
    import HostPanel from './HostPanel.svelte'
    import InterruptPanel from './InterruptPanel.svelte'
    import KeepPanel from './KeepPanel.svelte'
    import LoyaltyPanel from './LoyaltyPanel.svelte'
    import MinisterPanel from './MinisterPanel.svelte'
    import OverheadPanel from './OverheadPanel.svelte'
    import PlacingPanel from './PlacingPanel.svelte'
    import PowerPanel from './PowerPanel.svelte'
    import RegimePanel from './RegimePanel.svelte'
    import ReinforcePanel from './ReinforcePanel.svelte'
    import RevengePanel from './RevengePanel.svelte'
    import SacrificePanel from './SacrificePanel.svelte'
    import ShedPanel from './ShedPanel.svelte'
    import TakingPanel from './TakingPanel.svelte'
    import TravelPanel from './TravelPanel.svelte'
    import WaitingView from './WaitingView.svelte'
    import WithdrawPanel from './WithdrawPanel.svelte'

    const session = getGameSession()
    const action = $derived(session.special?.action)
    const news = $derived(session.historyStep ? actionStory(session.historyStep)?.news : undefined)
</script>

{#if session.isViewingHistory}
    <div class="step">
        {#if news}
            <div class="news"><Clipping {news} small /></div>
        {:else if session.historyStep}
            <StoryLine action={session.historyStep} />
        {:else}
            The game begins.
        {/if}
    </div>
{:else if session.gameState.result || session.gameCall}
    <GameEndPanel />
{:else if !session.isMyTurn}
    <WaitingView />
{:else if session.choosingLoyalty}
    <LoyaltyPanel />
{:else if session.interrupting}
    <InterruptPanel />
{:else if session.placing}
    <PlacingPanel />
{:else if session.debt}
    <DebtPanel />
{:else if session.overthrow || session.trimming}
    <MinisterPanel />
{:else if session.earned}
    <EarnedPanel />
{:else if session.keeping}
    <KeepPanel />
{:else if session.shedding}
    <ShedPanel />
{:else if session.dropping !== undefined}
    <DropPanel />
{:else if session.withdrawing}
    <WithdrawPanel />
{:else if session.reinforcing}
    <ReinforcePanel />
{:else if session.givingUp}
    <SacrificePanel />
{:else if session.overhead}
    <OverheadPanel />
{:else if session.answering}
    <AnswerPanel />
{:else if session.avenging}
    <RevengePanel />
{:else if session.power}
    <PowerPanel />
{:else if session.lent}
    <HostPanel />
{:else if action === SpecialAction.Consolidate}
    <ConsolidatePanel />
{:else if action === SpecialAction.RegimeChange}
    <RegimePanel />
{:else if action === SpecialAction.Travel}
    <TravelPanel />
{:else if action === SpecialAction.CounterEspionage}
    <ExposurePanel />
{:else if action === SpecialAction.Tax || action === SpecialAction.Commerce}
    <TakingPanel />
{:else if action === SpecialAction.Bribe || action === SpecialAction.Assassinate}
    <AimPanel />
{:else if action === SpecialAction.Gift}
    <GiftPanel />
{:else if action === SpecialAction.Campaign}
    <CampaignPanel />
{:else if session.acting}
    <ActingPanel />
{/if}

<style>
    .step {
        padding: 11px 16px;
        font-size: 15.5px;
        text-align: center;
    }
    .news {
        max-width: 420px;
        margin: 0 auto;
    }
</style>
