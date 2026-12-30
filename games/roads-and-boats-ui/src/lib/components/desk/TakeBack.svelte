<script lang="ts">
    import { goesUntold } from '$lib/history/historyStops.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { takeBackWords } from '$lib/words/undoWords.js'
    import DeedLine from '../history/DeedLine.svelte'
    import Icon from '../ui/Icon.svelte'
    import Name from '../ui/Name.svelte'
    import Sign from './Sign.svelte'

    const session = getGameSession()
    const { movement, cargo } = session
</script>

{#if movement.hand && movement.canTakeBack}
    <button type="button" class="rb-button" onclick={() => movement.takeBackMoves()}
        ><Icon name="restart" size={20} /><span
            >{#each takeBackWords(movement.hand, movement.along, cargo.fleet) as line (line)}<span
                    class="line">{line}{' '}</span
                >{/each}</span
        ></button
    >
{:else if movement.barred}
    {@const { barredBy, waited } = movement.barred}
    <Sign
        ><span class="words"
            >Its moves cannot be undone since {#if barredBy.playerId && (waited || goesUntold(barredBy))}<Name
                    playerId={barredBy.playerId}
                />{waited ? ' waited for them and' : ''} has played on.{:else}<DeedLine
                    action={barredBy}
                    named
                />{/if}</span
        ></Sign
    >
{/if}

<style>
    button {
        margin-left: auto;
        padding-inline: 9px 11px;
        line-height: 1.1;
        text-align: left;
        white-space: nowrap;
    }

    .line {
        display: block;
    }

    .words {
        padding-block: 4px;
        line-height: 1.3;
        text-wrap: balance;
    }

    .words :global(.line) {
        display: inline;
    }

    .words :global(.deed) {
        display: inline;
    }

    .words :global(.deed > *) {
        margin-inline: 2px;
        vertical-align: middle;
    }
</style>
