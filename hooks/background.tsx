// What lies behind the chat, only where the interface leaves a cell blank: a moving background, and while the side panel is folded
// away a small network at the top right.
import type { On } from 'claude-code'

import { drawMini } from './mini'
import { P, S } from './settings'

const FORCE = { zart: 0.5, normal: 0.8, stark: 1.25 }

export function registerBackground(on: On) {
  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const { Box, Client } = $.ui.resolve(e), { columns, rows } = e.props
    const mini = await drawMini($, e)
    if (S.grund === 'aus' && mini === undefined) return next(e)
    return (
      <Box width={columns} height={rows}>
        {S.grund !== 'aus' && <Client key={`grund:${S.grund}`} module="./background-view.tsx" props={{ style: S.grund, columns, rows, colours: P, isMoving: S.bewegung, force: FORCE[S.staerke] ?? FORCE.normal }} width={columns} height={rows} />}
        {mini}
      </Box>
    )
  })
}
