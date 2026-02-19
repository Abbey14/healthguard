// ============================
// PDF Generator Service
// Converts a HealthReport into a professional, printable PDF using pdfmake
// ============================

import { Injectable } from '@angular/core';
import { HealthReport } from './report-export.service';
import { todayIST } from '../../shared/utils/date.utils';

@Injectable({ providedIn: 'root' })
export class PdfGeneratorService {

  /**
   * Generate and download a comprehensive health report PDF.
   */
  async generateHealthReport(report: HealthReport): Promise<void> {
    const { pdfMake, fonts } = await this.loadPdfMake();
    const docDef = this.buildDocDefinition(report);
    const fileName = `HealthGuard_Report_${report.patient.name.replace(/\s+/g, '_')}_${todayIST()}.pdf`;
    pdfMake.createPdf(docDef, undefined, fonts).download(fileName);
  }

  /**
   * Generate and return as Blob (for in-app preview).
   */
  async generateHealthReportBlob(report: HealthReport): Promise<Blob> {
    const { pdfMake, fonts } = await this.loadPdfMake();
    const docDef = this.buildDocDefinition(report);
    return new Promise((resolve) => {
      pdfMake.createPdf(docDef, undefined, fonts).getBlob((blob: Blob) => resolve(blob));
    });
  }

  // ==========================================
  // DYNAMIC IMPORT
  // ==========================================

  private async loadPdfMake(): Promise<{ pdfMake: any; fonts: any }> {
    const pdfMakeModule = await import('pdfmake/build/pdfmake');
    const pdfFontsModule = await import('pdfmake/build/vfs_fonts');
    const pdfMake = pdfMakeModule.default || pdfMakeModule;
    const vfs = (pdfFontsModule as any).default?.pdfMake?.vfs || (pdfFontsModule as any).pdfMake?.vfs || (pdfFontsModule as any).default?.vfs;
    if (vfs) (pdfMake as any).vfs = vfs;
    return { pdfMake, fonts: undefined };
  }

  // ==========================================
  // DOCUMENT DEFINITION
  // ==========================================

  private buildDocDefinition(report: HealthReport): any {
    return {
      pageSize: 'A4',
      pageMargins: [40, 70, 40, 55],

      header: {
        columns: [
          { text: 'HealthGuard', style: 'headerBrand', margin: [40, 20, 0, 0] },
          { text: `Generated: ${this.fmtDate(report.generated_at)}`, style: 'headerDate', alignment: 'right', margin: [0, 25, 40, 0] },
        ],
      },

      footer: (currentPage: number, pageCount: number) => ({
        columns: [
          { text: 'HealthGuard — AI-Powered Health Intelligence', style: 'footerText', margin: [40, 15, 0, 0] },
          { text: `Page ${currentPage} of ${pageCount}`, alignment: 'right', style: 'footerText', margin: [0, 15, 40, 0] },
        ],
      }),

      content: [
        this.buildTitleSection(report),
        this.buildPatientSection(report),
        ...this.buildProfileDetailsSection(report),
        this.buildReportsSummary(report),
        ...(report.longitudinal ? [this.buildBiomarkerTrendsSection(report)] : []),
        ...(report.longitudinal?.targets?.length ? [this.buildTargetsSection(report)] : []),
        ...(report.diagnosis ? [this.buildDiagnosisSection(report)] : []),
        ...(report.treatment ? [this.buildTreatmentSection(report)] : []),
        ...(report.adherence ? [this.buildAdherenceSection(report)] : []),
        ...(report.medication_adherence ? [this.buildMedAdherenceSection(report)] : []),
        ...(report.wearable ? [this.buildWearableSection(report)] : []),
        ...(report.body_composition ? [this.buildBodyCompSection(report)] : []),
        this.buildDisclaimer(),
      ],

      styles: {
        headerBrand: { fontSize: 14, bold: true, color: '#3b82f6' },
        headerDate: { fontSize: 9, color: '#94a3b8' },
        footerText: { fontSize: 8, color: '#94a3b8' },
        reportTitle: { fontSize: 22, bold: true, color: '#0f172a', margin: [0, 0, 0, 6] },
        reportSubtitle: { fontSize: 12, color: '#64748b', margin: [0, 0, 0, 16] },
        sectionTitle: { fontSize: 14, bold: true, color: '#1e293b', margin: [0, 18, 0, 8] },
        sectionSubtitle: { fontSize: 10, color: '#64748b', margin: [0, 0, 0, 6] },
        tableHeader: { fontSize: 9, bold: true, color: '#475569', fillColor: '#f1f5f9' },
        tableCell: { fontSize: 9, color: '#1e293b' },
        tableCellMuted: { fontSize: 9, color: '#64748b' },
        improving: { fontSize: 9, color: '#16a34a' },
        worsening: { fontSize: 9, color: '#dc2626' },
        stable: { fontSize: 9, color: '#64748b' },
        badgeGreen: { fontSize: 9, bold: true, color: '#16a34a' },
        badgeRed: { fontSize: 9, bold: true, color: '#dc2626' },
        badgeAmber: { fontSize: 9, bold: true, color: '#d97706' },
        badge: { fontSize: 9, bold: true, color: '#475569' },
        bodyText: { fontSize: 10, color: '#334155', lineHeight: 1.4 },
        smallText: { fontSize: 9, color: '#64748b' },
        disclaimer: { fontSize: 8, color: '#94a3b8', italics: true, margin: [0, 25, 0, 0] },
      },

      defaultStyle: { fontSize: 10 },
    };
  }

