<script lang="ts">
    import type { MouseEventHandler } from 'svelte/elements'
    import SeatLine from '$lib/components/seat/SeatLine.svelte'
    import SeatPanel from '$lib/components/seat/SeatPanel.svelte'
    import { getTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { scoreWords } from '$lib/model/seatPanel.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { isListAway, slideListAway, slideListIn } from '$lib/utils/playersList.js'

    let { playerId, reading = false }: { playerId: string; reading?: boolean } = $props()

    const gameSession = getGameSession()
    const layers = getTableLayers()
    const layout = new PhoneLayout()

    let view = $derived(gameSession.seatPanel(playerId))
    let name = $derived(gameSession.getPlayerName(playerId))
    let paint = $derived(gameSession.paintOf(playerId))
    let writs = $derived(gameSession.writsPressOf(playerId))
    let ribbonLabel = $derived(
        `${reading ? 'Close' : 'Open'} ${name}'s seat · ${scoreWords(view.ribbon)}`
    )

    const onRibbon: MouseEventHandler<HTMLButtonElement> = ({ currentTarget, detail }) => {
        // A keyboard's or a screen reader's click counts no presses, and opens the seat at once.
        const byHand = detail > 0
        if (reading) {
            layers?.closeSeat()
        } else if (layout.upright && byHand && isListAway(currentTarget)) {
            slideListIn(currentTarget, layout.reducedMotion)
        } else {
            layers?.openSeat(playerId)
        }
    }

    /** R-4.4-H5 */
    const onWrits: MouseEventHandler<HTMLButtonElement> = ({ currentTarget }) => {
        const opens = writs?.open === false
        writs?.press()
        if (reading) {
            layers?.closeSeat()
        }
        if (opens && layout.upright) {
            void slideListAway(currentTarget, layout.reducedMotion)
        }
    }
</script>

{#if layout.sideways && !reading}
    <SeatLine {view} {paint} label={ribbonLabel} onPress={onRibbon} />
{:else}
    <SeatPanel
        {view}
        {paint}
        {reading}
        {ribbonLabel}
        {onRibbon}
        pouchMotion={gameSession.pouchAnimator.pouch(playerId)}
        writsPress={writs}
        {onWrits}
    />
{/if}
{#if gameSession.showDebug}
    <div class="text-xs text-feudum-text-muted">id: {playerId}</div>
{/if}
