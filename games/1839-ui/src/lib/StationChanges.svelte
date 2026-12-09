<script lang="ts">
    import { placeReference } from '@tabletop/18xx'
    import { CompanyToken, PlaceText } from '@tabletop/18xx-ui'
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
    const locked = $derived(!session.canChooseAction)
    const companyId = $derived(session.gameState.stationStep?.companyId)
</script>

{#if session.stationChangeKind && companyId}
    {@const name = session.actionCompanyName(companyId)}
    <section
        class="title-panel"
        aria-label={session.stationChangeKind === 'swap' ? 'Swap stations' : 'Move a station'}
    >
        {#if !session.changingStation}
            <span
                >Choose {name}’s station to {session.stationChangeKind === 'swap' ? 'swap' : 'move'} on
                the map.</span
            >
        {:else if session.stationChangeKind === 'swap'}
            <span
                >Choose the station to take for {name}’s in <PlaceText
                    text={placeReference(session.changingStation.position.locationId)}
                />.</span
            >
            <div class="choices">
                {#each session.pickedSwapTargets as target (target.id)}
                    <button
                        class="choice"
                        disabled={locked}
                        onclick={() => void session.swapWith(target)}
                        ><CompanyToken
                            appearance={session.mapView.stations[target.companyId]}
                            size={22}
                        />{session.positionName(target.position)}</button
                    >
                {/each}
            </div>
            <p class="note">
                The other company’s director must agree. A swapped station anchors no route of {name}
                this turn.
            </p>
        {:else}
            <span
                >Choose where {name}’s station in <PlaceText
                    text={placeReference(session.changingStation.position.locationId)}
                /> goes.</span
            >
            <div class="choices">
                {#each session.pickedMoveTargets as position (`${position.nodeId}:${position.slot}`)}
                    <button
                        class="choice"
                        disabled={locked}
                        onclick={() => void session.moveTo(position)}
                        >{session.positionName(position)}</button
                    >
                {/each}
            </div>
            {#if session.agreesToMove}<p class="note">
                    {session.getPlayerName(session.agreesToMove)} must agree.
                </p>{/if}
        {/if}
    </section>
{:else if session.canPassKabinet && companyId}
    {@const name = session.actionCompanyName(companyId)}
    <section class="title-panel" aria-label="Kabinet-Rochussen">
        <span>Play paused for you at {name}’s station step.</span>
        <p class="note">
            Move one of its stations with the Kabinet-Rochussen{session.agreesToMove
                ? `, ${session.getPlayerName(session.agreesToMove)} agreeing`
                : ''}, or pass. Your request ends either way.
        </p>
        <div class="choices">
            {#if session.canMove}
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => session.chooseStationChange('kabinet')}>Move a station</button
                >
            {/if}
            <button class="choice" disabled={locked} onclick={() => void session.passKabinet()}
                >Pass</button
            >
        </div>
    </section>
{:else if session.canSwap || session.canMove}
    <section class="title-panel" aria-label="Other station changes">
        <div class="choices">
            {#if session.canSwap}
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => session.chooseStationChange('swap')}
                    >Swap stations, {session.presentation.money(80)}</button
                >
            {/if}
            {#if session.canMove}
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => session.chooseStationChange('kabinet')}
                    >Move a station with the Kabinet-Rochussen</button
                >
            {/if}
        </div>
    </section>
{/if}
