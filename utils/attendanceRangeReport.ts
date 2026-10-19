import type { AttendanceDayKind, AttendanceReportData, AttendanceUserReport } from '../types';
import { loadLogo } from './attendanceReport';

/**
 * Attendance PDF for any period, one user or a whole department, with the app's look:
 * ink header band, lime accent, flat soft-colour status cells and summary pills.
 * Data comes from GET /api/fichajes/report?format=json (same source as the CSV).
 */

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Design tokens (tailwind.config.js)
const INK = hex('#0C0C12');
const PAPER = hex('#F4F2EA');
const LIME = hex('#C8F53C');
const MUTED = hex('#474955');
const LINE = hex('#D9D5C7');
const KIND_FILL: Record<AttendanceDayKind, RGB | null> = {
    ok: hex('#dcfce7'),
    incident: hex('#FFF5CC'),
    missing: hex('#FFE3DB'),
    absence: hex('#EEE8FF'),
    weekend: null,
    future: null,
    none: null,
};
const KIND_TEXT: Partial<Record<AttendanceDayKind, RGB>> = {
    ok: hex('#166534'),
    incident: hex('#6B5300'),
    missing: hex('#8A2A14'),
    absence: hex('#3B2A80'),
    weekend: hex('#8A8C96'),
    future: hex('#8A8C96'),
};

const PAGE_W = 210;
const MARGIN = 14;

interface Options {
    companyName?: string;
    logoUrl?: string;
}

const WORK_MODE: Record<'OFFICE' | 'REMOTE' | 'MIXED', string> = { OFFICE: 'Oficina', REMOTE: 'Casa', MIXED: 'Mixta' };

const formatHours = (h: number) => `${h.toFixed(2).replace('.', ',')} h`;

