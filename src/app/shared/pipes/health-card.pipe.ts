import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { marked } from 'marked';

/**
 * Enhanced markdown pipe that also renders HEALTH_CARD blocks
 * as rich visual components within chat messages.
 */
@Pipe({ name: 'healthCard', standalone: true })
export class HealthCardPipe implements PipeTransform {
  constructor(private sanitizer: DomSanitizer) {
    marked.setOptions({ breaks: true, gfm: true });
  }

  transform(value: string | null | undefined): SafeHtml {
    if (!value) return '';

    // Process health cards first, then markdown for surrounding text
    let processed = value;

    // Extract and render all HEALTH_CARD blocks
    processed = processed.replace(
      /<!--HEALTH_CARD:(INFO|COMPARE|FLOW|RANGE|RISK)\n([\s\S]*?)END_CARD-->/g,
      (_match, type: string, body: string) => {
        try {
          switch (type) {
            case 'INFO': return this.renderInfoCard(body);
            case 'COMPARE': return this.renderCompareCard(body);
            case 'FLOW': return this.renderFlowCard(body);
            case 'RANGE': return this.renderRangeCard(body);
            case 'RISK': return this.renderRiskCard(body);
            default: return '';
          }
        } catch (err) {
          console.warn('[HealthCardPipe] Failed to render card:', err);
          return '';
        }
      },
    );

    // Now render remaining markdown
    const html = marked.parse(processed) as string;
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }

  // ============================
  // INFO CARD
  // ============================
  private renderInfoCard(body: string): string {
    const title = this.extractField(body, 'title');
    const emoji = this.extractField(body, 'emoji') || '💡';
    const sections = this.extractSections(body);

    const sectionColors = ['#eff6ff', '#f0fdf4', '#fefce8', '#fdf2f8', '#f5f3ff'];
    const sectionBorders = ['#bfdbfe', '#bbf7d0', '#fef08a', '#fbcfe8', '#ddd6fe'];

    let sectionsHtml = '';
    sections.forEach((section, i) => {
      const bgColor = sectionColors[i % sectionColors.length];
      const borderColor = sectionBorders[i % sectionBorders.length];
      sectionsHtml += `
        <div style="background:${bgColor};border-left:3px solid ${borderColor};padding:10px 14px;border-radius:6px;margin-bottom:8px;">
          <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:4px;">${this.escapeHtml(section.heading)}</div>
          <div style="font-size:13px;color:#4b5563;line-height:1.5;">${this.escapeHtml(section.content)}</div>
        </div>`;
    });

    return `
<div style="background:white;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
  <div style="background:linear-gradient(135deg,#2563eb,#7c3aed);padding:14px 16px;display:flex;align-items:center;gap:10px;">
    <span style="font-size:24px;">${emoji}</span>
    <span style="color:white;font-weight:700;font-size:15px;">${this.escapeHtml(title)}</span>
  </div>
  <div style="padding:14px;">${sectionsHtml}</div>
</div>`;
  }

  // ============================
  // COMPARISON CARD
  // ============================
  private renderCompareCard(body: string): string {
    const title = this.extractField(body, 'title');
    const columns = this.extractColumns(body);

    const colWidth = Math.floor(100 / Math.max(columns.length, 1));

    let columnsHtml = '';
    for (const col of columns) {
      const statusColor = col.status === 'good' ? '#16a34a'
        : col.status === 'warning' ? '#d97706'
        : col.status === 'bad' ? '#dc2626'
        : '#6b7280';
      const statusBg = col.status === 'good' ? '#f0fdf4'
        : col.status === 'warning' ? '#fffbeb'
        : col.status === 'bad' ? '#fef2f2'
        : '#f9fafb';

      let pointsHtml = '';
      for (const point of col.points) {
        pointsHtml += `<div style="font-size:12px;color:#4b5563;padding:4px 0;border-bottom:1px solid #f3f4f6;">• ${this.escapeHtml(point)}</div>`;
      }

      columnsHtml += `
        <div style="flex:1;min-width:0;background:${statusBg};border-radius:8px;padding:12px;border:1px solid ${statusColor}22;">
          <div style="font-size:13px;font-weight:700;color:${statusColor};margin-bottom:8px;text-align:center;">${this.escapeHtml(col.name)}</div>
          ${pointsHtml}
        </div>`;
    }

    return `
<div style="background:white;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
  <div style="background:#f8fafc;padding:12px 16px;border-bottom:1px solid #e5e7eb;">
    <span style="font-weight:700;font-size:14px;color:#1f2937;">⚖️ ${this.escapeHtml(title)}</span>
  </div>
  <div style="padding:14px;display:flex;gap:12px;flex-wrap:wrap;">${columnsHtml}</div>
</div>`;
  }

