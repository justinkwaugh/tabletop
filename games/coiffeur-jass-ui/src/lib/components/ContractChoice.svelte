<script lang="ts">
    import {
        ActionType,
        ContractValues,
        declarationsFor,
        isJoker,
        Style,
        type Declaration
    } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { contractName, declarationText, directionName } from '$lib/utils/contractText.js'
    import SuitIcon from './SuitIcon.svelte'

    const gameSession = getGameSession()
    const names = $derived(gameSession.cardNames)
    const canPass = $derived(gameSession.canTake(ActionType.Pass))
    const picked = $derived(gameSession.pickedContract)
    const declarations = $derived(picked === undefined ? [] : declarationsFor(picked))

    // A Joker offers every declaration by name; Slalom and Gustav offer their first direction.
    function optionText(declaration: Declaration): string {
        if (
            picked !== undefined &&
            !isJoker(picked) &&
            (declaration.style === Style.Slalom || declaration.style === Style.Gustav)
        ) {
            return `${directionName(declaration.first)} first`
        }
        return declarationText(declaration, names)
    }
</script>

<div class="choice">
    <p>
        {#if picked}
            Play {contractName(picked, names)} how?
        {:else if canPass}
            Choose a contract to play with this hand, or pass the choice on.
        {:else}
            You are in the barrel: choose a contract to play with this hand.
        {/if}
    </p>
    {#if picked}
        <div class="options" role="group" aria-label="How to play {contractName(picked, names)}">
            {#each declarations as declaration (optionText(declaration))}
                <button
                    type="button"
                    class="option"
                    onclick={() => gameSession.declare(declaration)}
                >
                    {#if declaration.style === Style.Trumps}
                        <span class="icon"
                            ><SuitIcon suit={declaration.trump} style={gameSession.cardStyle} /></span
                        >
                    {/if}
                    {optionText(declaration)}
                </button>
            {/each}
        </div>
    {:else}
        <div class="options" role="group" aria-label="Your contracts">
            {#each gameSession.choosableContracts as contract (contract)}
                <button
                    type="button"
                    class="option"
                    onclick={() => gameSession.pickOrChooseContract(contract)}
                >
                    {contractName(contract, names)}
                    <span class="value" title="Worth {ContractValues[contract]}"
                        >×{ContractValues[contract]}</span
                    >
                </button>
            {/each}
            {#if canPass}
                <button type="button" class="pass" onclick={() => gameSession.pass()}>Pass</button>
            {/if}
        </div>
    {/if}
</div>

<style>
    .choice {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .options {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .option,
    .pass {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 12px;
        border-radius: 999px;
        font-weight: 700;
    }

    .option {
        border: 1px solid #b9ae95;
        background: #f7f3ec;
        color: #2b2620;
        box-shadow: 0 1px 0 rgb(0 0 0 / 0.4);
    }

    .option:hover {
        background: #fff6d8;
    }

    .pass {
        border: 1px solid #f2c94c;
        color: #f2c94c;
    }

    .pass:hover {
        background: rgb(242 201 76 / 0.15);
    }

    .value {
        font-size: 0.75em;
        opacity: 0.65;
    }

    .icon {
        width: 1.1em;
        height: 1.1em;
    }

    @media (max-width: 640px) {
        .options {
            gap: 4px;
        }

        .option,
        .pass {
            padding: 2px 9px;
            font-size: 0.85rem;
        }
    }
</style>
