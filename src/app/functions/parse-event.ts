import { isString } from 'lodash-es';

import { FsIFrameMessage } from '../interfaces/iframe-message';


const EMPTY: FsIFrameMessage = { name: null, value: null };


/**
 * Read a message that may have come from any frame on the page.
 *
 * Both shapes are accepted: the legacy `fs-iframe:<json>` string that guests
 * have always sent, and a plain structured-clone object for callers that would
 * rather not serialise. Anything else returns an empty message rather than
 * throwing — `window.message` is a shared bus, and most of the traffic on it
 * belongs to somebody else.
 *
 * NOTE: this says nothing about WHO sent the message. Deciding that a message
 * came from the frame you actually own is the caller's job, and it is not
 * optional — see `FsIFrameDirective`.
 */
export function parseEvent(event: MessageEvent): FsIFrameMessage {
  const data = event?.data;

  if (!data) {
    return EMPTY;
  }

  if (isString(data)) {
    const matches = data.match(/^fs-iframe:(.*)$/s);

    if (matches) {
      try {
        return JSON.parse(matches[1]);
      } catch (e) {
        return EMPTY;
      }
    }

    return EMPTY;
  }

  if (typeof data === 'object' && isString(data.name)) {
    return { name: data.name, value: data.value };
  }

  return EMPTY;
}
