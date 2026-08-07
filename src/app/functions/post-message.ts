import { FsIFrameMessage } from '../interfaces/iframe-message';


/**
 * Report upward from inside a frame.
 *
 * `targetOrigin` defaults to `'*'` because the common case is a frame that
 * does not know, and cannot know, what origin embedded it — and because an
 * opaque origin cannot be named as a target at all. Pass a real origin when
 * the guest does know it: these messages carry layout instructions, and `'*'`
 * hands them to whoever is listening.
 */
export function postMessage(data: FsIFrameMessage, targetOrigin: string = '*'): void {
  if (!window.parent || window.parent === window) {
    return;
  }

  window.parent.postMessage('fs-iframe:' + JSON.stringify(data), targetOrigin);
}