  // ==========================================
  // SECTION BUILDERS
  // ==========================================

  private buildTitleSection(report: HealthReport): any {
    return {
      stack: [
        { text: 'Comprehensive Health Report', style: 'reportTitle' },
        { text: `Prepared for ${report.patient.name}  ·  ${this.fmtDate(report.generated_at)}`, style: 'reportSubtitle' },
        this.hr(),
      ],
    };
  }

  private buildPatientSection(report: HealthReport): any {
    const p = report.patient;
    const info: string[] = [];
    if (p.age) info.push(`Age: ${p.age}`);
    if (p.gender) info.push(`Gender: ${this.cap(p.gender)}`);
    if (p.blood_type) info.push(`Blood Type: ${p.blood_type}`);
    if (p.height_cm) info.push(`Height: ${p.height_cm} cm`);
    if (p.weight_kg) info.push(`Weight: ${p.weight_kg} kg`);
    if (p.bmi) info.push(`BMI: ${p.bmi}`);
    if (!info.length) return {};
    return {
      columns: info.map(i => ({ text: i, style: 'bodyText', width: '*' })),
      margin: [0, 0, 0, 12] as [number, number, number, number],
    };
  }

  private buildProfileDetailsSection(report: HealthReport): any[] {
    const pd = report.profile_details;
    if (!pd) return [];
    const sections: any[] = [];

    // Medical conditions
    if (pd.conditions.length) {
      sections.push({
        stack: [
          { text: 'Medical Conditions', style: 'sectionTitle' },
          {
            table: {
              headerRows: 1,
              widths: ['*', 'auto', 'auto'],
              body: [
                [
                  { text: 'Condition', style: 'tableHeader' },
                  { text: 'Status', style: 'tableHeader' },
                  { text: 'Severity', style: 'tableHeader' },
                ],
                ...pd.conditions.map(c => [
                  { text: c.name, style: 'tableCell' },
                  { text: this.cap(c.status), style: 'tableCellMuted' },
                  { text: c.severity ? this.cap(c.severity) : '-', style: 'tableCellMuted' },
                ]),
              ],
            },
            layout: this.tableLayout(),
          },
        ],
      });
    }

    // Current medications
    if (pd.medications.length) {
      sections.push({
        stack: [
          { text: 'Current Medications', style: 'sectionTitle' },
          {
            ul: pd.medications.map(m => ({
              text: [
                { text: m.name, bold: true },
                m.dosage ? { text: ` — ${m.dosage}` } : {},
                m.frequency ? { text: ` (${m.frequency})`, color: '#64748b' } : {},
              ],
              margin: [0, 2, 0, 2] as [number, number, number, number],
            })),
            style: 'bodyText',
          },
        ],
      });
    }

    // Allergies
    if (pd.allergies.length) {
      sections.push({
        stack: [
          { text: 'Known Allergies', style: 'sectionTitle' },
          {
            ul: pd.allergies.map(a => ({
              text: [
                { text: a.allergen, bold: true },
                a.type ? { text: ` (${a.type})` } : {},
                a.severity ? { text: ` — ${this.cap(a.severity)}`, color: a.severity === 'severe' ? '#dc2626' : '#64748b' } : {},
              ],
              margin: [0, 2, 0, 2] as [number, number, number, number],
            })),
            style: 'bodyText',
          },
        ],
      });
    }

    return sections;
  }

