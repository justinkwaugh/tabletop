<script lang="ts">
    import { MachineState, Role } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BoxOffice from './BoxOffice.svelte'
    import Chart from './Chart.svelte'
    import EndDesk from './EndDesk.svelte'
    import MainKey from './MainKey.svelte'
    import PackDesk from './PackDesk.svelte'
    import Rack from './Rack.svelte'
    import ReleaseDesk from './ReleaseDesk.svelte'
    import Reviewer from './Reviewer.svelte'
    import RodSupply from './RodSupply.svelte'
    import Schedule from './Schedule.svelte'
    import TilesDesk from './TilesDesk.svelte'
    import WaitDesk from './WaitDesk.svelte'
    import Ticket from '../ui/Ticket.svelte'

    let { isSideFolded }: { isSideFolded: boolean } = $props()

    const session = getGameSession()
    const player = $derived(
        session.me ??
            session.gameState.players.find(
                ({ playerId }) => playerId === session.gameState.turnManager.currentTurn()?.playerId
            )
    )
    const showsBoxOffice = $derived(session.layout.compact || isSideFolded)
    const charts = $derived((session.networking || session.producing) && !session.packing)
    const showsWeek = $derived(!charts)
    const hasKey = $derived(session.acting && session.machineState !== MachineState.MovingShip)
</script>

<section
    class="desk"
    class:rows={session.layout.compact}
    class:sideways={session.layout.sideways}
    aria-label="Your desk"
>
    <div class="now">
        {#if session.over && !session.isViewingHistory}<EndDesk />
        {:else if session.packing}<PackDesk />
        {:else if session.choosesMovies}<ReleaseDesk />
        {:else if charts}<Chart />
        {:else if session.laying}<TilesDesk />
        {:else}<WaitDesk />{/if}
    </div>
    <div class="own">
        {#if player && showsWeek}
            <Schedule
                {player}
                own={player === session.me}
                thrown={player === session.me ? session.thrown : {}}
                day={session.layout.small
                    ? 37
                    : session.layout.compact
                      ? 43
                      : session.layout.tight
                        ? 60
                        : 72}
                onTable
                named={!session.layout.sideways}
            />
        {/if}
        <div class="money" class:line={!showsWeek}>
            {#if session.layout.compact && session.producing && !session.packing && session.hasRole(Role.Reviewer)}<Reviewer
                    row
                />
            {:else}
                {#if session.layout.compact && session.networking}
                    {#if session.tilesToLay > 0}<Rack
                            tiles={session.held}
                            size={session.layout.small ? 33 : 38}
                        />{:else}<RodSupply size="bare" />{/if}
                {/if}
                {#if showsBoxOffice}<BoxOffice brief />{/if}
            {/if}
            {#if player && !(session.layout.compact && session.acting)}<Ticket
                    profit={player.score}
                    size={session.layout.compact ? 'small' : 'large'}
                />{/if}
            {#if hasKey}<MainKey />{/if}
        </div>
    </div>
</section>

<style>
    .desk {
        container: desk / inline-size;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        flex: none;
        align-items: center;
        gap: 16px;
        width: 100%;
        min-height: 178px;
        padding: 9px 14px;
        border-radius: 7px 7px 0 0;
        color: var(--cn-ink);
        background: var(--cn-table);
    }

    .own {
        display: flex;
        gap: 16px;
        align-items: center;
    }

    .own > :global(.schedule) {
        rotate: -0.7deg;
    }

    .money {
        display: grid;
        gap: 9px;
        width: 156px;
    }

    .rows .own > :global(.schedule) {
        rotate: none;
    }

    .rows {
        border-radius: 0;
        flex: 0 1 auto;
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr) auto;
        gap: 6px;
        min-height: 0;
        padding: 7px 10px;
    }

    .rows .now {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-content: safe center;
        min-height: min(94px, 100%);
        max-height: 100%;
        overflow: hidden auto;
        scrollbar-width: none;
    }

    .rows .own {
        width: 100%;
        max-width: 600px;
        margin-inline: auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .rows .money {
        flex: 1;
        grid-template-columns: minmax(0, 1fr);
        gap: 9px;
        justify-items: center;
        width: auto;
    }

    .rows .line {
        display: flex;
        gap: 10px;
        align-items: end;
    }

    .rows .line > :global(.cn-key) {
        flex: none;
        width: 31%;
        max-width: 200px;
        min-height: 46px;
    }

    .rows .line > :global(.rack) {
        padding-block: 1px;
    }

    .rows .line > :global(.brief) {
        flex: 1;
        align-self: center;
    }

    .sideways {
        flex: 1;
        gap: 6px;
        padding: 6px 10px 7px;
    }

    .sideways .now {
        min-height: 0;
    }
</style>