  // ============================
  // FLOW CARD
  // ============================
  private renderFlowCard(body: string): string {
    const title = this.extractField(body, 'title');
    const steps = this.extractListField(body, 'steps');

    let stepsHtml = '';
    steps.forEach((step, i) => {
      const isLast = i === steps.length - 1;
      const color = isLast ? '#dc2626' : '#2563eb';
      const bg = isLast ? '#fef2f2' : '#eff6ff';
      const border = isLast ? '#fecaca' : '#bfdbfe';

      stepsHtml += `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:${isLast ? '0' : '4px'};">
          <div style="width:28px;height:28px;border-radius:50%;background:${color};color:white;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${i + 1}</div>
          <div style="flex:1;background:${bg};border:1px solid ${border};border-radius:8px;padding:8px 12px;font-size:13px;color:#374151;">${this.escapeHtml(step)}</div>
        </div>`;
      if (!isLast) {
        stepsHtml += `<div style="width:28px;display:flex;justify-content:center;margin-bottom:4px;"><svg width="12" height="16" viewBox="0 0 12 16"><path d="M6 0v12M2 8l4 4 4-4" stroke="${color}" stroke-width="2" fill="none"/></svg></div>`;
      }
    });

    return `
<div style="background:white;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
  <div style="background:#f8fafc;padding:12px 16px;border-bottom:1px solid #e5e7eb;">
    <span style="font-weight:700;font-size:14px;color:#1f2937;">🔄 ${this.escapeHtml(title)}</span>
  </div>
  <div style="padding:14px;">${stepsHtml}</div>
</div>`;
  }

  // ============================
  // RANGE INDICATOR CARD
  // ============================
  private renderRangeCard(body: string): string {
    const title = this.extractField(body, 'title');
    const value = parseFloat(this.extractField(body, 'value') || '0');
    const unit = this.extractField(body, 'unit') || '';
    const zones = this.extractZones(body);

    if (zones.length === 0) return '';

    const totalMin = Math.min(...zones.map(z => z.min));
    const totalMax = Math.max(...zones.map(z => z.max));
    const totalRange = totalMax - totalMin;

    // Build the range bar
    let barHtml = '';
    for (const zone of zones) {
      const widthPct = ((zone.max - zone.min) / totalRange) * 100;
      const colorMap: Record<string, string> = {
        green: '#22c55e', yellow: '#f59e0b', orange: '#f97316', red: '#ef4444', blue: '#3b82f6',
      };
      const bgColor = colorMap[zone.color] || '#94a3b8';

      barHtml += `<div style="width:${widthPct}%;height:24px;background:${bgColor};position:relative;display:flex;align-items:center;justify-content:center;">
        <span style="font-size:9px;color:white;font-weight:600;white-space:nowrap;">${this.escapeHtml(zone.label)}</span>
      </div>`;
    }

    // Calculate marker position
    const clampedValue = Math.max(totalMin, Math.min(totalMax, value));
    const markerPct = ((clampedValue - totalMin) / totalRange) * 100;

    // Determine which zone the value is in
    const valueZone = zones.find(z => value >= z.min && value < z.max) || zones[zones.length - 1];
    const zoneColorMap: Record<string, string> = {
      green: '#16a34a', yellow: '#d97706', orange: '#ea580c', red: '#dc2626', blue: '#2563eb',
    };
    const valueColor = zoneColorMap[valueZone.color] || '#64748b';

    return `
<div style="background:white;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
  <div style="background:#f8fafc;padding:12px 16px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;">
    <span style="font-weight:700;font-size:14px;color:#1f2937;">📊 ${this.escapeHtml(title)}</span>
    <span style="font-size:18px;font-weight:800;color:${valueColor};">${value} <span style="font-size:12px;font-weight:500;color:#6b7280;">${this.escapeHtml(unit)}</span></span>
  </div>
  <div style="padding:16px;">
    <div style="position:relative;">
      <div style="display:flex;border-radius:12px;overflow:hidden;">${barHtml}</div>
      <div style="position:absolute;top:-6px;left:${markerPct}%;transform:translateX(-50%);width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:8px solid ${valueColor};"></div>
      <div style="position:absolute;top:-24px;left:${markerPct}%;transform:translateX(-50%);background:${valueColor};color:white;font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;white-space:nowrap;">${value}</div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:8px;">
      ${zones.map(z => `<span style="font-size:10px;color:#9ca3af;">${z.min}</span>`).join('')}
      <span style="font-size:10px;color:#9ca3af;">${totalMax}</span>
    </div>
  </div>
</div>`;
  }

