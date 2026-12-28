<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MachineState } from '@tabletop/vira'
    import { handTerms, isAfterOmkop } from '$lib/utils/contractSummary.js'
    import { playedText } from '$lib/utils/contractText.js'
    import ContractsReference from './ContractsReference.svelte'
    import ContractTerms from './ContractTerms.svelte'
    import RulesHelp from './RulesHelp.svelte'
    import SettingsMenu from './SettingsMenu.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const turnPlayerId = $derived(state.activePlayerIds[0])
    const contract = $derived.by(() => {
        const declarerId = gameSession.declarerId
        if (state.bid === undefined || declarerId === undefined) {
            return state.machineState === MachineState.Bidding ? 'Bidding' : undefined
        }
        return `${gameSession.getPlayerName(declarerId)}: ${playedText(state.bid, state.trump, state.gaskMisar)}${isAfterOmkop(state) ? ', after omköp' : ''}`
    })
</script>

<div class="frame">
    <div class="header">
        <div class="who">
            {#if gameSession.isViewingHistory}
                History
            {:else if state.result}
                End of game
            {:else if gameSession.isMyTurn}
                Your turn
            {:else if turnPlayerId}
                <PlayerName playerId={turnPlayerId} possessive={true} /> turn
            {/if}
        </div>
        <div class="middle">
            <span class="deal">Hand {state.dealNumber()}/{state.totalDeals}</span>
            {#if contract && state.bid}
                <span class="contract"
                    ><ContractTerms contract={state.bid.contract} terms={handTerms(state)}
                        >{contract}</ContractTerms
                    ></span
                >
            {:else if contract}
                <span class="contract">{contract}</span>
            {/if}
        </div>
        <div class="end">
            <UndoRedo />
            <ContractsReference />
            <RulesHelp />
            <SettingsMenu />
        </div>
    </div>
</div>

<style>
    /* The header lays itself out by its own width, which the side panel takes from the screen's. */
    .frame {
        container: header / inline-size;
    }

    .header {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        padding: 0 14px;
        font-weight: 700;
    }

    .who {
        font-size: 1.1rem;
        color: #e8c35a;
        white-space: nowrap;
    }

    .middle {
        display: flex;
        gap: 12px;
        align-items: center;
        font-size: 0.9rem;
    }

    .deal {
        flex: none;
        opacity: 0.75;
    }

    .contract {
        padding: 2px 10px;
        border-radius: 14px;
        background: rgb(232 195 90 / 0.15);
        color: #e8c35a;
        /* A long one takes two lines rather than crowd the buttons. */
        line-height: 1.25;
        text-wrap: balance;
    }

    .end {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
    }

    /* Short of room for one row, the hand and contract take a line of their own below, clear of the
       buttons. */
    @container header (width < 860px) {
        .header {
            grid-template-columns: 1fr auto;
            gap: 2px 8px;
            padding-block: 4px;
        }

        .who {
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .middle {
            grid-row: 2;
            grid-column: 1 / -1;
        }
    }

    @container header (width < 440px) {
        .header {
            min-height: 32px;
            gap: 2px 6px;
            padding: 2px 6px;
        }

        .who {
            font-size: 0.85rem;
        }

        .middle {
            gap: 8px;
            font-size: 0.72rem;
        }
    }
</style>
