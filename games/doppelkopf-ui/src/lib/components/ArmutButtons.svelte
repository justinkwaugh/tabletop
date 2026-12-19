<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Passing or giving back the three cards picked in the hand, or answering an Armut.
    const gameSession = getGameSession()
    const step = $derived(gameSession.armutStep)
</script>

{#if step !== undefined}
    <div class="armut" role="group" aria-label="Armut">
        <button
            type="button"
            class="choice"
            disabled={!gameSession.armutReady}
            onclick={() => (step === 'pass' ? gameSession.passArmut() : gameSession.returnArmut())}
            >{step === 'pass' ? 'Pass' : 'Give back'}</button
        >
    </div>
{:else if gameSession.asksMeArmut}
    <div class="armut" role="group" aria-label="Armut">
        <button type="button" class="choice" onclick={() => gameSession.takeArmut()}>Take</button>
        <button type="button" class="choice" onclick={() => gameSession.declineArmut()}
            >Decline</button
        >
    </div>
{/if}

<style>
    .armut {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }
</style>
