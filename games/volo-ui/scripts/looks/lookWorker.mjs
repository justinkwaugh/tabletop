// Renders one look per message for render-looks.mjs, off the main thread.
import { parentPort } from 'node:worker_threads'
import { renderPiece, renderShadow } from './pieceLight.mjs'

parentPort.on('message', ({ color, options }) => {
    const image = color === 'shadow' ? renderShadow(options) : renderPiece(color, options)
    parentPort.postMessage(image, [image.rgba.buffer])
})
