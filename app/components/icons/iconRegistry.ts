import {
 ArrowLeftRight, BookOpen, Building2, CalendarDays, ChartNoAxesCombined,
 ClipboardCheck, Code2, CreditCard, FileChartColumn, Files, FileSpreadsheet,
 FileText, History, Image, Landmark, LayoutDashboard, LifeBuoy, ListChecks,
 MessageCircle, PiggyBank, Receipt, Repeat2, Settings2, ShieldCheck, Tag,
 Table2, Upload, UserRound, Users, Workflow,
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';

/**
 * BankVerto's single semantic icon vocabulary, curated using Better Icons.
 * Keep named Lucide imports (no dynamic namespace or runtime Iconify calls).
 * Brand assets in Brand.tsx are deliberately excluded.
 */
export const productIcons = {
 overview:LayoutDashboard,
 statements:Files,
 statement:FileText,
 transactions:ArrowLeftRight,
 analytics:ChartNoAxesCombined,
 accounts:Landmark,
 assistant:MessageCircle,
 budgets:PiggyBank,
 subscriptions:CalendarDays,
 merchantMemory:Tag,
 clients:Users,
 review:ClipboardCheck,
 reconciliation:ListChecks,
 invoices:Receipt,
 rules:Workflow,
 ledger:BookOpen,
 reports:FileChartColumn,
 audit:History,
 portal:UserRound,
 workspace:Building2,
 personal:UserRound,
 settings:Settings2,
 support:LifeBuoy,
 admin:ShieldCheck,
 switchWorkspace:Repeat2,
 upload:Upload,
 billing:CreditCard,
 table:Table2,
 csv:Table2,
 excel:FileSpreadsheet,
 bankExport:Code2,
 image:Image,
} as const satisfies Record<string,LucideIcon>;

export type ProductIconKey=keyof typeof productIcons;

export const routeIconKeys = {
 '/dashboard':'overview',
 '/statements':'statements',
 '/transactions':'transactions',
 '/analytics':'analytics',
 '/accounts':'accounts',
 '/assistant':'assistant',
 '/budgets':'budgets',
 '/plan':'budgets',
 '/ca/books':'reconciliation',
 '/ca/tally':'ledger',
 '/subscriptions':'subscriptions',
 '/merchant-memory':'merchantMemory',
 '/reports':'reports',
 '/upload':'upload',
 '/billing':'billing',
 '/billing/upgrade':'billing',
 '/settings':'settings',
 '/support':'support',
 '/admin':'admin',
 '/ca':'overview',
 '/ca/clients':'clients',
 '/ca/documents':'statements',
 '/ca/review':'review',
 '/ca/reconciliation':'reconciliation',
 '/ca/invoices':'invoices',
 '/ca/rules':'rules',
 '/ca/ledger':'ledger',
 '/ca/reports':'reports',
 '/ca/audit':'audit',
 '/ca/portal':'portal',
 '/ca/upload':'upload',
 '/ca/billing':'billing',
 '/ca/billing/upgrade':'billing',
 '/ca/settings':'settings',
 '/ca/support':'support',
} as const satisfies Record<string,ProductIconKey>;

export function iconForRoute(route:string):LucideIcon{
 const key=routeIconKeys[route as keyof typeof routeIconKeys];
 return productIcons[key||'statements'];
}

export const statementFormatIcons={
 PDF:productIcons.statement,
 CSV:productIcons.csv,
 'XLS / XLSX':productIcons.excel,
 'OFX / QFX':productIcons.bankExport,
 'camt.053':productIcons.bankExport,
 MT940:productIcons.bankExport,
 'JPG / PNG':productIcons.image,
} as const satisfies Record<string,LucideIcon>;
