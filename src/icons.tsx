import type { ReactNode } from "react";

/** The tools' icons, drawn as lines (shapes after Lucide's, ISC licence). */
const icon = (paths: ReactNode) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);
export const BrushIcon = () => icon(<><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></>);
export const EraserIcon = () => icon(<><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" /><path d="M22 21H7" /><path d="m5 11 9 9" /></>);
/** Dodge: the darkroom's paddle, as in other apps. Filled in, or it would be a magnifying glass. */
export const DodgeIcon = () => icon(<><circle cx="14.5" cy="8.5" r="5.5" fill="currentColor" /><path d="M10.6 12.4 3 21" /></>);
/** Burn: the darkroom's curled hand, letting light through. */
export const BurnIcon = () => icon(<><path d="M18 11.5V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1.4" /><path d="M14 10V8a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2" /><path d="M10 9.9V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v5" /><path d="M6 14a2 2 0 0 0-2-2 2 2 0 0 0-2 2" /><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8 2 2 0 1 1 4 0" /></>);
/** Liquify: waves. */
export const LiquifyIcon = () => icon(<><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" /><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" /><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" /></>);
export const UndoIcon = () => icon(<><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></>);
export const RedoIcon = () => icon(<><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" /></>);
/** Mirror: two halves either side of a dashed middle line. */
export const MirrorIcon = () => icon(<><path d="M12 3v18" strokeDasharray="2 3" /><path d="M8 7 3 17h5z" /><path d="m16 7 5 10h-5z" /></>);
export const FitIcon = () => icon(<><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></>);
/** Lasso: a loop with its tail. */
export const LassoIcon = () => icon(<><ellipse cx="12" cy="10" rx="9" ry="6" strokeDasharray="3 3" /><path d="M7 15c-1 2 0 4 2 4s3-2 1-3-4 1-3 5" /></>);
export const MoveIcon = () => icon(<><path d="M12 2v20" /><path d="m15 19-3 3-3-3" /><path d="m19 9 3 3-3 3" /><path d="M2 12h20" /><path d="m5 9-3 3 3 3" /><path d="m9 5 3-3 3 3" /></>);
export const GridIcon = () => icon(<><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></>);
export const ClearIcon = () => icon(<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" /></>);
export const FoldAwayIcon = () => icon(<><path d="m6 17 5-5-5-5" /><path d="m13 17 5-5-5-5" /></>);
export const FoldOutIcon = () => icon(<><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></>);
export const DiceIcon = () => icon(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M16 8h.01" /><path d="M8 8h.01" /><path d="M8 16h.01" /><path d="M16 16h.01" /><path d="M12 12h.01" /></>);
export const GearIcon = () => icon(<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>);
export const TrashIcon = () => icon(<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" /></>);
export const EyeIcon = () => icon(<><path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" /><circle cx="12" cy="12" r="3" /></>);
export const EyeOffIcon = () => icon(<><path d="M10.73 5.08a10.74 10.74 0 0 1 11.2 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49" /><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24" /><path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14" /><path d="m2 2 20 20" /></>);
export const GripIcon = () => icon(<><circle cx="9" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="15" cy="18" r="1" /></>);
export const ChevronDownIcon = () => icon(<path d="m6 9 6 6 6-6" />);
export const ChevronUpIcon = () => icon(<path d="m18 15-6-6-6 6" />);
/** Sliders: tuning a material. */
export const SlidersIcon = () => icon(<><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M2 14h4" /><path d="M10 8h4" /><path d="M18 16h4" /></>);
export const PinIcon = () => icon(<><path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" /></>);
export const LayersIcon = () => icon(<><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" /><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" /><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" /></>);
/** Three dots: what else can be done. */
export const MoreIcon = () => icon(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>);
/** A star: an outline, or filled in when `on`. */
export const StarIcon = ({ on = false }: { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
);
export const RulerIcon = () => icon(<><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" /><path d="m14.5 12.5 2-2" /><path d="m11.5 9.5 2-2" /><path d="m8.5 6.5 2-2" /><path d="m17.5 15.5 2-2" /></>);
/** Into the app, and out of it. */
export const ImportIcon = () => icon(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>);
export const ExportIcon = () => icon(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></>);
/** Levels: how much there is of each grey. */
export const LevelsIcon = () => icon(<><path d="M3 21h18" /><path d="M6 17v-3" /><path d="M10 17V8" /><path d="M14 17V4" /><path d="M18 17v-6" /></>);
/** Rename: a text cursor in a box. */
export const RenameIcon = () => icon(<><path d="M12 4a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3" /><path d="M6 4a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3" /><path d="M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7" /><path d="M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1" /></>);
/** Use as guide: one over another, seen through. */
export const GuideIcon = () => icon(<><circle cx="9" cy="9" r="7" /><circle cx="15" cy="15" r="7" /></>);
export const PlusIcon = () => icon(<><path d="M5 12h14" /><path d="M12 5v14" /></>);
export const ChevronRightIcon = () => icon(<path d="m9 18 6-6-6-6" />);
export const FolderPlusIcon = () => icon(<><path d="M12 10v6" /><path d="M9 13h6" /><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" /></>);
export const FolderIcon = () => icon(<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />);
/** Change a colour. */
export const PencilIcon = () => icon(<><path d="M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" /><path d="m15 5 4 4" /></>);
/** Match hair: joined to another colour. */
export const LockIcon = () => icon(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>);
export const UnlockIcon = () => icon(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 9.9-1" /></>);
/** Close up. */
export const CloseUpIcon = () => icon(<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /><path d="M11 8v6" /><path d="M8 11h6" /></>);
/** Mask: a square with a circular cutout in the middle. */
export const MaskIcon = () => icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="12" cy="12" r="4" /></>);
/** Smudge: soft fingertip blending curve. */
export const SmudgeIcon = () => icon(<><path d="M12 4a3 3 0 0 1 3 3v5l2.5 1.5a2 2 0 0 1 .7 2.7l-1.2 2A3 3 0 0 1 14.4 20H10a4 4 0 0 1-4-4v-3.5a1.5 1.5 0 0 1 3 0V7a3 3 0 0 1 3-3Z" /><path d="M5 19c2 1.2 5 1.2 7 0" /></>);
/** Eyedropper: sample a shade from the canvas. */
export const DropperIcon = () => icon(<><path d="m2 22 1-1h3l9-9" /><path d="M3 21v-3l9-9" /><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" /></>);
/** History: clock arrow. */
export const HistoryIcon = () => icon(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>);
/** Duplicate: two overlapping rectangles. */
export const CopyIcon = () => icon(<><rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>);
/** Show only this: one thing, picked out. */
export const OnlyIcon = () => icon(<><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><path d="M12 2v3" /><path d="M12 19v3" /><path d="M2 12h3" /><path d="M19 12h3" /></>);
