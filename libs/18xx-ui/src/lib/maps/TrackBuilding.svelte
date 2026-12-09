<script lang="ts">
    import { cashText } from '../presentation/money.js'
    import { getCompany, cashOwnedBy } from '@tabletop/18xx'
    import { trackConsentDecline } from '../session/trackConsentNotice.js'
    import Tile from '../tiles/Tile.svelte'
    import CompanyTreasuryLine from '../finance/CompanyTreasuryLine.svelte'
    import { placedTileLayout } from '../tiles/standardTileLayouts.js'
    import { layChargeText, titleLayChargeName } from './layCharge.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    let {
        session,
        showUndo = true,
        mapControls = false
    }: { showUndo?: boolean; mapControls?: boolean; session: EighteenXXSessionView } = $props()
    const money = $derived(session.presentation.money)
    const declined = $derived(trackConsentDecline(session.actions, session.gameState))
    const turn = $derived(session.gameState.trackStep)
    const selection = $derived(session.track.selection)
    const preview = $derived(session.track.preview)
    const askable = $derived(session.track.consentersToAsk)
    const borrowable = $derived(session.track.borrowable)
    const layChargeName = $derived(titleLayChargeName(session.presentation))
    const layChargeNotice = $derived(layChargeText(session.track.layCharges, money))
</script>

