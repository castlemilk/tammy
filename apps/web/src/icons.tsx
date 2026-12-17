// Tammy Instrument icons: 24 grid, 1.5 stroke, square caps, mitre joins.
// Generated from the Tammy design system's icon set. Each export keeps the
// name of the lucide-react icon it replaces, so call sites keep their props.
import type { SVGProps } from "react";

export interface TammyIconProps extends SVGProps<SVGSVGElement> {
  readonly size?: number | string;
  readonly absoluteStrokeWidth?: boolean;
}

function icon(glyph: string, d: string, accent?: readonly [number, number]) {
  function TammyIcon({
    size = 24,
    strokeWidth = 1.5,
    absoluteStrokeWidth: _absoluteStrokeWidth,
    className,
    ...props
  }: TammyIconProps) {
    const classes = ["tm-icon", `tm-icon-${glyph}`, className].filter(Boolean).join(" ");
    return (
      <svg
        aria-hidden="true"
        className={classes}
        fill="none"
        height={size}
        stroke="currentColor"
        strokeLinecap="square"
        strokeLinejoin="miter"
        strokeWidth={strokeWidth}
        viewBox="0 0 24 24"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
        {...props}
      >
        <path d={d} />
        {accent ? (
          <rect className="tm-nav-accent" height="3.5" width="3.5" x={accent[0]} y={accent[1]} />
        ) : null}
      </svg>
    );
  }
  TammyIcon.displayName = glyph;
  return TammyIcon;
}

export type TammyIcon = ReturnType<typeof icon>;

