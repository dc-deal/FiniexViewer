import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, reactive } from 'vue'
import RunWindowBar from '@/components/runs/RunWindowBar.vue'
import { provideRunWindow, type RunWindowChannel } from '@/composables/use_run_window'

/** A window as the run window store would hold it: February of a run of ninety-four scenarios, twenty-two in it. */
function channel(fields: Partial<RunWindowChannel> = {}): RunWindowChannel {
  return reactive({
    applies: true,
    window: { from: Date.UTC(2026, 1, 2), to: Date.UTC(2026, 2, 1) },
    inWindow: Array.from({ length: 22 }, (_, index) => `day_${index}`),
    scenarios: Array.from({ length: 94 }, (_, index) => ({ name: `day_${index}` })),
    presets: ['quarter', 'month', 'week'],
    preset: 'month',
    name: 'Feb 2026',
    set: vi.fn(),
    step: vi.fn(),
    canStep: (direction: -1 | 1) => direction > 0,
    choose: vi.fn(),
    clear: vi.fn(),
    ...fields,
  }) as RunWindowChannel
}

function mountWith(runWindow: RunWindowChannel) {
  const Host = defineComponent({
    setup() {
      provideRunWindow(runWindow)
      return () => h(RunWindowBar)
    },
  })
  return mount(Host)
}

describe('RunWindowBar', () => {
  /** A run of six scenarios reads as a whole: no bar, and no room taken for one. */
  it('draws nothing where no window applies', () => {
    expect(mountWith(channel({ applies: false })).find('.run-window').exists()).toBe(false)
  })

  it('names the window and how many of the run it holds', () => {
    const wrapper = mountWith(channel())
    expect(wrapper.find('.run-window').attributes('data-window')).toBe('set')
    expect(wrapper.find('.run-window-name').text()).toBe('Feb 2026')
    expect(wrapper.find('.run-window-count').text()).toBe('22 of 94 in the window')
    // the words a narrow bar gives up first, and the × wrapping with the count it ends
    expect(wrapper.find('.run-window-tail').text()).toBe('in the window')
    expect(wrapper.find('.run-window-end [data-action="window-whole"]').exists()).toBe(true)
    expect(wrapper.find('[data-preset="month"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-preset="week"]').attributes('aria-pressed')).toBeUndefined()
  })

  /** At the run's start the way back is shut, and says so by being disabled rather than by doing nothing. */
  it('steps either way where it can, and shuts the way at the run\'s edge', async () => {
    const runWindow = channel()
    const wrapper = mountWith(runWindow)
    expect(wrapper.find('[data-action="window-back"]').attributes('disabled')).toBeDefined()

    await wrapper.find('[data-action="window-forward"]').trigger('click')
    expect(runWindow.step).toHaveBeenCalledWith(1)
  })

  it('chooses a preset, and returns to the whole run', async () => {
    const runWindow = channel()
    const wrapper = mountWith(runWindow)
    await wrapper.find('[data-preset="week"]').trigger('click')
    expect(runWindow.choose).toHaveBeenCalledWith('week')

    await wrapper.find('[data-action="window-whole"]').trigger('click')
    expect(runWindow.clear).toHaveBeenCalled()
  })

  /** With the whole run on show there is nothing to step or close: the presets bring a window back. */
  it('offers only the presets while the whole run is on show', () => {
    const wrapper = mountWith(channel({ window: null, inWindow: null, preset: null, name: '' }))
    expect(wrapper.find('.run-window').attributes('data-window')).toBe('whole')
    expect(wrapper.find('[data-action="window-back"]').exists()).toBe(false)
    expect(wrapper.find('[data-action="window-whole"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-preset]').length).toBeGreaterThan(0)
    expect(wrapper.find('.run-window-count').text()).toBe('the whole run · 94')
  })
})