  private buildReportsSummary(report: HealthReport): any {
    if (!report.reports_summary.total_reports) return {};
    return {
      stack: [
        { text: 'Blood Reports History', style: 'sectionTitle' },
        {
          table: {
            headerRows: 1,
            widths: ['auto', '*', 'auto', 'auto'],
            body: [
              [
                { text: 'Date', style: 'tableHeader' },
                { text: 'Report', style: 'tableHeader' },
                { text: 'Lab', style: 'tableHeader' },
                { text: 'Type', style: 'tableHeader' },
              ],
              ...report.reports_summary.reports.map(r => [
                { text: this.fmtDate(r.date), style: 'tableCell' },
                { text: r.name, style: 'tableCell' },
                { text: r.lab || '-', style: 'tableCellMuted' },
                { text: r.type || '-', style: 'tableCellMuted' },
              ]),
            ],
          },
          layout: this.tableLayout(),
        },
      ],
    };
  }

  private buildBiomarkerTrendsSection(report: HealthReport): any {
    const l = report.longitudinal!;

    // Sort: worsening first, then improving, then stable
    const sortedBiomarkers = [...l.biomarkers].sort((a, b) => {
      const order: Record<string, number> = { worsening: 0, improving: 1, stable: 2, insufficient_data: 3 };
      return (order[a.trend] ?? 4) - (order[b.trend] ?? 4);
    });

    return {
      stack: [
        { text: 'Biomarker Trends', style: 'sectionTitle' },
        {
          text: `${l.report_count} reports · ${this.fmtDate(l.date_range_start || '')} to ${this.fmtDate(l.date_range_end || '')} · ${l.improving_count} improving · ${l.worsening_count} need attention`,
          style: 'sectionSubtitle',
        },
        sortedBiomarkers.length > 0 ? {
          table: {
            headerRows: 1,
            widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Biomarker', style: 'tableHeader' },
                { text: 'Latest', style: 'tableHeader', alignment: 'center' },
                { text: 'Previous', style: 'tableHeader', alignment: 'center' },
                { text: 'Unit', style: 'tableHeader' },
                { text: 'Change', style: 'tableHeader', alignment: 'center' },
                { text: 'Status', style: 'tableHeader' },
              ],
              ...sortedBiomarkers.slice(0, 40).map(b => [
                { text: b.name, style: 'tableCell' },
                { text: `${b.latest_value}`, style: 'tableCell', alignment: 'center' },
                { text: b.previous_value != null ? `${b.previous_value}` : '-', style: 'tableCell', alignment: 'center' },
                { text: b.unit || '', style: 'tableCellMuted' },
                {
                  text: b.change_percent != null ? `${b.change_percent >= 0 ? '+' : ''}${b.change_percent.toFixed(1)}%` : '-',
                  style: b.trend === 'improving' ? 'improving' : b.trend === 'worsening' ? 'worsening' : 'stable',
                  alignment: 'center',
                },
                {
                  text: b.trend === 'improving' ? 'Improving' : b.trend === 'worsening' ? 'Worsening' : b.trend === 'stable' ? 'Stable' : '-',
                  style: b.trend === 'improving' ? 'badgeGreen' : b.trend === 'worsening' ? 'badgeRed' : 'badge',
                },
              ]),
            ],
          },
          layout: this.tableLayout(),
        } : { text: 'No trend data available', style: 'smallText' },
      ],
    };
  }

  private buildTargetsSection(report: HealthReport): any {
    const targets = report.longitudinal?.targets || [];
    if (!targets.length) return {};

    return {
      stack: [
        { text: 'Treatment Targets Progress', style: 'sectionTitle' },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Biomarker', style: 'tableHeader' },
                { text: 'Baseline', style: 'tableHeader', alignment: 'center' },
                { text: 'Current', style: 'tableHeader', alignment: 'center' },
                { text: 'Target', style: 'tableHeader', alignment: 'center' },
                { text: 'Progress', style: 'tableHeader', alignment: 'center' },
                { text: 'Status', style: 'tableHeader' },
              ],
              ...targets.map(t => [
                { text: t.name, style: 'tableCell' },
                { text: `${t.baseline_value}`, style: 'tableCell', alignment: 'center' },
                { text: t.latest_value != null ? `${t.latest_value}` : '-', style: 'tableCell', alignment: 'center' },
                { text: t.target_value != null ? `${t.target_direction === 'lower' ? '<' : '>'}${t.target_value}` : '-', style: 'tableCell', alignment: 'center' },
                {
                  text: t.progress_pct != null ? `${t.progress_pct}%` : '-',
                  style: (t.progress_pct || 0) >= 75 ? 'badgeGreen' : (t.progress_pct || 0) >= 25 ? 'badgeAmber' : 'badgeRed',
                  alignment: 'center',
                },
                {
                  text: this.cap(t.status),
                  style: t.status === 'achieved' ? 'badgeGreen' : t.status === 'worsened' ? 'badgeRed' : 'badge',
                },
              ]),
            ],
          },
          layout: this.tableLayout(),
        },
      ],
    };
  }

  private buildDiagnosisSection(report: HealthReport): any {
    const d = report.diagnosis!;
    return {
      stack: [
        { text: 'Diagnosis Summary', style: 'sectionTitle' },
        { text: `Last analysis: ${this.fmtDate(d.date)} · Urgency: ${this.cap(d.urgency_level)}`, style: 'sectionSubtitle' },
        d.summary ? { text: d.summary, style: 'bodyText', margin: [0, 0, 0, 8] as [number, number, number, number] } : {},
        d.findings?.length ? {
          table: {
            headerRows: 1,
            widths: ['*', 'auto', 'auto'],
            body: [
              [
                { text: 'Finding', style: 'tableHeader' },
                { text: 'Severity', style: 'tableHeader' },
                { text: 'Category', style: 'tableHeader' },
              ],
              ...d.findings.slice(0, 25).map(f => [
                {
                  stack: [
                    { text: f.title, bold: true, fontSize: 9, color: '#1e293b' },
                    f.details ? { text: f.details.substring(0, 200) + (f.details.length > 200 ? '...' : ''), fontSize: 8, color: '#64748b', margin: [0, 2, 0, 0] as [number, number, number, number] } : {},
                  ],
                },
                {
                  text: this.cap(f.severity),
                  style: f.severity === 'critical' || f.severity === 'severe' ? 'badgeRed' : f.severity === 'moderate' ? 'badgeAmber' : 'badge',
                },
                { text: f.category?.replace(/_/g, ' ') || '-', style: 'tableCellMuted' },
              ]),
            ],
          },
          layout: this.tableLayout(),
        } : {},
        // Recommended tests
        ...(d.recommended_tests?.length ? [
          { text: 'Recommended Tests', bold: true, fontSize: 10, color: '#475569', margin: [0, 10, 0, 4] as [number, number, number, number] },
          { ul: d.recommended_tests, style: 'bodyText' },
        ] : []),
        // Recommended actions
        ...(d.recommended_actions?.length ? [
          { text: 'Recommended Actions', bold: true, fontSize: 10, color: '#475569', margin: [0, 8, 0, 4] as [number, number, number, number] },
          { ul: d.recommended_actions, style: 'bodyText' },
        ] : []),
      ],
    };
  }

  private buildTreatmentSection(report: HealthReport): any {
    const t = report.treatment!;

    // Health score projection
    const hspBlock = t.health_score_projection ? {
      text: `Health Score: ${t.health_score_projection.current} → ${t.health_score_projection.projected_3_months} (3 mo) → ${t.health_score_projection.projected_6_months} (6 mo)`,
      bold: true, fontSize: 11, color: '#16a34a', margin: [0, 0, 0, 8] as [number, number, number, number],
    } : {};

    // Group items by tier
    const tierGroups = new Map<string, typeof t.findings_treated>();
    for (const ft of t.findings_treated) {
      const label = ft.tier_label || `Tier ${ft.tier}`;
      if (!tierGroups.has(label)) tierGroups.set(label, []);
      tierGroups.get(label)!.push(ft);
    }

    const tierBlocks = [...tierGroups.entries()].map(([label, items]) => ({
      stack: [
        { text: label, bold: true, fontSize: 11, color: '#475569', margin: [0, 8, 0, 4] as [number, number, number, number] },
        ...items.map(ft => ({
          stack: [
            { text: ft.finding, bold: true, fontSize: 10, color: '#1e293b', margin: [0, 4, 0, 2] as [number, number, number, number] },
            {
              text: `Current: ${ft.current_value} → Target: ${ft.target_value} · Timeline: ${ft.expected_timeline}`,
              fontSize: 9, color: '#64748b', margin: [0, 0, 0, 4] as [number, number, number, number],
            },
            // Supplements
            ...(ft.supplements.length ? [{
              ul: ft.supplements.map(s => ({
                text: [
                  { text: `${s.name}`, bold: true },
                  { text: ` — ${s.dosage}` },
                  { text: ` (${s.timing})`, color: '#64748b' },
                ],
              })),
              fontSize: 9, margin: [10, 0, 0, 2] as [number, number, number, number],
            }] : []),
            // Medications
            ...(ft.medications.length ? [{
              ul: ft.medications.map(m => ({
                text: [
                  { text: `${m.name}`, bold: true },
                  { text: ` — ${m.dosage}` },
                  { text: ` (${m.timing})`, color: '#64748b' },
                ],
              })),
              fontSize: 9, margin: [10, 0, 0, 2] as [number, number, number, number],
            }] : []),
            // Lifestyle
            ...(ft.lifestyle.length ? [{
              ul: ft.lifestyle.map(l => ({
                text: `${l.action} (${l.frequency})`,
              })),
              fontSize: 9, color: '#64748b', margin: [10, 0, 0, 2] as [number, number, number, number],
            }] : []),
          ],
        })),
      ],
    }));

    return {
      stack: [
        { text: 'Treatment Plan', style: 'sectionTitle' },
        { text: `Finalized: ${this.fmtDate(t.date)}${t.total_monthly_cost ? ' · Est. ' + t.total_monthly_cost + '/mo' : ''}`, style: 'sectionSubtitle' },
        t.overall_summary ? { text: t.overall_summary, style: 'bodyText', margin: [0, 0, 0, 8] as [number, number, number, number] } : {},
        hspBlock,
        ...tierBlocks,
        // Retest schedule
        ...(t.retest_schedule?.length ? [
          { text: 'Retest Schedule', bold: true, fontSize: 11, color: '#475569', margin: [0, 10, 0, 4] as [number, number, number, number] },
          {
            table: {
              headerRows: 1,
              widths: ['*', 'auto', '*'],
              body: [
                [
                  { text: 'Test', style: 'tableHeader' },
                  { text: 'When', style: 'tableHeader' },
                  { text: 'Why', style: 'tableHeader' },
                ],
                ...t.retest_schedule.map(r => [
                  { text: r.test, style: 'tableCell' },
                  { text: r.when, style: 'tableCell' },
                  { text: r.why, style: 'tableCellMuted' },
                ]),
              ],
            },
            layout: this.tableLayout(),
          },
        ] : []),
        // Doctor visits
        ...(t.doctor_visits?.length ? [
          { text: 'Recommended Doctor Visits', bold: true, fontSize: 11, color: '#475569', margin: [0, 10, 0, 4] as [number, number, number, number] },
          {
            table: {
              headerRows: 1,
              widths: ['auto', '*', 'auto'],
              body: [
                [
                  { text: 'Specialist', style: 'tableHeader' },
                  { text: 'Reason', style: 'tableHeader' },
                  { text: 'Urgency', style: 'tableHeader' },
                ],
                ...t.doctor_visits.map(d => [
                  { text: d.specialist, style: 'tableCell' },
                  { text: d.reason, style: 'tableCell' },
                  { text: this.cap(d.urgency), style: d.urgency === 'urgent' || d.urgency === 'soon' ? 'badgeAmber' : 'badge' },
                ]),
              ],
            },
            layout: this.tableLayout(),
          },
        ] : []),
      ],
    };
  }

  private buildAdherenceSection(report: HealthReport): any {
    const a = report.adherence!;
    const cats = a.categories.filter(c => c.pct != null);

    return {
      stack: [
        { text: 'Treatment Adherence', style: 'sectionTitle' },
        { text: `${a.days_tracked} days tracked · Current streak: ${a.current_streak} days`, style: 'sectionSubtitle' },
        {
          columns: [
            {
              stack: [
                {
                  text: `${a.overall_pct}%`,
                  fontSize: 28, bold: true,
                  color: a.overall_pct >= 80 ? '#16a34a' : a.overall_pct >= 50 ? '#d97706' : '#dc2626',
                },
                { text: 'Overall Adherence', style: 'smallText' },
              ],
              width: 120,
            },
            {
              stack: [
                { text: 'By Category:', bold: true, fontSize: 10, margin: [0, 0, 0, 4] as [number, number, number, number] },
                ...cats.map(c => ({ text: `${c.name}: ${c.pct}%`, style: 'bodyText' })),
              ],
              width: '*',
            },
          ],
          margin: [0, 0, 0, 8] as [number, number, number, number],
        },
      ],
    };
  }

  private buildMedAdherenceSection(report: HealthReport): any {
    const ma = report.medication_adherence!;

    const medRows = ma.per_medication.map(m => [
      { text: m.name, style: 'tableCell' },
      {
        text: `${m.adherence_pct}%`,
        style: 'tableCell',
        color: m.adherence_pct >= 80 ? '#16a34a' : m.adherence_pct >= 50 ? '#d97706' : '#dc2626',
        bold: true,
      },
      { text: `${m.taken}`, style: 'tableCell' },
      { text: `${m.missed}`, style: 'tableCell' },
      { text: `${m.streak}d`, style: 'tableCell' },
      { text: m.active_incidents > 0 ? `${m.active_incidents} issue${m.active_incidents > 1 ? 's' : ''}` : '-', style: 'tableCell' },
    ]);

    const stack: any[] = [
      { text: 'Medication Adherence (30 Days)', style: 'sectionTitle' },
    ];

    if (medRows.length > 0) {
      stack.push({
        table: {
          headerRows: 1,
          widths: ['*', 50, 40, 40, 40, 60],
          body: [
            [
              { text: 'Medication', style: 'tableHeader' },
              { text: 'Adherence', style: 'tableHeader' },
              { text: 'Taken', style: 'tableHeader' },
              { text: 'Missed', style: 'tableHeader' },
              { text: 'Streak', style: 'tableHeader' },
              { text: 'Issues', style: 'tableHeader' },
            ],
            ...medRows,
          ],
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      });
    }

    if (ma.active_incidents.length > 0) {
      stack.push({ text: 'Active Side Effects / Issues:', bold: true, fontSize: 10, margin: [0, 4, 0, 4] as [number, number, number, number] });
      for (const inc of ma.active_incidents) {
        stack.push({
          text: `• ${inc.medication_name}: ${inc.type.replace(/_/g, ' ')} (${inc.severity}) — ${inc.description.substring(0, 120)}`,
          style: 'bodyText',
          margin: [8, 0, 0, 2] as [number, number, number, number],
        });
      }
    }

    return { stack };
  }

  private buildWearableSection(report: HealthReport): any {
    const w = report.wearable!;
    const avgs = w.averages;
    const metrics: string[] = [];
    if (avgs.sleep_hours) metrics.push(`Avg Sleep: ${avgs.sleep_hours}h`);
    if (avgs.resting_hr) metrics.push(`Avg Resting HR: ${avgs.resting_hr} bpm`);
    if (avgs.steps) metrics.push(`Avg Steps: ${avgs.steps.toLocaleString()}`);
    if (avgs.spo2) metrics.push(`Avg SpO2: ${avgs.spo2}%`);
    if (avgs.stress) metrics.push(`Avg Stress: ${avgs.stress}/100`);
    if (avgs.active_minutes) metrics.push(`Avg Active Min: ${avgs.active_minutes}`);

    return {
      stack: [
        { text: 'Wearable Data Summary', style: 'sectionTitle' },
        { text: `${w.days_logged} days of data`, style: 'sectionSubtitle' },
        metrics.length > 0 ? {
          columns: metrics.map(m => ({ text: m, style: 'bodyText', width: '*' })),
          margin: [0, 0, 0, 8] as [number, number, number, number],
        } : { text: 'No wearable averages available', style: 'smallText' },
      ],
    };
  }

  private buildBodyCompSection(report: HealthReport): any {
    const bc = report.body_composition!;
    const latest = bc.latest;
    if (!latest) return {};

    const rows: [string, string][] = [];
    if (latest.weight_kg) rows.push(['Weight', `${latest.weight_kg} kg`]);
    if (latest.bmi) rows.push(['BMI', `${latest.bmi}`]);
    if (latest.body_fat_percent) rows.push(['Body Fat', `${latest.body_fat_percent}%`]);
    if (latest.muscle_mass_kg) rows.push(['Muscle Mass', `${latest.muscle_mass_kg} kg`]);
    if (latest.visceral_fat_level) rows.push(['Visceral Fat', `${latest.visceral_fat_level}`]);
    if (latest.body_water_percent) rows.push(['Body Water', `${latest.body_water_percent}%`]);

    if (bc.trend) {
      rows.push(['', '']);
      rows.push(['Weight Change', `${bc.trend.weight_change > 0 ? '+' : ''}${bc.trend.weight_change.toFixed(1)} kg`]);
      rows.push(['Body Fat Change', `${bc.trend.fat_change > 0 ? '+' : ''}${bc.trend.fat_change.toFixed(1)}%`]);
    }

    return {
      stack: [
        { text: 'Body Composition', style: 'sectionTitle' },
        { text: `${bc.scans} scans recorded · Latest: ${this.fmtDate(latest.measured_at || latest.created_at)}`, style: 'sectionSubtitle' },
        rows.length > 0 ? {
          table: {
            widths: [120, '*'],
            body: rows.map(([label, value]) => [
              { text: label, style: 'tableCell', bold: !!label },
              { text: value, style: 'tableCell' },
            ]),
          },
          layout: 'noBorders',
        } : {},
      ],
    };
  }

  private buildDisclaimer(): any {
    return {
      stack: [
        this.hr(),
        {
          text: 'DISCLAIMER: This report is generated by HealthGuard, an AI-powered health monitoring platform. It is intended for informational purposes only and should NOT be considered medical advice. Always consult with a qualified healthcare professional before making any health-related decisions. AI-generated diagnoses and treatment suggestions are not a substitute for professional medical evaluation.',
          style: 'disclaimer',
        },
        {
          text: `Report generated by HealthGuard v1.0 · ${new Date().toISOString()}`,
          style: 'disclaimer',
          margin: [0, 4, 0, 0] as [number, number, number, number],
        },
      ],
    };
  }

  // ==========================================
  // UTILITIES
  // ==========================================

  private hr(): any {
    return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: '#e2e8f0' }], margin: [0, 8, 0, 8] };
  }

  private tableLayout(): any {
    return {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0,
      hLineColor: () => '#e2e8f0',
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    };
  }

  private fmtDate(dateStr: string): string {
    if (!dateStr) return '-';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch { return dateStr; }
  }

  private cap(str: string): string {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
  }
}
