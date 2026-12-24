import type { Register } from 'claude-code'

import { registerActivity } from './activity'
import { drawAsk, registerAsk, startAsk } from './ask'
import { registerBackground } from './background'
import { drawBar, registerBar, startBar } from './bar'
import { registerBrain } from './brain'
import { startChats } from './chats'
import { registerConnectors, startConnectors } from './connectors'
import { registerFiles } from './files'
import { registerLook } from './look'
import { registerPanel } from './panel'
import { dropFocus, readFocus, setFocus } from './pill'
import { loadSettings } from './settings'
import { registerTyped } from './typed'

export const register: Register = on => {
  // A plugin hears an event without a matcher only once, so every part starts from here.
  on('session.start', async ($, e, next) => {
    if (e.surface === 'terminal') {
      await loadSettings($).catch(() => {})
      startChats($)
      startConnectors($)
      // One part that cannot start must not take the others with it.
      await Promise.allSettled([startAsk($), startBar($)])
    }
    return next(e)
  })
  // One row, two uses: Claude's question while there is one, else the bar.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.hasSurvey) return next(e)
    await readFocus($)
    if (!e.props.isFocused) dropFocus('AbovePrompt')
    return (await drawAsk($, e)) ?? (await drawBar($, e))
  })
  on('ui.focus', { component: 'AbovePrompt' }, async ($, e, next) => { await setFocus($, 'AbovePrompt', e.element ?? ''); return next(e) })

  registerActivity(on)
  registerPanel(on)
  registerConnectors(on)
  registerAsk(on)
  registerBar(on)
  registerFiles(on)
  registerBrain(on)
  registerLook(on)
  registerTyped(on)
  registerBackground(on)
}
