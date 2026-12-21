// Must load before `@quiltt/react-native`: the REST helper captures `fetch` when it is evaluated.
import '@/e2e/providerTokenFetchInterceptor'

import { ConnectorSessionHarness } from '@/components/ConnectorSessionHarness'

export default function ConnectorSessionE2EScreen() {
  return <ConnectorSessionHarness />
}