export const downloadAttendanceRangeReport = async (data: AttendanceReportData, options: Options = {}): Promise<void> => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const logo = options.logoUrl ? await loadLogo(options.logoUrl) : null;
    const isDepartment = data.scope.type === 'department';
    const title = isDepartment ? `Informe de asistencia · ${(data.scope as { department: string }).department}` : 'Informe de asistencia';

    const header = () => {
        doc.setFillColor(...INK);
        doc.rect(0, 0, PAGE_W, 30, 'F');
        doc.setFillColor(...LIME);
        doc.rect(0, 30, PAGE_W, 1.6, 'F');
        doc.setTextColor(...PAPER);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(17);
        doc.text(title, MARGIN, 14);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(...LIME);
        doc.text(data.period.label, MARGIN, 22);
        let right = PAGE_W - MARGIN;
        if (logo) {
            try {
                const h = 16;
                const w = Math.min(40, (logo.width / Math.max(1, logo.height)) * h);
                doc.addImage(logo, 'PNG', right - w, 7, w, h);
                right -= w + 4;
            } catch { /* the report is still valid without the logo */ }
        }
        if (options.companyName) {
            doc.setTextColor(...PAPER);
            doc.setFontSize(10);
            doc.text(options.companyName, right, 14, { align: 'right' });
        }
    };

    const summaryPills = (report: AttendanceUserReport, y: number) => {
        const s = report.summary;
        const pills: [string, string, RGB][] = [
            ['Días trabajados', String(s.daysWorked), hex('#EEFBC4')],
            ['Horas', formatHours(s.totalHours), hex('#EEE8FF')],
            ['Sin fichar', String(s.daysAbsent), hex('#FFE3DB')],
            ['Llegadas tarde', String(s.daysLate), hex('#FFF5CC')],
            ['Vacaciones', String(s.daysVacation), hex('#dcfce7')],
            ['Teletrabajo', String(s.daysRemote ?? 0), hex('#EAE7DC')],
        ];
        const gap = 3;
        const w = (PAGE_W - MARGIN * 2 - gap * (pills.length - 1)) / pills.length;
        pills.forEach(([label, value, fill], i) => {
            const x = MARGIN + i * (w + gap);
            doc.setFillColor(...fill);
            doc.setDrawColor(...INK);
            doc.setLineWidth(0.4);
            doc.roundedRect(x, y, w, 15, 3, 3, 'FD');
            doc.setTextColor(...INK);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.text(value, x + 4, y + 7);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...MUTED);
            doc.text(label, x + 4, y + 12);
        });
        return y + 15;
    };

    const userSection = (report: AttendanceUserReport) => {
        header();
        doc.setTextColor(...INK);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text(report.user.name, MARGIN, 42);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...MUTED);
        doc.text([report.user.department, report.user.position].filter(Boolean).join(' · '), MARGIN, 48);
        const y = summaryPills(report, 52);

        autoTable(doc, {
            startY: y + 5,
            margin: { left: MARGIN, right: MARGIN, top: 38, bottom: 18 },
            head: [['Fecha', 'Día', 'Entrada', 'Salida', 'Horas', 'Lugar', 'Estado', 'Observaciones']],
            body: report.days.map(d => [
                d.date.split('-').reverse().join('/'),
                d.dayName,
                d.firstEntry || '–',
                d.lastExit || '–',
                d.hours == null ? '–' : d.hours.toFixed(2).replace('.', ','),
                d.workMode ? WORK_MODE[d.workMode] : '',
                d.status,
                d.observations,
            ]),
            theme: 'plain',
            styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: INK, lineColor: LINE, lineWidth: { bottom: 0.2 } },
            headStyles: { fillColor: INK, textColor: PAPER, fontStyle: 'bold', lineWidth: 0 },
            columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 17 }, 2: { cellWidth: 15 }, 3: { cellWidth: 15 }, 4: { cellWidth: 13, halign: 'right' }, 5: { cellWidth: 15 }, 6: { cellWidth: 27 } },
            didParseCell: (cell) => {
                if (cell.section !== 'body') return;
                const kind = report.days[cell.row.index]?.kind;
                if (!kind) return;
                const text = KIND_TEXT[kind];
                if ((kind === 'weekend' || kind === 'future') && text) cell.cell.styles.textColor = text;
                if (cell.column.index === 6) {
                    const fill = KIND_FILL[kind];
                    if (fill) cell.cell.styles.fillColor = fill;
                    if (text) cell.cell.styles.textColor = text;
                    cell.cell.styles.fontStyle = 'bold';
                }
            },
            didDrawPage: (hook) => {
                if (hook.pageNumber > 1) header();
            },
        });
    };

    // Department: overview page first, then one section per employee
    if (isDepartment && data.reports.length > 1) {
        header();
        doc.setTextColor(...INK);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text(`Resumen · ${data.reports.length} personas`, MARGIN, 42);
        autoTable(doc, {
            startY: 47,
            margin: { left: MARGIN, right: MARGIN, top: 38, bottom: 18 },
            head: [['Empleado', 'Puesto', 'Días trab.', 'Horas', 'Sin fichar', 'Tarde', 'Vacaciones', 'Casa']],
            body: data.reports.map(r => [r.user.name, r.user.position || '', r.summary.daysWorked, formatHours(r.summary.totalHours), r.summary.daysAbsent, r.summary.daysLate, r.summary.daysVacation, r.summary.daysRemote ?? 0]),
            theme: 'plain',
            styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: INK, lineColor: LINE, lineWidth: { bottom: 0.2 } },
            headStyles: { fillColor: INK, textColor: PAPER, fontStyle: 'bold', lineWidth: 0 },
            columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
            didParseCell: (cell) => {
                if (cell.section === 'body' && cell.column.index === 4 && Number(cell.cell.raw) > 0) {
                    cell.cell.styles.fillColor = KIND_FILL.missing!;
                    cell.cell.styles.fontStyle = 'bold';
                }
            },
            didDrawPage: (hook) => { if (hook.pageNumber > 1) header(); },
        });
    }

    data.reports.forEach((report, i) => {
        if (i > 0 || (isDepartment && data.reports.length > 1)) doc.addPage();
        userSection(report);
    });

    // Footer on every page
    const generated = new Date(data.generatedAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.line(MARGIN, 284, PAGE_W - MARGIN, 284);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        doc.text(`Generado el ${generated} · Documento confidencial: contiene datos personales (RGPD). No lo compartas fuera de la empresa.`, MARGIN, 289);
        doc.text(`Página ${p} de ${pages}`, PAGE_W - MARGIN, 289, { align: 'right' });
    }

    doc.save(`${data.fileBase}.pdf`);
};
