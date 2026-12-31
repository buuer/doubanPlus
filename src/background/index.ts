import { getRuntimeId, onMessage } from '../shared/browser'
import { isFetchTextRequest } from '../shared/messages'
import { handleFetchText } from './fetch-handler'

onMessage((message, sender) => {
  const runtimeId = getRuntimeId()
  if (runtimeId && sender.id && sender.id !== runtimeId) {
    return undefined
  }

  if (isFetchTextRequest(message)) {
    return handleFetchText(message.url)
  }

  return undefined
})
