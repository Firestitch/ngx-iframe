/**
 * How a document's height is arrived at.
 *
 * The one that matters is `DocumentElementScroll`, and it matters because it
 * is the obvious choice and it is the broken one. See below.
 */
export enum FsIFrameHeightMethod {

  /**
   * The bottom edge of the lowest element in the body, floored by
   * `body.scrollHeight`.
   *
   * The default, and it is both parts. The rect walk is independent of the
   * frame's own viewport — the property that keeps `DocumentElementScroll`
   * from ever shrinking — and it counts a trailing margin that collapses out
   * of BODY, which `BodyOffset` drops. But rects are border boxes, so the walk
   * alone cannot see a margin that collapses out of a CHILD, and being a few
   * pixels short is the one error that shows: the guest grows a scrollbar.
   * `body.scrollHeight` sees exactly that, and shrinks correctly, so the
   * larger of the two is right more often than either.
   */
  LowestElement = 'lowestElement',

  /**
   * `body.offsetHeight` plus body's vertical margins.
   *
   * Shrinks correctly. Undercounts when the last child's bottom margin
   * collapses through the body box.
   */
  BodyOffset = 'bodyOffset',

  /** `body.scrollHeight`. Shrinks correctly. */
  BodyScroll = 'bodyScroll',

  /** `documentElement.offsetHeight`. Shrinks correctly. */
  DocumentElementOffset = 'documentElementOffset',

  /**
   * `documentElement.scrollHeight`.
   *
   * THE ONE THAT CANNOT SHRINK, and the reason the default is not a scroll
   * height. The root's scroll height is never less than the frame's own
   * viewport — which, in an auto-sized frame, is whatever this measurement
   * last caused it to be. So it ratchets: it grows to fit new content and
   * stays there when that content goes away, leaving a growing band of empty
   * space that no amount of re-measuring corrects.
   *
   * Kept only as an escape hatch for documents built around the old
   * behaviour.
   */
  DocumentElementScroll = 'documentElementScroll',

  /**
   * The largest of all of the above.
   *
   * The one to reach for when content is absolutely positioned deep in the
   * tree and overflows its parent, which the child-level walk of
   * `LowestElement` does not see. It includes `DocumentElementScroll`, so it
   * inherits the ratchet — that is the trade being made.
   */
  Max = 'max',
}
