import {
  ChangeDetectionStrategy, Component, ElementRef, EventEmitter,
  Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject,
} from '@angular/core';

import { FsIFrameHeightMethod } from '../../enums/height-method.enum';
import { getGuestScriptTag } from '../../functions/guest-script';
import { observeHeight } from '../../functions/observe-height';
import { parseEvent } from '../../functions/parse-event';


/**
 * An iframe that sizes itself to whatever is inside it.
 *
 * The host does not need to know what kind of frame it is asking for. There
 * are three, they need three different mechanisms, and the component picks:
 *
 *   SAME-ORIGIN, SCRIPTS BLOCKED — untrusted markup rendered for reading.
 *     Nothing is injected and the guest is not asked to cooperate, because it
 *     cannot: it has no scripting. The host reaches `contentDocument` and runs
 *     the observers itself. No polling, no guest script, nothing to install.
 *
 *   SAME-ORIGIN, SCRIPTS ALLOWED — ordinary embeds.
 *     Same as above. Host-side observation is simpler than injecting, so it
 *     wins whenever the document is reachable.
 *
 *   OPAQUE ORIGIN — `allow-scripts` without `allow-same-origin`, the only
 *     correct sandbox for markup that must execute but must not be trusted.
 *     `contentDocument` is null and no amount of host code will measure it, so
 *     the engine is serialised into the document and reports back over
 *     `postMessage`. Granting both sandbox tokens to dodge this is not a
 *     sandbox at all — the frame can then remove its own sandbox attribute.
 *
 * All three run the same measurement code. See `observeHeight`.
 *
 * Content is delivered by `srcdoc` rather than a Blob URL. A Blob inherits the
 * origin of whoever created it, so `blob:` plus `allow-same-origin` hands
 * untrusted markup your application's origin — safe today only because nobody
 * has added `allow-scripts` to it yet. `srcdoc` under a sandbox is opaque, and
 * it leaks nothing: there is no object URL to forget to revoke.
 */
