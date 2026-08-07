import { FsIFrameHeightMethod } from '../enums/height-method.enum';


export const FS_IFRAME_HEIGHT_METHODS = [
  {
    name: 'Lowest element',
    value: FsIFrameHeightMethod.LowestElement,
    description: 'Bottom edge of the lowest child of body, floored by body.scrollHeight. '
      + 'Viewport-independent, counts trailing margins that collapse out of either '
      + 'the body box or a child box. The default.',
  },
  {
    name: 'Body offset',
    value: FsIFrameHeightMethod.BodyOffset,
    description: 'body.offsetHeight plus vertical margins. Shrinks correctly, but '
      + 'undercounts a last child whose bottom margin collapses through body.',
  },
  {
    name: 'Body scroll',
    value: FsIFrameHeightMethod.BodyScroll,
    description: 'body.scrollHeight. Shrinks correctly.',
  },
  {
    name: 'Document element offset',
    value: FsIFrameHeightMethod.DocumentElementOffset,
    description: 'documentElement.offsetHeight. Shrinks correctly.',
  },
  {
    name: 'Document element scroll',
    value: FsIFrameHeightMethod.DocumentElementScroll,
    description: 'documentElement.scrollHeight. RATCHETS — never reports below the '
      + 'frame\'s own viewport, so an auto-sized frame grows and never comes back down.',
  },
  {
    name: 'Max',
    value: FsIFrameHeightMethod.Max,
    description: 'The largest of every method. Catches deep absolute overflow, but '
      + 'includes document element scroll, so it ratchets too.',
  },
];
