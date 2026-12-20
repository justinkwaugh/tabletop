<script lang="ts">
    import { milestoneDefinition, type MilestoneGain } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import { milestoneEffect, milestoneFill } from '$lib/utils/milestoneNews.js'

    let { reached, named = false }: { reached: MilestoneGain; named?: boolean } = $props()

    const session = getGameSession()
    const milestone = $derived(milestoneDefinition(reached.milestone))
</script>

<span class="milestone">
    <img
        src={MILESTONE_ART[reached.milestone]}
        style:background={milestoneFill(reached.milestone)}
        alt=""
        draggable="false"
    />
    <span>
        <b>{named ? session.nameOf(reached.playerId) : 'Milestone'}: {milestone.name}</b>
        <span class="effect"
            >{milestoneEffect(reached.milestone, reached.playerId === session.myPlayerId)}</span
        >
    </span>
</span>

<style>
    .milestone {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 3px 0;
        padding: 3px 7px 3px 3px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 6px;
        background: var(--fc-mustard);
        color: var(--fc-ink);
        font-size: 12.5px;
        line-height: 1.2;
        text-align: left;
    }
    img {
        width: 38px;
        flex-shrink: 0;
        border: 1.2px solid var(--fc-ink);
        border-radius: 3px;
    }
    .effect {
        display: block;
    }
</style>