@Component({
  selector: 'fs-iframe',
  templateUrl: './iframe.component.html',
  styleUrls: ['./iframe.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
})
export class FsIFrameComponent implements OnDestroy, OnInit, OnChanges {

  /** A fragment. Wrapped in a document with the default styles below. */
  @Input() public html: string;

  /** A URL. Cross-origin URLs can only self-report — see the class comment. */
  @Input() public src: string;

  /**
   * A COMPLETE document, passed through untouched.
   *
   * For content that was assembled somewhere else and already carries its own
   * doctype, head and styles. The default styles are not applied to it: a
   * document that states its own typography did not ask for ours.
   */
  @Input() public srcdoc: string;

  @Input() public styles: string;

  /** When false, script tags are stripped before the document is built. */
  @Input() public scripts = true;

  @Input() public width: string | number;

  /**
   * A fixed height. Setting it turns automatic sizing OFF — the frame is
   * whatever it was told to be, and its content scrolls inside it.
   */
  @Input() public height: string | number;

  @Input() public sandBox: string | boolean;

  /**
   * How the content height is arrived at. See `FsIFrameHeightMethod` — the
   * default is the only one that can shrink.
   */
  @Input() public heightMethod: FsIFrameHeightMethod = FsIFrameHeightMethod.LowestElement;

  @Input() public minHeight: number;
  @Input() public maxHeight: number;

  /** Set false to leave the frame's height entirely to CSS. */
  @Input() public autoHeight = true;

  /**
   * Hide the guest's own scrollbar while the frame is sizing itself to it.
   *
   * On by default, and only while auto height is doing its job — a frame given
   * a FIXED height is a viewport, its content is meant to scroll inside it, and
   * taking that scrollbar away would strand the overflow.
   *
   * An auto-sized frame is supposed to be exactly as tall as its content, so a
   * scrollbar in one is either a transient or a mistake, and it is worth
   * removing for three separate reasons:
   *
   *   It OSCILLATES. A scrollbar takes width from the content, which re-wraps
   *   text taller, which grows the frame, which removes the scrollbar, which
   *   widens the content again. There is no measurement accurate enough to
   *   settle that loop, because the measurement is what drives it.
   *
   *   It FLICKERS. Content that loads in stages is briefly taller than the
   *   frame every time, and no host can react within the frame that the
   *   scrollbar is painted in. It appears and disappears on every image.
   *
   *   It TRAPS THE WHEEL. A frame overflowing by even a pixel swallows wheel
   *   events that were meant for the page behind it.
   *
   * It costs nothing in measurement: `scrollHeight` and rect geometry both
   * still report the full content height with overflow hidden. It gains a
   * little, in fact — `overflow: hidden` establishes a block formatting
   * context, so trailing margins stop collapsing out of the body box and every
   * height method agrees more often.
   */
  @Input() public hideScrollbar = true;

  @Output() public loaded = new EventEmitter<HTMLIFrameElement>();

  /** Every height the content settles on, including the first. */
  @Output() public heightChange = new EventEmitter<number>();

  /** Messages from this frame, already source-matched. */
  @Output() public message = new EventEmitter<{ name: string; value?: any }>();

  private static readonly SCROLLBAR_ID = 'fs-iframe-scrollbar';
  private static readonly SCROLLBAR_STYLE =
    `<style id="${FsIFrameComponent.SCROLLBAR_ID}">html,body{overflow:hidden!important;}</style>`;

  private _iframe: HTMLIFrameElement;
  private _disconnect: () => void;
  private _height: number;
  private _el = inject(ElementRef);

  // Bound once so the same reference can be removed again on destroy.
  //
  // Registered here rather than as a `(window:message)` host binding: this
  // component also declares an OUTPUT called `message`, and a host listener
  // for an event of the same name is ambiguous — the template type checker
  // resolves `$event` to the output's payload rather than to the DOM event.
  // It happened to run correctly, which is the worst version of that problem.
  private _onMessage = (event: MessageEvent) => this.onMessage(event);

  public get iframe(): HTMLIFrameElement {
    return this._iframe;
  }

  public ngOnInit(): void {
    window.addEventListener('message', this._onMessage);

    this.createIFrame();
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (!this._iframe) {
      return;
    }

    // The measurement options are reloaded rather than merely re-observed:
    // when the guest is opaque they were baked into the injected script at
    // build time, so the document is the only place they can be changed.
    if (changes.html || changes.src || changes.srcdoc || changes.styles || changes.scripts
      || changes.heightMethod || changes.minHeight || changes.maxHeight || changes.autoHeight
      || changes.hideScrollbar) {
      this._load();
    }

    if (changes.height || changes.width) {
      this._applySize();
    }
  }

  public createIFrame(): void {
    const iframe = document.createElement('iframe');

    if (this.sandBox) {
      iframe.setAttribute('sandbox', typeof this.sandBox === 'string' ? this.sandBox : '');
    }

    iframe.onload = () => this.onload();

    this._el.nativeElement.appendChild(iframe);
    this._iframe = iframe;

    this._applySize();
    this._load();
  }

  public onload(): void {
    this.loaded.emit(this._iframe);
    this._hideGuestScrollbar();
    this._observe();
  }

  /**
   * Re-measure now.
   *
   * Rarely needed — the observers cover mutation, resize, media loads, font
   * swaps and transitions. It is here for the case none of those can see: a
   * host that knows something changed inside a CROSS-ORIGIN document it cannot
   * observe and whose guest script is not installed.
   */
  public updateHeight(): void {
    if (this._disconnect) {
      this._observe();
    }
  }

  public onMessage(event: MessageEvent): void {
    // The message bus is shared by every frame on the page. Without this, each
    // <fs-iframe> applies every other frame's height to itself — and any frame
    // at all, including a hostile one, can resize this element by posting a
    // number at it.
    if (!this._iframe || event.source !== this._iframe.contentWindow) {
      return;
    }

    const data = parseEvent(event);

    if (!data.name) {
      return;
    }

    if (data.name === 'height') {
      this._applyHeight(Number(data.value));
    }

    this.message.emit(data);
  }

  public ngOnDestroy(): void {
    window.removeEventListener('message', this._onMessage);

    this._detach();
  }

  private _load(): void {
    this._detach();

    // A new document is a new height. Without this the frame keeps the height
    // of the document before it while the replacement loads, which reads as
    // the new content being the wrong size rather than as not having arrived.
    this._height = null;

    if (this.srcdoc) {
      this._iframe.removeAttribute('src');
      this._iframe.srcdoc = this._inject(this.srcdoc);

      return;
    }

    if (this.src) {
      // The extension is tested against the PATH, with any query or fragment
      // cut off first. Anchoring the pattern to the end of the whole URL looks
      // tidier and quietly excludes every resized or cache-busted image —
      // `photo.jpg?w=1000` is the normal shape, not the exception — which
      // drops them onto the plain cross-origin path where nothing can be
      // measured and the frame sits at its default 150px forever.
      const path = this.src.split(/[?#]/)[0];
      const image = /data:image/.test(this.src) || /\.(jpe?g|png|gif|webp|avif|svg)$/i.test(path);

      if (image) {
        this._iframe.removeAttribute('src');
        this._iframe.srcdoc = this._document(`<img src="${this.src}">`);

        return;
      }

      this._iframe.removeAttribute('srcdoc');
      this._iframe.src = this.src;

      return;
    }

    this._iframe.removeAttribute('src');
    this._iframe.srcdoc = this._document(this.html || '');
  }

  /** Wrap a fragment into a document, with the default styles around it. */
  private _document(html: string): string {
    let content = html;

    if (!this.scripts) {
      const parsed = new DOMParser().parseFromString(html, 'text/html');

      parsed.querySelectorAll('script').forEach((script) => script.remove());

      content = parsed.body.innerHTML;
    }

    return this._inject(this._defaultStyles() + content);
  }

  /**
   * Add what this frame needs to a document we control.
   *
   * The scrollbar rule goes into anything being auto-sized. The measurement
   * engine goes only into a document that cannot be measured from out here —
   * reachable ones are observed directly and are left alone.
   */
  private _inject(document: string): string {
    const parts: string[] = [];

    if (this._hidesScrollbar()) {
      parts.push(FsIFrameComponent.SCROLLBAR_STYLE);
    }

    if (this._sizing() && this._opaque() && this._scriptable()) {
      parts.push(getGuestScriptTag({
        method: this.heightMethod,
        minHeight: this.minHeight,
        maxHeight: this.maxHeight,
      }));
    }

    if (!parts.length) {
      return document;
    }

    const injection = parts.join('');
    const body = document.lastIndexOf('</body>');

    return body === -1
      ? document + injection
      : document.slice(0, body) + injection + document.slice(body);
  }

  /**
   * The same rule, for a same-origin document this component did not build —
   * a `[src]` pointing at one of your own pages. Nothing to inject into a
   * string there, so it is appended to the live document instead.
   */
  private _hideGuestScrollbar(): void {
    const guest = this._guestDocument();

    if (!guest || !this._hidesScrollbar() || guest.getElementById(FsIFrameComponent.SCROLLBAR_ID)) {
      return;
    }

    const style = guest.createElement('style');

    style.id = FsIFrameComponent.SCROLLBAR_ID;
    style.textContent = 'html,body{overflow:hidden!important;}';

    (guest.head || guest.documentElement).appendChild(style);
  }

  /** Whether this frame is measuring itself at all. */
  private _sizing(): boolean {
    return this.autoHeight && !this.height;
  }

  private _hidesScrollbar(): boolean {
    return this.hideScrollbar && this._sizing();
  }

  /** Whether the frame will land at an opaque origin and be unmeasurable. */
  private _opaque(): boolean {
    if (!this.sandBox) {
      return false;
    }

    return typeof this.sandBox === 'string'
      ? !/\ballow-same-origin\b/.test(this.sandBox)
      : true;
  }

  /** Whether a script inside the frame would actually run. */
  private _scriptable(): boolean {
    if (!this.sandBox) {
      return this.scripts;
    }

    return this.scripts
      && typeof this.sandBox === 'string'
      && /\ballow-scripts\b/.test(this.sandBox);
  }

  private _observe(): void {
    this._detach();

    if (!this._sizing()) {
      return;
    }

    const guest = this._guestDocument();

    // No document to reach means an opaque or cross-origin frame, which
    // reports its own height over postMessage instead. Nothing to attach.
    if (!guest) {
      return;
    }

    this._disconnect = observeHeight(
      guest,
      (height) => this._applyHeight(height),
      {
        method: this.heightMethod,
        minHeight: this.minHeight,
        maxHeight: this.maxHeight,
      },
    );
  }

  /**
   * The frame's document, if this origin is allowed to touch it.
   *
   * Reading `contentDocument` across origins throws in some browsers and
   * returns null in others, so both are treated as the same answer: no.
   */
  private _guestDocument(): Document {
    try {
      return this._iframe?.contentDocument?.body ? this._iframe.contentDocument : null;
    } catch (e) {
      return null;
    }
  }

  private _applyHeight(height: number): void {
    if (!height || !isFinite(height) || height === this._height) {
      return;
    }

    this._height = height;
    this._iframe.style.height = `${height}px`;

    this.heightChange.emit(height);
  }

  private _applySize(): void {
    this._iframe.style.width = this.width ? this._css(this.width) : '';
    this._iframe.style.height = this.height ? this._css(this.height) : '';
  }

  private _css(value: string | number): string {
    return typeof value === 'number' || /^\d+$/.test(String(value))
      ? `${value}px`
      : String(value);
  }

  private _detach(): void {
    if (this._disconnect) {
      this._disconnect();
      this._disconnect = null;
    }
  }

  private _defaultStyles(): string {
    return `
    <style>
      body {
        font-family: Roboto;
        font-size: 15px;
        margin: 0;
        width: auto;
      }

      a {
        color: #1155CC;
      }

      * {
        box-sizing: border-box;
      }

      ${this.styles || ''}
    </style>
    `;
  }

}
