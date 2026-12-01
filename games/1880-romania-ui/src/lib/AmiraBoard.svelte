<script lang="ts">
    import { amiraDeciders, type HydratedStateRomania } from '@tabletop/1880-romania'
    import { CompanyToken, type StationAppearance } from '@tabletop/18xx-ui'
    /**
     * Amira's player board (§XI.3): her three companies in the order drawn, each with the players
     * who build its track and place its stations as the priority deal stands, and when the
     * companies still to come are drawn.
     */
    let {
        state,
        stations,
        companyName,
        playerName
    }: {
        state: HydratedStateRomania
        stations: Readonly<Record<string, StationAppearance>>
        companyName: (companyId: string) => string
        playerName: (playerId: string) => string
    } = $props()

    const Pending = [
        'Drawn as the game begins',
        'Drawn as the stock round the last 2+2-train brings ends',
        'Drawn as the stock round the last 3+3-train brings ends'
    ]

    type Slot =
        | { kind: 'company'; companyId: string; track: string; station: string }
        | { kind: 'pending'; text: string }
        | { kind: 'skipped' }

    const slots = $derived.by((): Slot[] => {
        const amira = state.amira
        if (!amira) return []
        return Pending.map((text, index) => {
            const companyId = amira.companyIds[index]
            if (companyId) {
                const { track, station } = amiraDeciders(state, companyId)
                return {
                    kind: 'company',
                    companyId,
                    track: playerName(track),
                    station: playerName(station)
                }
            }
            return index < amira.draws ? { kind: 'skipped' } : { kind: 'pending', text }
        })
    })
</script>

{#if state.amira}
    <section class="amira" aria-label="Amira">
        <header>
            <h3>Amira</h3>
            <span class="role">Run by the rules</span>
        </header>
        <ol>
            {#each slots as slot, index (index)}
                <li>
                    <span class="number">{index + 1}</span>
                    {#if slot.kind === 'company'}
                        <span class="token" title={companyName(slot.companyId)}
                            ><CompanyToken appearance={stations[slot.companyId]} size={26} /></span
                        >
                        <span class="deciders">
                            <span><span class="label">Track</span> {slot.track}</span>
                            <span><span class="label">Stations</span> {slot.station}</span>
                        </span>
                    {:else if slot.kind === 'pending'}
                        <span class="pending">{slot.text}</span>
                    {:else}
                        <span class="pending">No company was left to draw</span>
                    {/if}
                </li>
            {/each}
        </ol>
        <p class="rules">
            Her companies lease a train each run and always pay out; they pay no terrain or station
            costs and lay one tile a turn, none in the gray phase.
        </p>
    </section>
{/if}

<style>
    .amira {
        margin: 0 2px 8px;
        border: 1px solid var(--rail-border, #d2c5b7);
        border-radius: 8px;
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #514538);
        font-size: 12px;
        overflow: hidden;
    }
    header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 10px;
        border-bottom: 1px solid var(--rail-border, #e3d9cd);
    }
    h3 {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
    }
    .role {
        color: var(--rail-muted, #887664);
        font-size: 11px;
    }
    ol {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
        padding: 8px 10px 0;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 28px;
    }
    .number {
        display: inline-grid;
        place-items: center;
        flex: none;
        width: 18px;
        height: 18px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 50%;
        font-size: 11px;
        font-weight: 700;
    }
    .token {
        display: inline-flex;
        flex: none;
    }
    .deciders {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
    }
    .label {
        color: var(--rail-muted, #887664);
    }
    .pending {
        color: var(--rail-muted, #887664);
        font-style: italic;
    }
    .rules {
        margin: 6px 10px 9px;
        color: var(--rail-muted, #887664);
        line-height: 1.35;
    }
</style>
