import { Directive, ElementRef, HostListener, OnInit, Renderer2, inject } from '@angular/core';

import { parseEvent } from '../../functions/parse-event';


/**
 * Sizes an `<iframe>` from the height its guest reports.
 *
 * For a frame you did not build and cannot observe — a guest app that is
 * already running `FsIFrame` on its own side. When the content is yours to
 * pass in, `<fs-iframe>` handles all of this, including the case where no
 * guest script exists at all.
 */
@Directive({
  selector: '[fsIFrame]',
  standalone: true,
})
export class FsIFrameDirective implements OnInit {

  private _elementRef = inject(ElementRef);
  private _renderer = inject(Renderer2);
  private _offset = 0;
  private _warned = false;

  public ngOnInit() {
    this._renderer.addClass(this._elementRef.nativeElement, 'fs-iframe');
  }

  @HostListener('window:message', ['$event'])
  public onMessage(event: MessageEvent) {
    if (!this._owns(event)) {
      return;
    }

    const data = parseEvent(event);

    switch (data.name) {
      case 'height': {
        this._renderer.setStyle(this._elementRef.nativeElement, 'height', `${data.value}px`);

        break;
      }
      case 'scrollto': {
        window.document.documentElement.scrollTop = data.value + this._offset;

        break;
      }
      case 'offset': {
        this._offset = data.value;

        break;
      }
      // No default
    }
  }

  /**
   * Whether this message came from THIS directive's frame.
   *
   * `window:message` is a page-wide bus. Without this check every element
   * carrying the directive applied every `fs-iframe:` message on the page: two
   * frames of different heights fought over both elements, and any frame at
   * all — including one showing untrusted content — could resize any of them
   * by posting a number.
   *
   * The frame is the host element when the directive is on an `<iframe>`, or
   * the first one inside it when it is on a wrapper. If there is no frame to
   * match against, the message is let through, because refusing it would break
   * hosts that put the directive somewhere else entirely — but it says so once,
   * since that arrangement cannot be made safe.
   */
  private _owns(event: MessageEvent): boolean {
    const element = this._elementRef.nativeElement as HTMLElement;

    const frame: HTMLIFrameElement = element instanceof HTMLIFrameElement
      ? element
      : element.querySelector('iframe');

    if (!frame) {
      if (!this._warned) {
        this._warned = true;
        console.warn(
          '[fsIFrame] no iframe found on or under this element, so messages cannot be '
          + 'matched to a sender and any frame on the page can resize it. '
          + 'Put the directive on the iframe itself.',
          element,
        );
      }

      return true;
    }

    return event.source === frame.contentWindow;
  }
}
