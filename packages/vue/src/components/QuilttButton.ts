/**
 * QuilttButton - Button component that opens Quiltt Connector modal
 *
 * Wraps a button (or custom element) that opens the Quiltt Connector
 * in a modal overlay when clicked.
 *
 * When connectionId changes, the button will automatically update the existing
 * connector instance with the new connection details. If you need to force a
 * complete remount instead, set forceRemountOnConnectionChange to true.
 *
 * @example
 * ```vue
 * <QuilttButton
 *   :connector-id="connectorId"
 *   @exit-success="handleSuccess"
 * >
 *   Add Bank Account
 * </QuilttButton>
 * ```
 */

import { computed, defineComponent, getCurrentInstance, h, type PropType } from 'vue'

import type { ConnectorSDKCallbackMetadata, ConnectorSDKEventType } from '@quiltt/core'

import { useQuilttConnector } from '../composables/useQuilttConnector'

export const QuilttButton = defineComponent({
  name: 'QuilttButton',

  props: {
    /** Quiltt Connector ID */
    connectorId: {
      type: String,
      required: true,
    },
    /** Existing connection ID for reconnection */
    connectionId: {
      type: String as PropType<string | undefined>,
      default: undefined,
    },
    /** Pre-select a specific institution */
    institution: {
      type: String as PropType<string | undefined>,
      default: undefined,
    },
    /**
     * The theme mode for the Connector UI.
     * - 'light': Force light theme
     * - 'dark': Force dark theme
     * - 'auto': Follow device/system preference
     *
     * When omitted, the Connector uses the Dashboard default, falling back to 'light'.
     */
    themeMode: {
      type: String as PropType<'light' | 'dark' | 'auto' | undefined>,
      default: undefined,
    },
    /** Deep link URL for OAuth callbacks (mobile apps) */
    appLauncherUrl: {
      type: String as PropType<string | undefined>,
      default: undefined,
    },
    /**
     * The nonce for the script tag that loads the Connector SDK, for pages with a
     * nonce-based Content Security Policy.
     */
    nonce: {
      type: String as PropType<string | undefined>,
      default: undefined,
    },
    /** Render as a different element */
    as: {
      type: String,
      default: 'button',
    },
    /**
     * Forces complete remount when connectionId changes.
     * Useful as a fallback for ensuring clean state.
     * @default false
     */
    forceRemountOnConnectionChange: {
      type: Boolean,
      default: false,
    },
  },

  emits: {
    /** Connector loaded */
    load: (_metadata: ConnectorSDKCallbackMetadata) => true,
    /** Connector opened */
    open: (_metadata: ConnectorSDKCallbackMetadata) => true,
    /** Connection successful */
    'exit-success': (_metadata: ConnectorSDKCallbackMetadata) => true,
    /** User cancelled */
    'exit-abort': (_metadata: ConnectorSDKCallbackMetadata) => true,
    /** Error occurred */
    'exit-error': (_metadata: ConnectorSDKCallbackMetadata) => true,
    /** Connector exited (any reason) */
    exit: (_type: ConnectorSDKEventType, _metadata: ConnectorSDKCallbackMetadata) => true,
    /** Any connector event */
    event: (_type: ConnectorSDKEventType, _metadata: ConnectorSDKCallbackMetadata) => true,
  },

  setup(props, { emit, slots }) {
    // Only register SDK callbacks for events the parent is actually listening to,
    // mirroring React's behavior. The SDK's per-event handlers are setters (last
    // registration wins), so unconditionally registering emit wrappers would
    // overwrite callbacks from sibling components (e.g. TestCustomButton).
    const vProps = getCurrentInstance()?.vnode.props

    const { open } = useQuilttConnector(() => props.connectorId, {
      connectionId: () => props.connectionId,
      institution: () => props.institution,
      themeMode: () => props.themeMode,
      appLauncherUrl: () => props.appLauncherUrl,
      nonce: props.nonce,
      onEvent: vProps?.onEvent
        ? (type: ConnectorSDKEventType, metadata: ConnectorSDKCallbackMetadata) =>
            emit('event', type, metadata)
        : undefined,
      onOpen: vProps?.onOpen
        ? (metadata: ConnectorSDKCallbackMetadata) => emit('open', metadata)
        : undefined,
      onLoad: vProps?.onLoad
        ? (metadata: ConnectorSDKCallbackMetadata) => emit('load', metadata)
        : undefined,
      onExit: vProps?.onExit
        ? (type: ConnectorSDKEventType, metadata: ConnectorSDKCallbackMetadata) =>
            emit('exit', type, metadata)
        : undefined,
      onExitSuccess: vProps?.onExitSuccess
        ? (metadata: ConnectorSDKCallbackMetadata) => emit('exit-success', metadata)
        : undefined,
      onExitAbort: vProps?.onExitAbort
        ? (metadata: ConnectorSDKCallbackMetadata) => emit('exit-abort', metadata)
        : undefined,
      onExitError: vProps?.onExitError
        ? (metadata: ConnectorSDKCallbackMetadata) => emit('exit-error', metadata)
        : undefined,
    })

    const handleClick = (event: MouseEvent) => {
      // Call the user's onClick handler if provided
      const userOnClick = vProps?.onClick
      if (userOnClick) {
        userOnClick(event)
      }

      // Only open if event wasn't prevented
      if (!event.defaultPrevented) {
        open()
      }
    }

    // Generate key for forced remounting if enabled, but respect user-provided key
    const componentKey = computed(() => {
      if (!props.forceRemountOnConnectionChange) {
        return undefined
      }
      return `${props.connectorId}-${props.connectionId || 'no-connection'}`
    })

    return () =>
      h(
        props.as,
        {
          key: componentKey.value,
          class: 'quiltt-button',
          onClick: handleClick,
          'quiltt-connection': props.connectionId,
          'quiltt-theme-mode': props.themeMode,
          'quiltt-app-launcher-url': props.appLauncherUrl,
        },
        slots.default?.()
      )
  },
})
