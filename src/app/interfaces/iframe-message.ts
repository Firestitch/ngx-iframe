export interface FsIFrameMessage {
  name: string;
  value?: any;
}

export interface FsIFrameHeightOptions {

  /** Defaults to `FsIFrameHeightMethod.LowestElement`. */
  method?: string;

  /** Floor applied inside the guest, so a reported height is never below it. */
  minHeight?: number;

  /** Ceiling applied inside the guest. Zero means none. */
  maxHeight?: number;
}