export const AlertCircle = icon(
  "error",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5.5 M12 16v.5",
);
export const AlertTriangle = icon("warning", "M12 3.5l9.5 17h-19z M12 9.5v4.5 M12 17v.5");
export const ArrowLeft = icon("arrow-left", "M20 12H4 M10 6l-6 6 6 6");
export const ArrowRight = icon("arrow-right", "M4 12h16 M14 6l6 6-6 6");
export const BookOpen = icon("journals", "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4", [14.25, 13.25]);
export const BookOpenCheck = icon(
  "review",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
  [8.75, 8.75],
);
export const Building2 = icon(
  "contacts",
  "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M4.5 20a7.5 7.5 0 0 1 15 0",
  [17.25, 3.25],
);
export const Calculator = icon(
  "calculate",
  "M6 3h12v18H6z M8.5 6h7v3h-7z M9 13h.01 M12 13h.01 M9 16.5h.01 M12 16.5h.01",
  [13.25, 13.25],
);
export const Check = icon("check", "M5 12.5l4.5 4.5L19 7.5");
export const CheckCircle2 = icon(
  "state-reconciled",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12.5l2.5 2.5L16 9.5",
);
export const ChevronDown = icon("chevron-down", "M6 9l6 6 6-6");
export const ChevronLeft = icon("chevron-left", "M15 6l-6 6 6 6");
export const ChevronRight = icon("chevron-right", "M9 6l6 6-6 6");
export const CircleDashed = icon("state-suggested", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z");
export const Download = icon("download", "M12 4v11 M7 10l5 5 5-5 M5 20h14");
export const Eye = icon(
  "eye",
  "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
);
export const EyeOff = icon(
  "eye",
  "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M4 4l16 16",
);
export const FileCheck2 = icon(
  "review",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
  [8.75, 8.75],
);
export const FileInput = icon("upload", "M12 16V5 M7 10l5-5 5 5 M5 20h14");
export const FilePlus2 = icon("add", "M12 5v14 M5 12h14");
export const FileSearch = icon(
  "search",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
);
export const FileText = icon("documents", "M3 6h6l2 2h10v12H3z M3 11h18", [15.25, 13.75]);
export const FlaskConical = icon(
  "info",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 10.5v6 M12 7v.5",
);
export const House = icon(
  "overview",
  "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  [14.75, 5.75],
);
export const Info = icon("info", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 10.5v6 M12 7v.5");
export const KeyRound = icon(
  "vault",
  "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  [10.25, 13.75],
);
export const Landmark = icon(
  "banking",
  "M3 9l9-5 9 5 M5 9v9 M9.5 9v9 M14.5 9v9 M19 9v9 M3 20h18",
  [10.25, 4.75],
);
export const Lightbulb = icon(
  "help",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6 M12 16.5v.5",
);
export const Link2 = icon(
  "link",
  "M10 14l4-4 M8.5 11.5l-2 2a3.5 3.5 0 0 0 5 5l2-2 M15.5 12.5l2-2a3.5 3.5 0 0 0-5-5l-2 2",
);
export const List = icon("journals", "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4", [14.25, 13.25]);
export const ListTree = icon(
  "accounts",
  "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M5 17a3 3 0 0 1 3-3h11 M9 8h6",
  [13.25, 9.25],
);
export const LoaderCircle = icon(
  "sync",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
);
export const LockKeyhole = icon("lock", "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3");
export const Plus = icon("add", "M12 5v14 M5 12h14");
export const RadioTower = icon(
  "link",
  "M10 14l4-4 M8.5 11.5l-2 2a3.5 3.5 0 0 0 5 5l2-2 M15.5 12.5l2-2a3.5 3.5 0 0 0-5-5l-2 2",
);
export const Receipt = icon(
  "receipts",
  "M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z M9 8h6 M9 11h6",
  [13.25, 12.75],
);
export const RefreshCw = icon(
  "sync",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
);
export const RotateCcw = icon(
  "backup",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
  [10.25, 10.25],
);
export const Scale = icon(
  "trial-balance",
  "M12 4v16 M7 20h10 M5 7h14 M5 7l-3 6a3 3 0 0 0 6 0z M19 7l-3 6a3 3 0 0 0 6 0z",
  [10.25, 2.25],
);
export const Search = icon(
  "search",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
);
export const Settings = icon(
  "settings",
  "M4 7h5 M13 7h7 M9 5h4v4H9z M4 12h11 M19 12h1 M15 10h4v4h-4z M4 17h3 M11 17h9 M7 15h4v4H7z",
  [15.25, 10.25],
);
export const ShieldCheck = icon(
  "vault",
  "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  [10.25, 13.75],
);
export const Trash2 = icon("delete", "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6");
export const Upload = icon("upload", "M12 16V5 M7 10l5-5 5 5 M5 20h14");
export const WifiOff = icon(
  "sync",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4 M4 4l16 16",
);
export const X = icon("close", "M6 6l12 12 M18 6L6 18");

// The design system's own names, for new call sites.
export const IconOverview = icon(
  "overview",
  "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  [14.75, 5.75],
);
export const IconAccounts = icon(
  "accounts",
  "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M5 17a3 3 0 0 1 3-3h11 M9 8h6",
  [13.25, 9.25],
);
export const IconJournals = icon(
  "journals",
  "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4",
  [14.25, 13.25],
);
export const IconTrialBalance = icon(
  "trial-balance",
  "M12 4v16 M7 20h10 M5 7h14 M5 7l-3 6a3 3 0 0 0 6 0z M19 7l-3 6a3 3 0 0 0 6 0z",
  [10.25, 2.25],
);
export const IconBanking = icon(
  "banking",
  "M3 9l9-5 9 5 M5 9v9 M9.5 9v9 M14.5 9v9 M19 9v9 M3 20h18",
  [10.25, 4.75],
);
export const IconDocuments = icon("documents", "M3 6h6l2 2h10v12H3z M3 11h18", [15.25, 13.75]);
export const IconInvoices = icon(
  "invoices",
  "M6 3h9l3 3v15H6z M15 3v3h3 M9 10h6 M9 13h6 M9 16h3",
  [13.25, 14.25],
);
export const IconReceipts = icon(
  "receipts",
  "M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z M9 8h6 M9 11h6",
  [13.25, 12.75],
);
export const IconGstBas = icon(
  "gst-bas",
  "M5 3h14v18H5z M7.5 6.5h3v3h-3z M13 8h3 M7.5 11.5h3v3h-3z M13 13h3 M8 18h8",
  [7.25, 6.25],
);
export const IconReports = icon("reports", "M4 20h16 M7 20v-6 M12 20V6 M17 20v-9", [15.25, 5.75]);
export const IconContacts = icon(
  "contacts",
  "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M4.5 20a7.5 7.5 0 0 1 15 0",
  [17.25, 3.25],
);
export const IconSettings = icon(
  "settings",
  "M4 7h5 M13 7h7 M9 5h4v4H9z M4 12h11 M19 12h1 M15 10h4v4h-4z M4 17h3 M11 17h9 M7 15h4v4H7z",
  [15.25, 10.25],
);
export const IconVault = icon(
  "vault",
  "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  [10.25, 13.75],
);
export const IconPeriod = icon("period", "M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5", [13.75, 13.25]);
export const IconCalculate = icon(
  "calculate",
  "M6 3h12v18H6z M8.5 6h7v3h-7z M9 13h.01 M12 13h.01 M9 16.5h.01 M12 16.5h.01",
  [13.25, 13.25],
);
export const IconReview = icon(
  "review",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
  [8.75, 8.75],
);
export const IconBackup = icon(
  "backup",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
  [10.25, 10.25],
);
export const IconAdd = icon("add", "M12 5v14 M5 12h14");
export const IconSubtract = icon("subtract", "M5 12h14");
export const IconClose = icon("close", "M6 6l12 12 M18 6L6 18");
export const IconCheck = icon("check", "M5 12.5l4.5 4.5L19 7.5");
export const IconEdit = icon("edit", "M4 20h4L19 9l-4-4L4 16z M13 7l4 4");
export const IconDelete = icon("delete", "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6");
export const IconSearch = icon(
  "search",
  "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
);
export const IconFilter = icon("filter", "M4 5h16l-6 7v6l-4 2v-8z");
export const IconSort = icon("sort", "M8 4v16 M4 8l4-4 4 4 M16 20V4 M12 16l4 4 4-4");
export const IconDownload = icon("download", "M12 4v11 M7 10l5 5 5-5 M5 20h14");
export const IconUpload = icon("upload", "M12 16V5 M7 10l5-5 5 5 M5 20h14");
export const IconCopy = icon("copy", "M8 8h12v12H8z M4 16V4h12");
export const IconPrint = icon("print", "M7 8V3h10v5 M7 17H4V8h16v9h-3 M7 13h10v8H7z");
export const IconAttach = icon(
  "attach",
  "M15 7l-6.5 6.5a2 2 0 0 0 2.8 2.8L18 9.6a4 4 0 0 0-5.7-5.7L5.6 10.6a6 6 0 0 0 8.5 8.5L19 14",
);
export const IconLink = icon(
  "link",
  "M10 14l4-4 M8.5 11.5l-2 2a3.5 3.5 0 0 0 5 5l2-2 M15.5 12.5l2-2a3.5 3.5 0 0 0-5-5l-2 2",
);
export const IconExternal = icon("external", "M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6");
export const IconLock = icon("lock", "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3");
export const IconUnlock = icon("unlock", "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2");
export const IconEye = icon(
  "eye",
  "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
);
export const IconMore = icon(
  "more",
  "M5 11.25h1.5v1.5H5z M11.25 11.25h1.5v1.5h-1.5z M17.5 11.25h1.5v1.5h-1.5z",
);
export const IconMenu = icon("menu", "M4 7h16 M4 12h16 M4 17h16");
export const IconSync = icon(
  "sync",
  "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
);
export const IconChevronRight = icon("chevron-right", "M9 6l6 6-6 6");
export const IconChevronLeft = icon("chevron-left", "M15 6l-6 6 6 6");
export const IconChevronDown = icon("chevron-down", "M6 9l6 6 6-6");
export const IconChevronUp = icon("chevron-up", "M6 15l6-6 6 6");
export const IconArrowRight = icon("arrow-right", "M4 12h16 M14 6l6 6-6 6");
export const IconArrowLeft = icon("arrow-left", "M20 12H4 M10 6l-6 6 6 6");
export const IconInfo = icon("info", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 10.5v6 M12 7v.5");
export const IconWarning = icon("warning", "M12 3.5l9.5 17h-19z M12 9.5v4.5 M12 17v.5");
export const IconError = icon("error", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5.5 M12 16v.5");
export const IconHelp = icon(
  "help",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6 M12 16.5v.5",
);
export const IconStateSuggested = icon("state-suggested", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z");
export const IconStateReviewed = icon(
  "state-reviewed",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12h8",
);
export const IconStateMatched = icon(
  "state-matched",
  "M4 9h12 M13 6l3 3-3 3 M20 15H8 M11 12l-3 3 3 3",
);
export const IconStateReconciled = icon(
  "state-reconciled",
  "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12.5l2.5 2.5L16 9.5",
);
export const IconStateDraft = icon("state-draft", "M6 3h9l3 3v15H6z M15 3v3h3 M9 12h6 M9 15.5h4");
