/**
 * Watches a document and reports its content height whenever it changes.
 *
 * ---------------------------------------------------------------------------
 * THIS FUNCTION MUST STAY SELF-CONTAINED. Do not import anything into it, do
 * not reference module scope, and do not call a helper declared outside it.
 * ---------------------------------------------------------------------------
 *
 * It is used two ways, and that is the whole point of the constraint:
 *
 *  1. From the HOST, against `iframe.contentDocument`, when the frame is
 *     same-origin. Nothing is injected and the guest needs no cooperation at
 *     all — which matters because the guest may have scripting disabled.
 *
 *  2. From INSIDE an opaque-origin guest, serialised through
 *     `Function.prototype.toString()` by `getGuestScript()` and injected as a
 *     `<script>`. A sandboxed frame cannot be measured from outside, so the
 *     measurement has to travel to it.
 *
 * Serialising the function is what forces the rule above: a reference to an
 * import or a sibling helper resolves in the bundle, not in the guest, so it
 * would throw a ReferenceError the moment it ran in the frame. Written this
 * way, host and guest measure identically by construction rather than by two
 * implementations that agree today.
 *
 * Deliberately conservative syntax (`var`, `function`, no spread, no optional
 * chaining, no template literals): the serialised text runs in whatever engine
 * the guest document has, without our polyfills or our tslib helpers.
 *
 * @param doc      the document to measure — the guest's own, or a same-origin
 *                 `contentDocument` reached from the host
 * @param report   called with a new height, only when it actually changed
 * @param options  `{ method, minHeight, maxHeight }`, all optional
 * @returns        a function that disconnects every observer and listener
 */
