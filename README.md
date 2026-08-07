# @firestitch/iframe

An iframe that sizes itself to its content — including content that changes
long after it loaded, and including content the host is not allowed to look at.

```html
<fs-iframe [html]="html"></fs-iframe>
```

That is the whole API for the common case. Pass content; the frame fits it, and
keeps fitting it as it changes.

## What changed in 18.1

**The height is now event-driven, and there is no polling anywhere.**

The guest service used to poll `body.offsetHeight` every 100ms — a timer that
ran forever to answer "no change" almost every time, was up to a full interval
late when the answer did change, and missed margin-collapsed children. The
component was worse: its `ResizeObserver` watched the *host* element, which is
sized *by* the iframe inside it, so nothing re-measured after `onload` at all.
Late-loading images, opened accordions and script-appended rows were simply
never seen.

Both are replaced by one engine watching the guest document for:

| Trigger | Catches |
| --- | --- |
| `ResizeObserver` on `documentElement` **and** `body` | Any box changing size. Both, because a stylesheet that pins the root leaves its box at the viewport height while content grows below it |
| `MutationObserver` (childList, subtree, attributes, characterData) | Nodes added or removed, classes toggled, text edited |
| `load` / `error` in **capture** on the document | Images, video, nested frames, stylesheets. These do not bubble, so capture is the only way to hear them all with one listener — and a broken image collapsing to its alt box is a height change too |
| `transitionend` / `animationend` in capture | Accordions and drawers, measured when they settle |
| `document.fonts` `loadingdone` and `ready` | Webfont swaps, which reflow every line they touch |
| `window` `load` / `resize`, `readystatechange` | Backstops |

Everything coalesces into one measurement per animation frame, so a burst
settles once instead of thrashing. An idle document costs nothing.

**`sandbox` and cross-origin frames are now supported properly.** See below.

**Messages are matched to their sender.** `window.message` is a page-wide bus,
and the old listener never checked who sent anything: every `[fsIFrame]`
element applied every `fs-iframe:` message on the page, so two frames fought
over both elements and any frame — including one showing untrusted content —
could resize any of them by posting a number.

**Content is delivered by `srcdoc` rather than a Blob URL.** A Blob inherits
the origin of whoever created it, so `blob:` plus `allow-same-origin` hands
untrusted markup your application's origin — previously safe only because
nobody had added `allow-scripts` to it. There is also no object URL left to
leak on every content change.

### Breaking

- **Default height method changed** to `lowestElement` (see below). Frames whose
  content relies on `documentElement.scrollHeight` semantics can opt back in
  with `[heightMethod]="'documentElementScroll'"`.
- **The guest scrollbar is hidden while a frame is auto-sizing** (`hideScrollbar`,
  on by default). It applies to `html` and `body` rather than only `body`, and
  only while auto height is active — a frame given a fixed `[height]` is a
  viewport and keeps its scrollbar.
- `[width]` no longer sets a measured width attribute. It never had any effect —
  the component's own `width: 100%` rule always won. It now sets the style.

> Versioned 18.1.0 rather than 19.0.0 despite the breaking default: in this
> package set the major tracks the Angular major, and 19.0.0 would advertise
> Angular 19 support that does not exist.

## Three kinds of frame

The host does not choose the mechanism; it passes content and the component
picks. There are three cases and they genuinely need three answers.

**Same-origin, scripting blocked** — untrusted markup rendered to be read.
Nothing is injected, because nothing injected could run. The host reaches
`contentDocument` and builds the observers against it directly.

```html
<fs-iframe [html]="untrusted" [sandBox]="'allow-same-origin'"></fs-iframe>
```

**Same-origin, scripting allowed** — ordinary embeds. Same as above; observing
from the host is simpler than injecting, so it wins whenever the document is
reachable.

**Opaque origin** — `allow-scripts` *without* `allow-same-origin`, the only
correct sandbox for markup that must execute but must not be trusted.
`contentDocument` is null and no host code will ever measure it, so the engine
is serialised into the document and reports back over `postMessage`.

```html
<fs-iframe [html]="untrusted" [sandBox]="'allow-scripts'"></fs-iframe>
```

Granting both sandbox tokens to avoid this is not a sandbox at all — the frame
can then remove its own `sandbox` attribute.

All three run the same measurement code. `observeHeight` is written as one
self-contained function precisely so it can be both called directly and
serialised through `Function.prototype.toString()` into a guest, rather than
maintained as two implementations that agree until they don't.

