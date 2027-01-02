import { tones } from './styles.mjs'

const paths = {
  ready: 'M5 8.1l2 2 4-4.3',
  timeout: 'M8 4.4V8l2.5 1.6',
  failed: 'M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2',
  disconnected: 'M9 4.6l1.5-1.5a2.7 2.7 0 0 1 3.8 3.8l-1.5 1.5M7 11.4l-1.5 1.5a2.7 2.7 0 0 1-3.8-3.8l1.5-1.5M2 2l12 12',
  blocked: 'M3.5 7h9v6.5h-9zM5.2 7V5a2.8 2.8 0 0 1 5.6 0v2M8 9.8v1',
  fallback: 'M1.75 8h12.5M8 1.75C4.3 5 4.3 11 8 14.25C11.7 11 11.7 5 8 1.75Z',
  disabled: 'M5.2 8h5.6',
  queued: 'M5 8h.1M8 8h.1M11 8h.1',
  pending: 'M8 4.5v4M8 11v.1',
  wrench: 'M13.8 4.6a4 4 0 0 1-5.2 4.8l-4.4 4.4a1.5 1.5 0 0 1-2.1-2.1l4.4-4.4a4 4 0 0 1 4.8-5.2L8.8 4.6l2.5 2.5Z',
  chevron: 'M3.5 6l4.5 4.5L12.5 6',
  disable: 'M8 1.5v6M4.2 3.9a5.8 5.8 0 1 0 7.6 0',
  enable: 'M4.5 2.7 13 8l-8.5 5.3Z',
  retry: 'M13.4 6a5.75 5.75 0 1 0 0 4M13.4 2.5V6H10',
  retryAll: 'M2.6 6a5.75 5.75 0 0 1 10.8 0M13.4 2.5V6H10M13.4 10a5.75 5.75 0 0 1-10.8 0M2.6 13.5V10H6',
}

export function createControls(React) {
  const h = React.createElement
  function icon(name, size = name === 'chevron' ? 13 : 15) {
    const circled = ['ready', 'timeout', 'failed', 'disabled', 'queued', 'pending', 'fallback'].includes(name)
    return h('svg', { className: 'icon-' + name, width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true,
      fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round' },
      circled && h('circle', { cx: 8, cy: 8, r: 6.25, fill: 'currentColor', fillOpacity: .08 }),
      h('path', { d: paths[name] }))
  }
  function spinner() {
    // Keep the circular track fixed and move only the stroke along it.
    const circle = { cx: 7, cy: 7, r: 5.75 }
    return h('svg', { className: 'spinner', width: 14, height: 14, viewBox: '0 0 14 14',
      fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true },
      h('circle', { ...circle, opacity: .2 }),
      h('circle', { ...circle, className: 'arc', pathLength: 100, strokeDasharray: '33 67', strokeLinecap: 'round' }))
  }
  // The browser top layer avoids clipping by the scrollable panel. React owns the node.
  function HintText({ target, label, hide }) {
    const ref = React.useRef(null)
    React.useLayoutEffect(() => {
      const tip = ref.current
      const doc = target.ownerDocument
      const page = doc.defaultView
      tip.showPopover()
      const box = target.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const left = box.left + (box.width - width) / 2
      tip.style.left = Math.max(8, Math.min(left, page.innerWidth - width - 8)) + 'px'
      const top = box.top >= height + 14 ? box.top - height - 6 : box.bottom + 6
      tip.style.top = Math.max(8, Math.min(top, page.innerHeight - height - 8)) + 'px'
      const escape = event => { if (event.key === 'Escape') hide() }
      doc.addEventListener('keydown', escape)
      doc.addEventListener('scroll', hide, true)
      page.addEventListener('resize', hide)
      return () => {
        doc.removeEventListener('keydown', escape)
        doc.removeEventListener('scroll', hide, true)
        page.removeEventListener('resize', hide)
      }
    }, [target, label, hide])
    return h('span', { ref, popover: 'manual', role: 'tooltip' }, label)
  }
  function Hint({ activeHint, children, label, onlyWhenClipped }) {
    const [target, show] = React.useState()
    const timer = React.useRef()
    const hide = React.useCallback(() => {
      clearTimeout(timer.current)
      show(undefined)
    }, [])
    function activate({ currentTarget }) {
      activeHint.current?.()
      if (currentTarget.disabled || (onlyWhenClipped && currentTarget.scrollWidth <= currentTarget.clientWidth)) return
      activeHint.current = hide
      timer.current = setTimeout(() => show(currentTarget), 240)
    }
    React.useEffect(() => () => {
      clearTimeout(timer.current)
      if (activeHint.current === hide) activeHint.current = undefined
    }, [activeHint, hide])
    const native = typeof HTMLElement === 'undefined' || !HTMLElement.prototype.showPopover
    const trigger = React.cloneElement(children, {
      title: native ? label : '', 'data-tip': label, 'data-clipped': onlyWhenClipped || undefined,
      onPointerEnter: native ? undefined : activate, onPointerLeave: hide,
      onFocus: native ? undefined : activate, onBlur: hide, onPointerDown: hide,
      onKeyDown: event => { if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') hide() },
    })
    if (!target || children.props.disabled) return trigger
    return h(React.Fragment, null, trigger, h(HintText, { target, label, hide }))
  }
  function IconButton({ glyph, title, children, activeHint, ...props }) {
    return h(Hint, { activeHint, label: title ? children + '\n' + title : children },
      h('button', { type: 'button', 'aria-label': children, 'aria-description': title, ...props },
        props['aria-busy'] ? spinner() : icon(glyph)))
  }
  function dot(state, showSpinner = true) {
    const loading = state === 'starting' && showSpinner
    const color = tones[state] ?? 'var(--muted)'
    return h('span', { className: loading ? 'dot starting' : 'dot', 'aria-hidden': true,
      style: { color, background: loading ? 'transparent' : color } }, loading && spinner())
  }
  return { dot, Hint, icon, IconButton, spinner }
}