  // ============================
  // RISK FACTOR CARD
  // ============================
  private renderRiskCard(body: string): string {
    const title = this.extractField(body, 'title');
    const factors = this.extractFactors(body);
    const level = this.extractField(body, 'level') || 'unknown';

    const levelColors: Record<string, { bg: string; text: string; label: string }> = {
      low: { bg: '#f0fdf4', text: '#16a34a', label: 'Low Risk' },
      moderate: { bg: '#fffbeb', text: '#d97706', label: 'Moderate Risk' },
      high: { bg: '#fef2f2', text: '#dc2626', label: 'High Risk' },
      unknown: { bg: '#f9fafb', text: '#6b7280', label: 'Unknown' },
    };
    const lc = levelColors[level] || levelColors['unknown'];
    const presentCount = factors.filter(f => f.present).length;

    let factorsHtml = '';
    for (const factor of factors) {
      const icon = factor.present
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
      const textColor = factor.present ? '#991b1b' : '#166534';
      const bg = factor.present ? '#fef2f2' : '#f0fdf4';

      factorsHtml += `
        <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:${bg};border-radius:6px;margin-bottom:6px;">
          ${icon}
          <span style="font-size:13px;color:${textColor};flex:1;">${this.escapeHtml(factor.label)}</span>
        </div>`;
    }

    return `
<div style="background:white;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
  <div style="background:#f8fafc;padding:12px 16px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;">
    <span style="font-weight:700;font-size:14px;color:#1f2937;">⚠️ ${this.escapeHtml(title)}</span>
    <span style="font-size:12px;font-weight:700;color:${lc.text};background:${lc.bg};padding:4px 12px;border-radius:20px;">${lc.label}</span>
  </div>
  <div style="padding:14px;">
    ${factorsHtml}
    <div style="margin-top:8px;font-size:11px;color:#9ca3af;text-align:center;">${presentCount} of ${factors.length} risk factors present</div>
  </div>
</div>`;
  }

  // ============================
  // Parsing helpers
  // ============================

  private extractField(body: string, field: string): string {
    const regex = new RegExp(`^${field}:\\s*(.+)$`, 'm');
    const match = body.match(regex);
    return match ? match[1].trim() : '';
  }

  private extractListField(body: string, field: string): string[] {
    const regex = new RegExp(`^${field}:\\s*\\n((?:\\s*-\\s+.+\\n?)+)`, 'm');
    const match = body.match(regex);
    if (!match) return [];
    return match[1]
      .split('\n')
      .map(line => line.replace(/^\s*-\s+/, '').trim())
      .filter(line => line.length > 0);
  }

  private extractSections(body: string): { heading: string; content: string }[] {
    const sections: { heading: string; content: string }[] = [];
    const regex = /- heading:\s*(.+)\n\s*content:\s*(.+)/g;
    let match;
    while ((match = regex.exec(body)) !== null) {
      sections.push({
        heading: match[1].trim(),
        content: match[2].trim(),
      });
    }
    return sections;
  }

  private extractColumns(body: string): { name: string; points: string[]; status: string }[] {
    const columns: { name: string; points: string[]; status: string }[] = [];
    // Split by "- name:" to find each column
    const parts = body.split(/(?=- name:)/g);
    for (const part of parts) {
      const nameMatch = part.match(/- name:\s*(.+)/);
      if (!nameMatch) continue;

      const name = nameMatch[1].trim();

      // Extract points
      const pointsMatch = part.match(/points:\s*\n((?:\s*-\s+.+\n?)+)/);
      const points = pointsMatch
        ? pointsMatch[1].split('\n').map(l => l.replace(/^\s*-\s+/, '').trim()).filter(l => l)
        : [];

      const statusMatch = part.match(/status:\s*(\w+)/);
      const status = statusMatch ? statusMatch[1].trim() : '';

      columns.push({ name, points, status });
    }
    return columns;
  }

  private extractZones(body: string): { label: string; min: number; max: number; color: string }[] {
    const zones: { label: string; min: number; max: number; color: string }[] = [];
    const regex = /- label:\s*(.+)\n\s*min:\s*([\d.]+)\n\s*max:\s*([\d.]+)\n\s*color:\s*(\w+)/g;
    let match;
    while ((match = regex.exec(body)) !== null) {
      zones.push({
        label: match[1].trim(),
        min: parseFloat(match[2]),
        max: parseFloat(match[3]),
        color: match[4].trim(),
      });
    }
    return zones;
  }

  private extractFactors(body: string): { label: string; present: boolean }[] {
    const factors: { label: string; present: boolean }[] = [];
    const regex = /- label:\s*(.+)\n\s*present:\s*(true|false)/g;
    let match;
    while ((match = regex.exec(body)) !== null) {
      factors.push({
        label: match[1].trim(),
        present: match[2].trim() === 'true',
      });
    }
    return factors;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
