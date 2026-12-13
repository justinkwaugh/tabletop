<script lang="ts">
    import {
        AUTOPASS_STOPS,
        AutopassStop,
        KINGDOMS,
        type AutopassStopReason
    } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Only the viewer sees their autopass.

    const session = getGameSession()
    const autopass = $derived(session.myAutopass)
    const disabled = $derived(!session.canSetAutopass)

    const STOP_LABEL: Record<AutopassStop, string> = {
        [AutopassStop.Outbid]: 'I am outbid for primogeniture',
        [AutopassStop.Monarchy]: 'A rival ties or takes a state I rule',
        [AutopassStop.LandSold]: 'Another player sells land',
        [AutopassStop.Barahshum]: 'Barahshum is dissolved'
    }

    let choosing = $state(false)

    function open() {
        if (!choosing && autopass?.stopped) session.autopassStops = [...autopass.stops]
        choosing = !choosing
    }

    function toggle(stop: AutopassStop) {
        const stops = session.autopassStops
        session.autopassStops = stops.includes(stop)
            ? stops.filter((item) => item !== stop)
            : [...stops, stop]
    }

    function enable() {
        choosing = false
        session.setAutopass(session.autopassStops)
    }

    function stoppedText(reason: AutopassStopReason): string | undefined {
        switch (reason.code) {
            case AutopassStop.Outbid:
                return `${session.nameOf(reason.playerId)} outbid you for primogeniture.`
            case AutopassStop.Monarchy:
                return reason.lost
                    ? `${session.nameOf(reason.playerId)} has taken ${KINGDOMS[reason.kingdomId].name} from you.`
                    : `${session.nameOf(reason.playerId)} holds as much land in ${KINGDOMS[reason.kingdomId].name} as you.`
            case AutopassStop.LandSold:
                return 'Land has been sold.'
            case AutopassStop.Barahshum:
                return 'Barahshum has been dissolved.'
            case 'undone':
                return undefined
        }
    }

    const notice = $derived(
        session.autopassStoppedNow ? stoppedText(session.autopassStoppedNow) : undefined
    )
</script>

<div class="autopass" role="group" aria-label="Autopass">
    {#if notice}
        <p class="notice"><b>Autopass stopped.</b> {notice}</p>
    {/if}
    {#if session.autopassStanding}
        <button
            class="ur-button plain small"
            {disabled}
            onclick={() => session.setAutopass(undefined)}>Stop autopass</button
        >
    {:else}
        <button class="ur-button plain small" {disabled} aria-expanded={choosing} onclick={open}
            >Autopass {choosing ? '▴' : '▾'}</button
        >
        {#if choosing}
            <fieldset class="stops">
                <legend>Autopass stops on its own when</legend>
                {#each AUTOPASS_STOPS as stop (stop)}
                    <label>
                        <input
                            type="checkbox"
                            checked={session.autopassStops.includes(stop)}
                            onchange={() => toggle(stop)}
                        />
                        {STOP_LABEL[stop]}
                    </label>
                {/each}
            </fieldset>
            {#if session.autopassStartsNextTurn}
                <p class="when">It starts on your next turn.</p>
            {/if}
            <button class="ur-button small" {disabled} onclick={enable}>Enable autopass</button>
        {/if}
    {/if}
</div>

<style>
    .autopass {
        display: flex;
        flex-direction: column;
        gap: 6px;
        align-items: center;
        color: var(--ur-bitumen);
        font-size: 14px;
    }
    .when {
        margin: 0;
    }
    .notice {
        margin: 0;
        color: var(--ur-carnelian);
        text-align: center;
    }
    .small {
        padding: 2px 10px;
        font-size: 14px;
    }
    .stops {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0 auto;
        padding: 6px 12px 8px;
        border: 1px solid color-mix(in srgb, var(--ur-bitumen) 30%, transparent);
        border-radius: 6px;
    }
    legend {
        padding: 0 4px;
        font-size: 13px;
        font-weight: 600;
    }
    label {
        display: flex;
        gap: 8px;
        align-items: center;
    }
    /* The site's form styles draw checkboxes themselves from the text colour, so set both. */
    input {
        accent-color: var(--ur-bitumen);
        color: var(--ur-bitumen);
        border-color: var(--ur-bitumen);
        width: 16px;
        height: 16px;
    }
</style>
