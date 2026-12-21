import { describe } from 'vitest'
import { recordedGameTests } from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

describe('a recorded three-player game', () => {
    recordedGameTests(
        Definition.runtime,
        new URL('../test/fixtures/finished.json', import.meta.url)
    )
})
