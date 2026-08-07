import { FsIFrameHeightOptions } from '../interfaces/iframe-message';

import { observeHeight } from './observe-height';


/**
 * The measurement engine, as a string of JavaScript to put inside a frame.
 *
 * Only needed when the frame is at an OPAQUE ORIGIN — sandboxed with
 * `allow-scripts` but without `allow-same-origin`, which is the only correct
 * way to run untrusted markup that has to execute. Such a frame cannot be
 * measured from the host at any price: `contentDocument` is null, by design.
 * So the measurement goes to the frame and the answer comes back by
 * `postMessage`, which is the one channel an opaque origin has.
 *
 * The body of the script is `observeHeight` itself, serialised. That is why
 * that function carries its no-imports rule: what runs in the guest is the
 * same text that runs on the host, so the two cannot drift into disagreeing
 * about what a document's height is.
 *
 * The wire format is the legacy `fs-iframe:<json>` string rather than a
 * structured clone, on purpose. A guest is often embedded in a page whose host
 * is running an older build of this package, and the string is what every
 * version has understood. `parseEvent` reads both.
 */
export function getGuestScript(options?: FsIFrameHeightOptions): string {
  return '(' + observeHeight.toString() + ')(document, function(height) {'
    + 'window.parent.postMessage('
    + '"fs-iframe:" + JSON.stringify({ name: "height", value: height }), "*"'
    + ');'
    + '}, ' + JSON.stringify(options || {}) + ');';
}


/** The same script wrapped in a tag, ready to append to a document string. */
export function getGuestScriptTag(options?: FsIFrameHeightOptions): string {
  return '<script>' + getGuestScript(options) + '</script>';
}