{#if turn && session.gameState.machineState === 'LayingTrack' && !session.gameState.trackConsent}
    <section aria-label="Track construction">
        {#if declined}
            <p class="decline-notice" role="status">
                {session.getPlayerName(declined.playerId)} declined permission to lay track at {declined
                    .metadata?.request.details.locationId}.
            </p>
        {/if}
        {#if askable.length > 1}
            <div class="ask" role="group" aria-label="Whom to ask for permission">
                <span>This track needs one of them to agree:</span>
                {#each askable as playerId (playerId)}
                    <button
                        class="action-button inline-action"
                        disabled={!session.track.canBuild}
                        onclick={() => session.track.confirm(playerId)}
                        >Ask {session.getPlayerName(playerId)}</button
                    >
                {/each}
            </div>
        {/if}
        {#if mapControls}
            <header class="map-prompt">
                <span>Choose a tile space or</span>
                <button
                    class="action-button inline-action"
                    onclick={() => session.track.finish()}
                    disabled={!session.track.canBuild || !!selection.locationId}>skip</button
                >
            </header>
            {#if layChargeNotice}<p class="lay-charge">{layChargeNotice}</p>{/if}
            <CompanyTreasuryLine {session} companyId={turn.companyId} {borrowable} />
        {:else}
            <header>
                <strong>{session.actionCompanyName(turn.companyId)} · Track</strong>
                <span
                    >Treasury: {cashText(
                        money,
                        cashOwnedBy(session.gameState, {
                            kind: 'company',
                            companyId: turn.companyId
                        })
                    )}{#if borrowable > 0}, can borrow {money(borrowable)} more{/if}</span
                >
                <span>{turn.lays.length} placed</span>
                {#if layChargeNotice}<span class="lay-charge">{layChargeNotice}</span>{/if}
                {#if showUndo}<button
                        onclick={() => session.undo()}
                        disabled={session.busy ||
                            session.isViewingHistory ||
                            (!selection.locationId && !session.actions.length)}>Undo</button
                    >{/if}
                {#if !turn.completed}
                    <button
                        onclick={() => session.track.finish()}
                        disabled={!session.track.canBuild || !!selection.locationId}
                        >Finish track</button
                    >
                {/if}
            </header>
        {/if}
        {#if turn.completed}<p>Track complete.</p>
        {:else if !session.isViewingHistory && !mapControls && !selection.locationId}
            <label
                >Build on <select
                    aria-label="Construction hex"
                    value=""
                    onchange={(event) => {
                        if (event.currentTarget.value)
                            session.track.selectLocation(event.currentTarget.value)
                    }}
                    disabled={!session.track.canBuild}
                >
                    <option value="">Select a highlighted hex</option>
                    {#each session.track.locationIds as id (id)}<option value={id}
                            >{id} {session.mapView.map.location(id).name ?? ''}</option
                        >{/each}
                </select></label
            >
            {#if session.track.canBuild && !session.track.locationIds.length}<p>
                    No legal construction is available.
                </p>{/if}
        {:else if !session.isViewingHistory && !mapControls && selection.locationId}
            <div class="selection">
                <strong>{selection.locationId.value}</strong><button
                    onclick={() => session.track.back()}>Back</button
                >
            </div>
            {#if !selection.definitionId}
                <div class="tiles">
                    {#each session.track.tiles as tile (tile.id)}
                        <button
                            data-track-tile={tile.id}
                            aria-label={`Build tile ${tile.printedNumber}`}
                            onclick={() => session.track.selectTile(tile.id)}
                        >
                            <Tile
                                face={tile.face}
                                printedNumber={tile.printedNumber}
                                appearance={session.tileAppearance}
                                layout={placedTileLayout(session.mapView.layouts, tile.id)}
                                size={80}
                                orientation={session.mapView.map.definition.orientation}
                            />
                            <span>{tile.printedNumber}</span>
                        </button>
                    {/each}
                </div>
            {:else}
                <div class="rotations" aria-label="Tile rotations">
                    {#each session.track.placements as choice, index (index)}
                        <button
                            data-track-rotation={choice.rotation}
                            aria-pressed={preview?.rotation === choice.rotation &&
                                JSON.stringify(preview.nodeMapping) ===
                                    JSON.stringify(choice.nodeMapping)}
                            onclick={() => session.track.selectPlacement(choice)}
                            >{choice.rotation *
                                60}°{#if session.track.placements.filter((entry) => entry.rotation === choice.rotation).length > 1}
                                · Stops {index + 1}{/if}</button
                        >
                    {/each}
                </div>
                {#if preview}<p>
                        Cost: {money(preview.cost)} (terrain {money(preview.terrainCost)}, {layChargeName}
                        {money(preview.allowanceCost)})
                    </p>
                    <button
                        onclick={() => session.track.confirm()}
                        disabled={!session.track.canBuild}
                        >{askable.length ? 'Request track permission' : 'Confirm track'}</button
                    >
                {:else}<p>Choose a rotation to preview.</p>{/if}
            {/if}
        {/if}
        {#if !mapControls && session.track.constructionActions.length}<ol
                aria-label="Construction history"
            >
                {#each session.track.constructionActions as action (action.id)}
                    <li>
                        {action.locationId}: tile {session.mapView.tileSet.definitions.find(
                            (tile) => tile.id === action.definitionId
                        )?.printedNumber}, {action.rotation * 60}°, {money(action.cost)}
                    </li>
                {/each}
            </ol>{/if}
    </section>
{/if}

<style>
    .decline-notice {
        width: fit-content;
        max-width: 100%;
        box-sizing: border-box;
        margin: 0 auto 10px;
        padding: 6px 12px;
        border-radius: 5px;
        background: var(--rail-surface-raised, #f2dfda);
        color: #8b352e;
        text-align: center;
        font-size: 13px;
    }
    .map-prompt {
        justify-content: center;
        margin-bottom: 0;
    }
    p.lay-charge {
        margin: 4px 0 0;
        text-align: center;
        font-weight: 600;
    }
    .ask {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 6px 8px;
        margin-bottom: 8px;
    }
    section {
        margin: 12px 0;
        padding: 12px;
        border: 1px solid var(--rail-border, #b5c3ba);
        border-radius: 5px;
    }
    header,
    .selection,
    .tiles,
    .rotations {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 10px;
    }
    button,
    select {
        font: inherit;
        padding: 7px 12px;
        border: 1px solid var(--rail-border, #b5c3ba);
        border-radius: 4px;
        background: var(--rail-surface, #fffefa);
        cursor: pointer;
    }
    button[aria-pressed='true'] {
        outline: 2px solid #d67910;
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .tiles button {
        display: grid;
        justify-items: center;
    }
    p {
        margin: 8px 0;
    }
</style>
