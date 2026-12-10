<script lang="ts">
    import { isDirection, isJoker, Style, trumpOf } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        contractName,
        declarationText,
        DirectionHints,
        ruleText
    } from '$lib/utils/contractText.js'
    import SuitIcon from './SuitIcon.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const names = $derived(gameSession.cardNames)
    const declaration = $derived(state.declaration)
    const contract = $derived(state.contract)
    // Slalom and Gustav change direction during the hand, so the chip names the current trick's.
    const changes = $derived(
        declaration?.style === Style.Slalom || declaration?.style === Style.Gustav
    )
    const rule = $derived(declaration && state.trick ? state.currentRule() : undefined)
    const trump = $derived(rule === undefined ? undefined : trumpOf(rule))
</script>

{#if declaration && contract}
    <span class="contract">
        {#if trump}
            <span class="icon"><SuitIcon suit={trump} style={gameSession.cardStyle} /></span>
        {/if}
        {#if isJoker(contract)}<span class="joker">{contractName(contract, names)}</span>{/if}
        {declarationText(declaration, names)}
        {#if changes && rule && isDirection(rule)}
            <span class="now" title="This trick: {DirectionHints[rule]}"
                >· now {ruleText(rule, names)}</span
            >
        {:else if rule && isDirection(rule)}
            <span class="hint">· {DirectionHints[rule]}</span>
        {/if}
    </span>
{:else if !state.result}
    <span class="contract none">Choosing a contract</span>
{/if}

<style>
    .contract {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 8px;
        border-radius: 999px;
        border: 1px solid #b9ae95;
        background: #f7f3ec;
        color: #2b2620;
        font-weight: 700;
        white-space: nowrap;
        box-shadow: 0 1px 0 rgb(0 0 0 / 0.4);
    }

    .contract.none {
        background: transparent;
        border-color: rgb(241 231 207 / 0.35);
        color: inherit;
        font-weight: 600;
        box-shadow: none;
        opacity: 0.8;
    }

    .icon {
        width: 1.2em;
        height: 1.2em;
    }

    .joker {
        padding: 0 5px;
        border-radius: 4px;
        background: #2b2620;
        color: #f2c94c;
        font-size: 0.85em;
    }

    .now {
        color: #8a3b12;
    }

    .hint {
        font-weight: 500;
        opacity: 0.75;
    }

    @media (max-width: 640px) {
        .hint {
            display: none;
        }
    }
</style>
