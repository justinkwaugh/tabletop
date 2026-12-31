<script lang="ts">
    import { sameBid } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bidText, upgradeChoiceText } from '$lib/utils/contractText.js'
    import BidMenu from './BidMenu.svelte'
    import ContractTerms from './ContractTerms.svelte'

    // Straight after the auction the declarer of a solo, köpmisär or gask keeps the bid or upgrades
    // it to a higher one of its type, chosen in the bid menu.
    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const won = $derived(state.bid)
    const picked = $derived(gameSession.pickedBid)
    const upgrading = $derived(picked !== undefined && won !== undefined && !sameBid(picked, won))
    const confirm = $derived(gameSession.bidsOnClick ? '' : ' and confirm it')
</script>

<div class="panel">
    <p>
        {#if picked && upgrading}
            Upgrade to <ContractTerms contract={picked.contract}>{bidText(picked)}</ContractTerms>?
            Choose it again, or press Upgrade.
        {:else if won}
            You won the auction with <ContractTerms contract={won.contract}
                >{bidText(won)}</ContractTerms
            >. Choose {upgradeChoiceText(won, gameSession.upgradeBids)}{confirm} to upgrade, or keep it.
        {/if}
    </p>
    <div class="buttons">
        <BidMenu label="Upgrades" />
        {#if picked && upgrading}
            <button type="button" class="choice strong" onclick={() => gameSession.upgrade(picked)}
                >Upgrade to {bidText(picked)}</button
            >
        {/if}
        {#if won}
            <button
                type="button"
                class="choice"
                class:strong={!upgrading}
                onclick={() => gameSession.upgrade(won)}>Keep {bidText(won)}</button
            >
        {/if}
    </div>
</div>
