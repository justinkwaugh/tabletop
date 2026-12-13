<script lang="ts">
    import type { Snippet } from 'svelte'
    import { MachineState } from '@tabletop/great-zimbabwe'
    import { phaseName } from '$lib/utils/phase.js'

    let { round, machineState }: { round: number; machineState: MachineState } = $props()
</script>

{#snippet step(number: number, phase: MachineState, body: Snippet)}
    {@const now = phase === machineState}
    <li class="step" class:now aria-current={now ? 'step' : undefined}>
        <span class="number gz-display">{number}</span>
        <h4>{phaseName(phase)}</h4>
        <div class="text">{@render body()}</div>
    </li>
{/snippet}

{#snippet generosity()}
    <p>
        The plaques stand in VR order, highest first. In that order the kings take turns to give
        cattle, shared out one to a plaque. Each gift must beat the one before. Passing takes the
        last open place in the turn order. At the end everyone takes the cattle on their plaque.
    </p>
{/snippet}

{#snippet culture()}
    <p>In turn order, each player may:</p>
    <ul>
        <li>Take one card: a god or a specialist.</li>
        <li>Use each of their specialists once, at any point in the turn.</li>
        <li>Do one of these.</li>
    </ul>
    <h5>Build a monument</h5>
    <h5>Place craftsmen</h5>
    <ul>
        <li>Take the technology if you lack it.</li>
        <li>Each needs a resource in range that no other craftsman of its kind uses.</li>
        <li>Each scores 1 to 3 victory points.</li>
        <li>Afterwards, set or raise prices.</li>
    </ul>
    <h5>Raise monuments</h5>
    <ul>
        <li>Each monument rises once a turn.</li>
        <li>A ritual takes 1 to 4 goods of different kinds, one for each level it has.</li>
        <li>Every building reaches 3 squares. Water squares that touch count as one.</li>
        <li>
            A monument can be a hub to reach a craftsman, for 1 cattle each time. Hubs never reach
            resources.
        </li>
        <li>A used resource is marked until the round ends.</li>
    </ul>
{/snippet}

{#snippet revenues()}
    <p>
        Each player takes cattle equal to the level of their tallest monument, plus the cattle paid
        onto their cards.
    </p>
{/snippet}

{#snippet mythologies()}
    <p>
        Anyone whose victory points have reached their VR wins, the one furthest past it if there
        are several. If nobody has, the used markers come off and the next round begins.
    </p>
{/snippet}

<section class="round" aria-labelledby="gz-aid-round">
    <h3 id="gz-aid-round" class="gz-display">{round > 0 ? `Round ${round}` : 'The round'}</h3>
    <ol>
        {@render step(1, MachineState.Generosity, generosity)}
        {@render step(2, MachineState.ReligionAndCulture, culture)}
        {@render step(3, MachineState.Revenues, revenues)}
        {@render step(4, MachineState.Mythologies, mythologies)}
    </ol>
</section>

<style>
    .round {
        padding: 10px 12px 6px;
        border: 2px solid #5d4535;
        border-radius: 8px;
        background: #2a1f19;
    }
    h3 {
        margin: 0 0 2px;
        font-size: 24px;
        font-weight: 700;
        color: var(--gz-ochre);
    }
    ol {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .step {
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr);
        column-gap: 10px;
        align-items: center;
        padding: 6px 8px;
        border-radius: 8px;
    }
    .step.now {
        background: #3b2b22;
    }
    .number {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border: 2px solid #5d4535;
        border-radius: 50%;
        font-size: 17px;
        font-weight: 700;
        line-height: 1;
        color: var(--gz-bone-dim);
    }
    .now .number {
        border-color: var(--gz-ochre);
        background: var(--gz-ochre);
        color: var(--gz-ochre-ink);
    }
    h4 {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        color: var(--gz-bone);
    }
    .text {
        grid-column: 2;
        margin-top: 4px;
        font-size: 14px;
        line-height: 1.4;
        color: var(--gz-bone-dim);
    }
    p {
        margin: 0;
    }
    ul {
        margin: 2px 0 0;
        padding-left: 20px;
        list-style: disc;
    }
    h5 {
        margin: 6px 0 0;
        font-size: 14px;
        font-weight: 700;
        color: var(--gz-bone);
    }
    @media (max-width: 639px) {
        .round {
            padding: 8px 6px 4px;
        }
        .text {
            grid-column: 1 / -1;
        }
    }
</style>
