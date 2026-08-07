import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FsIFrameComponent } from '../../../../src/app/components/iframe/iframe.component';
import { shortContent } from '../../content/demo-content';


/**
 * Two frames on one page, which used to be enough to break this package.
 *
 * `window.message` is a page-wide bus and the old listener never checked who
 * sent anything, so every frame applied every other frame's height to itself.
 * Two frames of different sizes fought over both elements, and any frame at
 * all — including one showing untrusted content — could resize any of them by
 * posting a number.
 */
@Component({
  selector: 'multi-frame-example',
  templateUrl: './multi-frame-example.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FsIFrameComponent],
})
export class MultiFrameExampleComponent {

  public left = shortContent('Left', '#1a7f5a');
  public right = shortContent('Right', '#a4462d');

  public leftHeight = signal<number>(0);
  public rightHeight = signal<number>(0);

}
