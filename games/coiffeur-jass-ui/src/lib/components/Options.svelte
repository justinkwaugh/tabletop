<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const gameSession = getGameSession()
</script>

<div class="options" role="group" aria-label="Options">
    <span class="title">Options</span>
    <label title="Each suit from high to low, left to right">
        <input
            type="checkbox"
            checked={gameSession.handHighToLow}
            onchange={(event) => gameSession.setHandHighToLow(event.currentTarget.checked)}
        />
        High → Low
    </label>
    <label title="Leave each won trick on the table until the next card is led">
        <input
            type="checkbox"
            checked={gameSession.keepTricks}
            onchange={(event) => gameSession.setKeepTricks(event.currentTarget.checked)}
        />
        Don’t clear tricks
    </label>
    <div class="style" role="radiogroup" aria-label="Card style">
        <span>Cards</span>
        <label title="Acorns, shields, roses and bells; Ober and Under">
            <input
                type="radio"
                name="coiffeur-jass-card-style"
                checked={gameSession.cardStyle === 'swiss'}
                onchange={() => gameSession.setCardStyle('swiss')}
            />
            Swiss
        </label>
        <label title="Clubs, spades, hearts and diamonds; Queen and Jack">
            <input
                type="radio"
                name="coiffeur-jass-card-style"
                checked={gameSession.cardStyle === 'french'}
                onchange={() => gameSession.setCardStyle('french')}
            />
            French
        </label>
    </div>
    <div class="style" role="radiogroup" aria-label="Scores">
        <span>Scores</span>
        <label title="Chalked as on a Jass slate: a stroke for a stick, a ring for a potato">
            <input
                type="radio"
                name="coiffeur-jass-score-style"
                checked={gameSession.scoreStyle === 'tally'}
                onchange={() => gameSession.setScoreStyle('tally')}
            />
            Sticks &amp; potatoes
        </label>
        <label title="Sticks less potatoes, as a number">
            <input
                type="radio"
                name="coiffeur-jass-score-style"
                checked={gameSession.scoreStyle === 'numbers'}
                onchange={() => gameSession.setScoreStyle('numbers')}
            />
            Numbers
        </label>
    </div>
</div>

<style>
    .options {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px 10px;
        padding: 4px 10px;
        border-radius: 10px;
        background: rgb(10 25 16 / 0.75);
        border: 1px solid rgb(241 231 207 / 0.3);
        color: #f1e7cf;
        font-size: 0.8rem;
    }

    .title {
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.7;
    }

    .style {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    label {
        display: flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
    }
</style>
