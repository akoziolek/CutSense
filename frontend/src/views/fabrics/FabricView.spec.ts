import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, type PropType } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { ApiError, api } from '@/api/client'
import i18n from '@/i18n'
import type { MetaItem } from '@/types/details'
import type { NameTag } from '@/types/common'
import { localizedText } from '@/utils/localizedText'
import type { Point2D } from '@/types/geometry'
import FabricView from './FabricView.vue'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: {} }),
}))

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>()
  return { ...actual, api: vi.fn() }
})

const apiMock = vi.mocked(api)

const PageHeaderStub = defineComponent({
  props: { title: { type: String, default: '' } },
  setup(props) {
    return () => h('h1', props.title)
  },
})

const ImagePreviewStub = defineComponent({
  props: {
    src: String,
    alt: String,
    shapes: { type: Array as PropType<Point2D[][]>, default: () => [] },
  },
  setup(props) {
    return () =>
      h('img', {
        src: props.src,
        alt: props.alt,
        'data-shapes': JSON.stringify(props.shapes),
      })
  },
})

const DetailsCardStub = defineComponent({
  props: {
    description: String,
    tags: { type: Array as PropType<NameTag[]>, default: () => [] },
    metaItems: { type: Array as PropType<MetaItem[]>, default: () => [] },
  },
  setup(props) {
    return () =>
      h('section', [
        props.description ? h('p', props.description) : null,
        ...props.tags.map((tag) =>
          h('span', { key: tag.id }, localizedText(tag.name, i18n.global.locale.value)),
        ),
        ...props.metaItems.map((item) => h('p', `${item.label}: ${item.value}`)),
      ])
  },
})

const ErrorStateStub = defineComponent({
  props: { title: String, message: String, retryLabel: String, backLabel: String, backTo: String },
  emits: ['retry'],
  setup(props) {
    return () => h('section', [h('h2', props.title), h('p', props.message)])
  },
})

const ButtonStub = defineComponent({
  setup(_, { slots }) {
    return () => h('button', slots.default?.())
  },
})

const RouterLinkStub = defineComponent({
  props: { to: { type: [String, Object], required: true } },
  setup(props, { slots }) {
    return () =>
      h('a', { href: typeof props.to === 'string' ? props.to : undefined }, slots.default?.())
  },
})

const SkeletonStub = defineComponent({
  setup() {
    return () => h('div', { 'data-testid': 'skeleton' })
  },
})

const GridLayoutStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.())
  },
})

const EmptyStub = defineComponent({
  setup() {
    return () => h('div')
  },
})

const mountView = (id = 'fabric-1') => {
  i18n.global.locale.value = 'en'
  return mount(FabricView, {
    props: { id },
    global: {
      plugins: [createPinia(), i18n],
      stubs: {
        GridLayout: GridLayoutStub,
        PageHeader: PageHeaderStub,
        ImagePreview: ImagePreviewStub,
        DetailsCard: DetailsCardStub,
        DetailsActions: EmptyStub,
        FavouriteButton: EmptyStub,
        DeleteDialogs: EmptyStub,
        ErrorState: ErrorStateStub,
        Button: ButtonStub,
        RouterLink: RouterLinkStub,
        Skeleton: SkeletonStub,
      },
    },
  })
}

const fabric = {
  id: 1,
  name: 'Linen',
  description: 'Natural linen fabric',
  pictureUrl: 'https://example.com/linen.jpg',
  tags: [
    { id: 1, name: 'linen' },
    { id: 2, name: 'natural' },
  ],
  createdAt: '2025-02-03T00:00:00.000Z',
  areaMm2: 12_500_000,
  shapes: [
    [
      { x: 100, y: 400 },
      { x: 500, y: 400 },
      { x: 500, y: 200 },
      { x: 100, y: 200 },
    ],
  ],
  imageWidthMm: 1000,
  imageHeightMm: 800,
  grainline: 90,
}

afterEach(() => {
  apiMock.mockReset()
  vi.useRealTimers()
})

describe('FabricView', () => {
  it('loads and displays the fabric details', async () => {
    apiMock.mockResolvedValue(fabric)

    const wrapper = mountView('fabric/one')
    await flushPromises()

    expect(apiMock).toHaveBeenCalledWith('/fabrics/fabric%2Fone')
    expect(wrapper.get('h1').text()).toBe('Linen')
    expect(wrapper.get('img').attributes()).toMatchObject({
      src: fabric.pictureUrl,
      alt: fabric.name,
    })
    expect(JSON.parse(wrapper.get('img').attributes('data-shapes') ?? '[]')).toEqual([
      [
        { pctX: 10, pctY: 50 },
        { pctX: 50, pctY: 50 },
        { pctX: 50, pctY: 75 },
        { pctX: 10, pctY: 75 },
      ],
    ])
    expect(wrapper.findComponent(DetailsCardStub).props('tags')).toEqual(fabric.tags)
    expect(wrapper.text()).toContain(fabric.description)
    expect(wrapper.text()).toContain('linen')
    expect(wrapper.text()).toContain('natural')
    expect(wrapper.text()).toContain(
      `Added: ${new Date(fabric.createdAt).toLocaleDateString()}`,
    )
    expect(wrapper.text()).toContain('Area: 12.50 m²')
  })

  it('shows a placeholder when the fabric has no image', async () => {
    apiMock.mockResolvedValue({ ...fabric, pictureUrl: undefined })

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('No fabric image available')
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('shows a skeleton when loading takes longer than the delay', async () => {
    let resolveFetch!: (value: typeof fabric) => void
    apiMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve as (value: typeof fabric) => void
      }),
    )
    vi.useFakeTimers()

    const wrapper = mountView()
    await vi.advanceTimersByTimeAsync(150)
    await flushPromises()

    expect(wrapper.find('[data-testid="skeleton"]').exists()).toBe(true)

    resolveFetch(fabric)
    await flushPromises()

    expect(wrapper.find('[data-testid="skeleton"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toBe('Linen')
  })

  it('shows the API error and retries the request', async () => {
    apiMock
      .mockRejectedValueOnce(
        new ApiError(404, {
          statusCode: 404,
          errorCode: 'NOT_FOUND',
          message: 'Fabric not found',
        }),
      )
      .mockResolvedValueOnce(fabric)

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Unable to load fabric')
    expect(wrapper.text()).toContain('Fabric not found')
    const errorState = wrapper.findComponent(ErrorStateStub)
    expect(errorState.props('backTo')).toBe('/fabrics')
    expect(errorState.props('retryLabel')).toBe('Try again')

    errorState.vm.$emit('retry')
    await flushPromises()

    expect(apiMock).toHaveBeenCalledTimes(2)
    expect(wrapper.get('h1').text()).toBe('Linen')
  })

  it('does not display an outdated response after the ID changes', async () => {
    let resolveFirstFetch!: (value: typeof fabric) => void
    apiMock
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirstFetch = resolve as (value: typeof fabric) => void
        }),
      )
      .mockResolvedValueOnce({ ...fabric, id: 2, name: 'Cotton' })

    const wrapper = mountView('first')
    await wrapper.setProps({ id: 'second' })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Cotton')

    resolveFirstFetch({ ...fabric, name: 'Outdated fabric' })
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Cotton')
    expect(apiMock).toHaveBeenNthCalledWith(1, '/fabrics/first')
    expect(apiMock).toHaveBeenNthCalledWith(2, '/fabrics/second')
  })
})
