import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-mini-chart',
  standalone: true,
  template: `
    <svg [attr.width]="width()" [attr.height]="height()"
         [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
         style="display: block; width: 100%;">

      <!-- Background grid lines -->
      @for (y of gridLines(); track y) {
        <line [attr.x1]="pad" [attr.y1]="y" [attr.x2]="width() - pad" [attr.y2]="y"
              stroke="#f1f5f9" stroke-width="1"/>
      }

      <!-- Area fill (gradient) -->
      @if (showArea() && points().length > 1 && chartType() === 'line') {
        <defs>
          <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" [attr.stop-color]="color()" stop-opacity="0.25"/>
            <stop offset="100%" [attr.stop-color]="color()" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        <path [attr.d]="areaPath()" [attr.fill]="'url(#' + gradientId + ')'" />
      }

      <!-- Line -->
      @if (chartType() === 'line' && points().length > 1) {
        <path [attr.d]="linePath()" [attr.stroke]="color()" stroke-width="2" fill="none"
              stroke-linecap="round" stroke-linejoin="round"/>
      }

      <!-- Bars -->
      @if (chartType() === 'bar') {
        @for (bar of bars(); track $index) {
          <rect [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.w" [attr.height]="bar.h"
                [attr.fill]="color()" rx="2" opacity="0.75"/>
        }
      }

      <!-- Latest value dot -->
      @if (chartType() === 'line' && points().length > 0) {
        <circle [attr.cx]="points()[points().length - 1].x"
                [attr.cy]="points()[points().length - 1].y"
                r="3" [attr.fill]="color()" stroke="white" stroke-width="1.5"/>
      }
    </svg>
  `,
})
export class MiniChartComponent {
  data = input<number[]>([]);
  width = input(280);
  height = input(60);
  color = input('#3b82f6');
  chartType = input<'line' | 'bar'>('line');
  showArea = input(true);

  pad = 4;
  gradientId = 'mcg-' + Math.random().toString(36).substring(2, 8);

  points = computed(() => {
    const d = this.data();
    if (d.length === 0) return [];

    const w = this.width() - this.pad * 2;
    const h = this.height() - this.pad * 2;
    const min = Math.min(...d);
    const max = Math.max(...d);
    const range = max - min || 1;

    return d.map((val, i) => ({
      x: this.pad + (i / Math.max(d.length - 1, 1)) * w,
      y: this.pad + h - ((val - min) / range) * h,
    }));
  });

  linePath = computed(() => {
    const pts = this.points();
    if (pts.length < 2) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  });

  areaPath = computed(() => {
    const pts = this.points();
    if (pts.length < 2) return '';
    const h = this.height();
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `${line} L${pts[pts.length - 1].x.toFixed(1)},${(h - this.pad).toFixed(1)} L${pts[0].x.toFixed(1)},${(h - this.pad).toFixed(1)} Z`;
  });

  bars = computed(() => {
    const d = this.data();
    if (d.length === 0) return [];

    const w = this.width() - this.pad * 2;
    const h = this.height() - this.pad * 2;
    const max = Math.max(...d) || 1;
    const gap = w / d.length;
    const barW = Math.max(2, gap * 0.7);

    return d.map((val, i) => ({
      x: this.pad + i * gap + (gap - barW) / 2,
      y: this.pad + h - (val / max) * h,
      w: barW,
      h: (val / max) * h,
    }));
  });

  gridLines = computed(() => {
    const h = this.height();
    return [h * 0.25, h * 0.5, h * 0.75];
  });
}