export function observeHeight(
  doc: Document,
  report: (height: number) => void,
  options?: { method?: string; minHeight?: number; maxHeight?: number },
): () => void {
  var settings = options || {};
  var method = settings.method || 'lowestElement';
  var minHeight = settings.minHeight || 0;
  var maxHeight = settings.maxHeight || 0;

  var win = doc.defaultView;

  if (!win) {
    return function () { /* nothing was ever attached */ };
  }

  var last = -1;
  var raf = 0;
  var timer = 0;
  var pending = false;
  var stopped = false;
  var cleanups = [];

  function number(value) {
    var parsed = parseFloat(value);

    return isNaN(parsed) ? 0 : parsed;
  }

  /**
   * The bottom edge of the lowest thing on the page.
   *
   * The default, for two reasons. It is measured from rects, so it does not
   * depend on the frame's own viewport — `documentElement.scrollHeight` is
   * never less than that viewport, which in an auto-sized frame is whatever it
   * last reported, so it ratchets upward and never comes back down. And it
   * counts a trailing bottom margin that `body.offsetHeight` loses when the
   * margin collapses through a body with no padding or border.
   *
   * Only body's own children are walked, not every node in the document. A
   * full `querySelectorAll('*')` would catch an absolutely positioned
   * descendant that overflows its parent, at the cost of a forced layout over
   * every node on every mutation — which is exactly the work this engine
   * exists to avoid doing on a timer. `Max` is there for that case.
   *
   * `fixed` children are skipped: they are out of flow against the viewport
   * and contribute no document height, but their rects sit wherever the frame
   * happens to be scrolled, so counting them reports a height that grows every
   * time the user scrolls.
   */
  function lowestElement(body, root, bodyStyle) {
    var children = body.children;

    // A body holding only text has no child rects to measure. Nothing to walk
    // is not the same as nothing to show.
    if (!children || !children.length) {
      return body.scrollHeight;
    }

    // Rects are viewport-relative; the scroll offset puts them back into
    // document coordinates. Normally zero in a frame that is being auto-sized,
    // but not while it is still catching up to its content.
    var scrolled = win.pageYOffset || root.scrollTop || 0;
    var bottom = 0;

    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      var style = win.getComputedStyle(child);

      if (style.display === 'none' || style.position === 'fixed') {
        continue;
      }

      var edge = child.getBoundingClientRect().bottom
        + scrolled
        + number(style.marginBottom);

      if (edge > bottom) {
        bottom = edge;
      }
    }

    return bottom
      + number(bodyStyle.paddingBottom)
      + number(bodyStyle.borderBottomWidth)
      + number(bodyStyle.marginBottom);
  }

  /**
   * The default: the lowest element, floored by the body's own scroll height.
   *
   * The walk alone UNDER-reports, by exactly the height of any bottom margin
   * that collapses out of a child's border box. `getBoundingClientRect()`
   * returns border boxes, and a collapsed margin is outside one — it belongs
   * to an ancestor's flow — so a descendant's `margin-bottom` escaping through
   * a parent with no padding or border is real document height that the walk
   * cannot see. Under-reporting by even a few pixels is the one failure that
   * is immediately visible: the frame is a hair too short and the guest grows
   * a scrollbar.
   *
   * `body.scrollHeight` sees that margin, and unlike the root's scroll height
   * it is not floored at the viewport, so it shrinks correctly. Taking the
   * larger of the two keeps what each one is good for: the walk still wins
   * where a trailing margin collapses out of BODY itself, which is the case
   * `body.scrollHeight` misses.
   */
  function contentHeight(body, root, bodyStyle) {
    return Math.max(lowestElement(body, root, bodyStyle), body.scrollHeight);
  }

  function measure() {
    var body = doc.body;
    var root = doc.documentElement;

    if (!body || !root) {
      return 0;
    }

    var bodyStyle = win.getComputedStyle(body);
    var margins = number(bodyStyle.marginTop) + number(bodyStyle.marginBottom);

    var bodyOffset = body.offsetHeight + margins;
    var bodyScroll = body.scrollHeight;
    var rootOffset = root.offsetHeight;
    var rootScroll = root.scrollHeight;

    if (method === 'bodyOffset') {
      return bodyOffset;
    }

    if (method === 'bodyScroll') {
      return bodyScroll;
    }

    if (method === 'documentElementOffset') {
      return rootOffset;
    }

    if (method === 'documentElementScroll') {
      return rootScroll;
    }

    if (method === 'max') {
      return Math.max(
        bodyOffset,
        bodyScroll,
        rootOffset,
        rootScroll,
        lowestElement(body, root, bodyStyle),
      );
    }

    return contentHeight(body, root, bodyStyle);
  }

  function flush() {
    if (stopped) {
      return;
    }

    // A document with no width has not been laid out, and its height is not a
    // number worth having: text wrapping at zero width reports wildly tall,
    // and whatever is reported becomes the size the frame is given.
    //
    // A frame is routinely zero-width for a moment — inside a tab that has not
    // been shown, a panel mid-expand, an element still being attached. Skipped
    // rather than clamped, and `last` is deliberately NOT set, so the real
    // measurement is not later dismissed as a duplicate.
    if (!doc.documentElement || !doc.documentElement.clientWidth) {
      return;
    }

    var height = Math.ceil(measure());

    if (minHeight && height < minHeight) {
      height = minHeight;
    }

    if (maxHeight && height > maxHeight) {
      height = maxHeight;
    }

    if (height === last) {
      return;
    }

    last = height;
    report(height);
  }

  /**
   * Every trigger below funnels through here, so a burst — a mutation that
   * resizes a box that loads an image — settles into ONE measurement on the
   * next frame instead of three synchronous layouts.
   *
   * This is what replaces polling. A timer asks a question a hundred times to
   * hear "no change" ninety-nine times, and is still up to its own interval
   * late when the answer finally changes; this costs nothing while the
   * document is idle and reports on the very next frame when it is not.
   */
  function run() {
    if (!pending) {
      return;
    }

    pending = false;

    if (raf && win.cancelAnimationFrame) {
      win.cancelAnimationFrame(raf);
    }

    win.clearTimeout(timer);
    raf = 0;
    timer = 0;

    flush();
  }

  function schedule() {
    if (stopped || pending) {
      return;
    }

    pending = true;

    if (win.requestAnimationFrame) {
      raf = win.requestAnimationFrame(run);
    }

    // A backstop, and not an optional one. Animation frames do not run in a
    // document that is not being rendered — a hidden tab, a collapsed panel, a
    // frame not yet laid out — so a lone rAF guard WEDGES: the pending flag
    // stays set, the callback never comes to clear it, and every trigger after
    // that is dropped as already-scheduled. Permanently. The timer always
    // arrives, so the coalescing can stall but never deadlock.
    timer = win.setTimeout(run, 250);
  }

  function listen(target, name, capture) {
    if (!target || !target.addEventListener) {
      return;
    }

    target.addEventListener(name, schedule, capture);

    cleanups.push(function () {
      target.removeEventListener(name, schedule, capture);
    });
  }

  var root = doc.documentElement;

  // Boxes changing size. Both are observed: `documentElement` alone misses the
  // case where a stylesheet pins the root (`html, body { height: 100% }`),
  // which leaves its box at the viewport height while the content below it
  // grows unreported.
  if (typeof win['ResizeObserver'] === 'function') {
    var resize = new win['ResizeObserver'](schedule);

    resize.observe(root);

    if (doc.body) {
      resize.observe(doc.body);
    }

    cleanups.push(function () {
      resize.disconnect();
    });
  }

  // Content changing at all. This is the one that catches a rendered template
  // populating itself, a row being added, a class toggling a collapse — none
  // of which necessarily resize an observed box on their own.
  if (typeof win['MutationObserver'] === 'function') {
    var mutation = new win['MutationObserver'](schedule);

    mutation.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    cleanups.push(function () {
      mutation.disconnect();
    });
  }

  // Images, and everything else that reserves no space until it arrives.
  //
  // CAPTURE, on the document, is the whole trick: `load` and `error` do not
  // bubble from an `<img>`, `<video>`, `<link>` or nested `<iframe>`, so a
  // listener on `window` never hears them. One capturing listener on the
  // document hears all of them, including elements added long after this ran.
  //
  // `error` matters as much as `load` — a broken image collapses to its alt
  // box, which is a height change like any other.
  listen(doc, 'load', true);
  listen(doc, 'error', true);

  // Anything that animates to its final size: an accordion, a drawer, a
  // height transition. The end event is when the size it settled on is real.
  listen(doc, 'transitionend', true);
  listen(doc, 'animationend', true);

  listen(win, 'load', false);
  listen(win, 'resize', false);
  listen(doc, 'readystatechange', false);

  // A webfont swapping in re-flows every line it touches, which is a height
  // change that no other trigger here reports: no node changed, no observed
  // box necessarily changed by the time they fire.
  var fonts = doc['fonts'];

  if (fonts) {
    if (fonts.addEventListener) {
      fonts.addEventListener('loadingdone', schedule);

      cleanups.push(function () {
        fonts.removeEventListener('loadingdone', schedule);
      });
    }

    if (fonts.ready && fonts.ready.then) {
      fonts.ready.then(schedule)['catch'](function () { /* fonts are best effort */ });
    }
  }

  // Measure what is already there, rather than waiting for the first change.
  flush();

  return function () {
    stopped = true;
    pending = false;

    if (raf && win.cancelAnimationFrame) {
      win.cancelAnimationFrame(raf);
    }

    win.clearTimeout(timer);
    raf = 0;
    timer = 0;

    for (var i = 0; i < cleanups.length; i++) {
      cleanups[i]();
    }

    cleanups = [];
  };
}
