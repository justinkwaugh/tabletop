import { describe } from 'vitest'
import { recordedGameTests } from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './index.js'

describe('a recorded four-player game', () => {
    recordedGameTests(
        Definition.runtime,
        new URL('../test/fixtures/finished.json', import.meta.url),
        {
            description: 'ends when the bank breaks, with the recorded final wealth and winner',
            reason: 'Bank broken',
            winners: ['blair']
        }
    )
})
