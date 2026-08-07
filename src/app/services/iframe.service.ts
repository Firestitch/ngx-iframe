import { Injectable } from '@angular/core';

import { Subscription } from 'rxjs';

import { FsIFrameHeightMethod } from '../enums/height-method.enum';
import { FsIFrameHeightOptions, FsIFrameMessage } from '../interfaces/iframe-message';
import { observeHeight } from '../functions/observe-height';
import { postMessage } from '../functions/post-message';


/**
 * The guest side, for a frame whose content is an Angular application of its
 * own — an app embedding another app, rather than a host rendering markup.
 *
 * A guest that is NOT an Angular app cannot inject a service into itself; that
 * case is `getGuestScript()`, which is the same engine as a string. And a
 * same-origin guest needs neither, because the host can observe it directly.
 */
@Injectable()
export class FsIFrame {

  private _disconnect: () => void;

  /**
   * Report this document's height to the host, and keep reporting it.
   *
   * This used to poll `body.offsetHeight` on a 100ms interval, which cost a
   * timer forever to answer "no change" almost every time, was up to a full
   * interval late when the answer did change, and missed margin-collapsed
   * children outright. It is now event-driven: mutations, box resizes, image
   * and media loads, font swaps and transition ends, all coalesced into one
   * measurement per frame. Idle documents cost nothing.
   *
   * Still returns a `Subscription` so existing callers keep working.
   */
  public observeBody(options?: FsIFrameHeightOptions): Subscription {
    this.disconnect();

    this._disconnect = observeHeight(
      window.document,
      (height) => this.updateHeight(height),
      {
        method: options?.method || FsIFrameHeightMethod.LowestElement,
        minHeight: options?.minHeight,
        maxHeight: options?.maxHeight,
      },
    );

    return new Subscription(() => this.disconnect());
  }

  public disconnect(): void {
    if (this._disconnect) {
      this._disconnect();
      this._disconnect = null;
    }
  }

  public updateCurrentHeight(): void {
    this.updateHeight(window.document.body.offsetHeight);
  }

  public updateHeight(value: number): void {
    this.update('height', value);
  }

  public update(name: string, value: any): void {
    postMessage({ name, value } as FsIFrameMessage);
  }
}