## No scrollbar in an auto-sized frame

An auto-sized frame is meant to be exactly as tall as its content, so a
scrollbar in one is either a transient or a mistake. `hideScrollbar` is on by
default, for three reasons:

- **It oscillates.** A scrollbar takes width from the content, which re-wraps
  text taller, which grows the frame, which removes the scrollbar, which widens
  the content again. No measurement is accurate enough to settle that loop,
  because the measurement is what drives it.
- **It flickers.** Content that loads in stages is briefly taller than the frame
  every single time, and no host can react inside the frame the scrollbar is
  painted in. It appears and disappears on every image.
- **It traps the wheel.** A frame overflowing by even one pixel swallows wheel
  events meant for the page behind it.

It costs nothing in measurement — `scrollHeight` and rect geometry both still
report full content height with overflow hidden — and it gains a little:
`overflow: hidden` establishes a block formatting context, so trailing margins
stop collapsing out of the body box and the height methods agree more often.

Turn it off with `[hideScrollbar]="false"`. It is ignored entirely when a fixed
`[height]` is set, since that frame is a viewport and its content is supposed
to scroll.

## Height methods

| Method | Behaviour |
| --- | --- |
| `lowestElement` *(default)* | Bottom edge of the lowest child of body, floored by `body.scrollHeight`. Viewport-independent, and counts trailing margins that collapse out of either the body box or a child box |
| `bodyOffset` | `body.offsetHeight` + margins. Shrinks correctly; undercounts a collapsed trailing margin |
| `bodyScroll` | `body.scrollHeight`. Shrinks correctly |
| `documentElementOffset` | `documentElement.offsetHeight`. Shrinks correctly |
| `documentElementScroll` | **Ratchets.** Never reports below the frame's own viewport — which in an auto-sized frame is whatever it last reported — so it grows to fit content and never comes back down |
| `max` | The largest of all of them. Catches deep absolute overflow; includes `documentElementScroll`, so it ratchets too |

`documentElementScroll` is the obvious choice and the broken one, which is why
the default is not a scroll height.

The default is two measurements taken together because margins collapse in both
directions and neither measurement sees both. With
`body { margin: 0; padding: 0 }` and a last child carrying `margin-bottom: 40px`,
`body.offsetHeight` reports 100 where the content occupies 140 — the rect walk
catches that. But rects are *border boxes*, so the walk cannot see a margin that
collapses out of a **child**, and falling a few pixels short is the one error
that is immediately visible: the frame is slightly too short and the guest grows
a scrollbar. `body.scrollHeight` catches that one. Taking the larger of the two
is right more often than either alone.

## Inputs

| Input | Default | |
| --- | --- | --- |
| `html` | | A fragment. Wrapped in a document with the default styles |
| `srcdoc` | | A complete document, passed through untouched |
| `src` | | A URL. Cross-origin URLs cannot be measured unless the remote document installs the guest script itself |
| `styles` | | Extra CSS for the `html` case |
| `scripts` | `true` | When false, script tags are stripped before the document is built |
| `sandBox` | | `string \| boolean` — the `sandbox` attribute |
| `heightMethod` | `lowestElement` | |
| `minHeight` / `maxHeight` | | Clamps applied where the measurement happens |
| `autoHeight` | `true` | |
| `hideScrollbar` | `true` | Hides the guest's scrollbar while auto-sizing. Ignored when `height` is set |
| `height` | | A fixed height. Setting it turns automatic sizing off |
| `width` | | |

## Outputs

| Output | |
| --- | --- |
| `heightChange` | Every height the content settles on, including the first |
| `loaded` | The iframe element, on load |
| `message` | Messages from this frame, already source-matched |

## Guests that are applications

When the frame's content is an Angular app of its own, it can report from the
inside:

```ts
private _fsIFrame = inject(FsIFrame);

constructor() {
  this._fsIFrame.observeBody();
}
```

For a guest that is not an Angular app, `getGuestScript()` returns the same
engine as a string of JavaScript to embed in whatever assembles the document.

## Playground

`npm run serve` — one example per case above, each with a live height readout:
same-origin, opaque sandbox, scripting disabled, full `srcdoc` documents, every
height method with min/max clamps, and two frames on one message bus to
demonstrate sender matching.

The content in those examples mutates *itself* — appends, removals, late
images, animated boxes — because content that is already its final size at load
is sized correctly by any implementation, including a broken one.
