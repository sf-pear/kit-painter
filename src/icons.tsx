import type { Icon } from "@phosphor-icons/react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { ArrowRightIcon as ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { ArrowUUpLeftIcon as ArrowUUpLeft } from "@phosphor-icons/react/dist/csr/ArrowUUpLeft";
import { ArrowUUpRightIcon as ArrowUUpRight } from "@phosphor-icons/react/dist/csr/ArrowUUpRight";
import { CaretDoubleLeftIcon as CaretDoubleLeft } from "@phosphor-icons/react/dist/csr/CaretDoubleLeft";
import { CaretDownIcon as CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretRightIcon as CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { ChartBarIcon as ChartBar } from "@phosphor-icons/react/dist/csr/ChartBar";
import { ClockCounterClockwiseIcon as ClockCounterClockwise } from "@phosphor-icons/react/dist/csr/ClockCounterClockwise";
import { CornersOutIcon as CornersOut } from "@phosphor-icons/react/dist/csr/CornersOut";
import { CheckIcon as Tick } from "@phosphor-icons/react/dist/csr/Check";
import { CrosshairIcon as Crosshair } from "@phosphor-icons/react/dist/csr/Crosshair";
import { CursorIcon as Cursor } from "@phosphor-icons/react/dist/csr/Cursor";
import { DiceFiveIcon as DiceFive } from "@phosphor-icons/react/dist/csr/DiceFive";
import { DotsSixVerticalIcon as DotsSixVertical } from "@phosphor-icons/react/dist/csr/DotsSixVertical";
import { DotsThreeIcon as DotsThree } from "@phosphor-icons/react/dist/csr/DotsThree";
import { DownloadSimpleIcon as DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { EraserIcon as Eraser } from "@phosphor-icons/react/dist/csr/Eraser";
import { EyeIcon as Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeSlashIcon as EyeSlash } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { EyedropperIcon as Eyedropper } from "@phosphor-icons/react/dist/csr/Eyedropper";
import { FlipHorizontalIcon as FlipHorizontal } from "@phosphor-icons/react/dist/csr/FlipHorizontal";
import { GearSixIcon as GearSix } from "@phosphor-icons/react/dist/csr/GearSix";
import { HandPointingIcon as HandPointing } from "@phosphor-icons/react/dist/csr/HandPointing";
import { IntersectIcon as Intersect } from "@phosphor-icons/react/dist/csr/Intersect";
import { LassoIcon as Lasso } from "@phosphor-icons/react/dist/csr/Lasso";
import { SelectionIcon as Selection } from "@phosphor-icons/react/dist/csr/Selection";
import { MagicWandIcon as MagicWand } from "@phosphor-icons/react/dist/csr/MagicWand";
import { BoundingBoxIcon as BoundingBox } from "@phosphor-icons/react/dist/csr/BoundingBox";
import { LinkIcon as Link } from "@phosphor-icons/react/dist/csr/Link";
import { LinkBreakIcon as LinkBreak } from "@phosphor-icons/react/dist/csr/LinkBreak";
import { LockIcon as Lock } from "@phosphor-icons/react/dist/csr/Lock";
import { MagnifyingGlassPlusIcon as MagnifyingGlassPlus } from "@phosphor-icons/react/dist/csr/MagnifyingGlassPlus";
import { FireIcon as Fire } from "@phosphor-icons/react/dist/csr/Fire";
import { HandIcon as Hand } from "@phosphor-icons/react/dist/csr/Hand";
import { PaintBrushIcon as PaintBrush } from "@phosphor-icons/react/dist/csr/PaintBrush";
import { PencilSimpleIcon as PencilSimple } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { MagnifyingGlassMinusIcon as MagnifyingGlassMinus } from "@phosphor-icons/react/dist/csr/MagnifyingGlassMinus";
import { SquareHalfBottomIcon as SquareHalfBottom } from "@phosphor-icons/react/dist/csr/SquareHalfBottom";
import { MinusIcon as Minus } from "@phosphor-icons/react/dist/csr/Minus";
import { TrashIcon as Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { PushPinIcon as PushPin } from "@phosphor-icons/react/dist/csr/PushPin";
import { CheckerboardIcon as Checkerboard } from "@phosphor-icons/react/dist/csr/Checkerboard";
import { RulerIcon as Ruler } from "@phosphor-icons/react/dist/csr/Ruler";
import { SidebarSimpleIcon as SidebarSimple } from "@phosphor-icons/react/dist/csr/SidebarSimple";
import { SubtractIcon as Subtract } from "@phosphor-icons/react/dist/csr/Subtract";
import { SquaresFourIcon as SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { StarIcon as Star } from "@phosphor-icons/react/dist/csr/Star";
import { SunIcon as Sun } from "@phosphor-icons/react/dist/csr/Sun";
import { UploadSimpleIcon as UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { WavesIcon as Waves } from "@phosphor-icons/react/dist/csr/Waves";
import { XIcon as X } from "@phosphor-icons/react/dist/csr/X";

/**
 * Every icon in the app: Phosphor's (MIT licence), in two tones.
 * One made only of lines (a plus, an arrow) has nothing to fill, so it is bold instead.
 */
const duo = (Shape: Icon) => () => <Shape size={20} weight="duotone" aria-hidden />;
const line = (Shape: Icon) => () => <Shape size={18} weight="bold" aria-hidden />;
/** Filled in when `on`. */
const lit = (Shape: Icon) => ({ on = false }: { on?: boolean }) => <Shape size={18} weight={on ? "fill" : "duotone"} aria-hidden />;

export const BrushIcon = duo(PaintBrush);
export const EraserIcon = duo(Eraser);
/** Dodge: makes it lighter. */
export const DodgeIcon = duo(Sun);
/** Burn: makes it darker. */
export const BurnIcon = duo(Fire);
export const LiquifyIcon = duo(Waves);
export const SmudgeIcon = duo(HandPointing);
/** Back and forward are straight, undo and redo are bent: one moves you, the other changes the kit. */
export const BackIcon = line(ArrowLeft);
export const ForwardIcon = line(ArrowRight);
export const UndoIcon = line(ArrowUUpLeft);
export const RedoIcon = line(ArrowUUpRight);
export const MirrorIcon = duo(FlipHorizontal);
export const FitIcon = line(CornersOut);
export const LassoIcon = duo(Lasso);
export const RectangleIcon = duo(Selection);
export const WandIcon = duo(MagicWand);
export const TransformIcon = duo(BoundingBox);
/** Hand: moves the view. */
export const HandIcon = duo(Hand);
export const GridIcon = duo(SquaresFour);
export const FoldOutIcon = line(CaretDoubleLeft);
export const DiceIcon = duo(DiceFive);
export const GearIcon = duo(GearSix);
export const EyeIcon = duo(Eye);
export const EyeOffIcon = duo(EyeSlash);
export const GripIcon = line(DotsSixVertical);
export const CheckIcon = line(Tick);
export const ChevronDownIcon = line(CaretDown);
export const ChevronRightIcon = line(CaretRight);
/** Three dots: what else can be done. */
export const MoreIcon = line(DotsThree);
export const CheckerIcon = duo(Checkerboard);
export const RulerIcon = duo(Ruler);
/** Into the app, and out of it. */
export const ImportIcon = duo(DownloadSimple);
export const ExportIcon = duo(UploadSimple);
/** Levels: how much there is of each grey. */
export const LevelsIcon = duo(ChartBar);
/** Add. Always this one. */
export const PlusIcon = line(Plus);
export const MinusIcon = line(Minus);
export const TrashIcon = duo(Trash);
/** Edit. Always this one. */
export const PencilIcon = duo(PencilSimple);
export const MaskIcon = duo(Intersect);
export const IntersectIcon = duo(Intersect);
export const SubtractIcon = duo(Subtract);
export const DropperIcon = duo(Eyedropper);
export const HistoryIcon = duo(ClockCounterClockwise);
/** Show only this. */
export const OnlyIcon = duo(Crosshair);
export const LinkIcon = line(Link);
/** Not linked. */
export const LinkBreakIcon = line(LinkBreak);
export const CloseUpIcon = duo(MagnifyingGlassPlus);
export const ZoomOutIcon = duo(MagnifyingGlassMinus);
export const LockIcon = duo(Lock);
/** Pick: the arrow. */
export const PointerIcon = duo(Cursor);
export const CloseIcon = line(X);
export const PinIcon = lit(PushPin);
export const StarIcon = lit(Star);
export const SideLeftIcon = duo(SidebarSimple);
export const SideBottomIcon = duo(SquareHalfBottom);
export const SideRightIcon = () => <SidebarSimple size={20} weight="duotone" mirrored aria-hidden />;
