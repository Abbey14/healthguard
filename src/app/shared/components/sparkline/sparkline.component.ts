import { Component, Input, signal, computed } from '@angular/core';

@Component({
  selector: 'app-sparkline',
  standalone: true,
  template: `
    <svg [attr.width]="width" [attr.height]="height" [attr.viewBox]="'0 0 ' + width + ' ' + height"
         style="display: block;">
      @if (showFill && fillPath()) {
        <path [attr.d]="fillPath()" [attr.fill]="fillColor" opacity="0.15" />
      }
      @if (pathData()) {
        <path [attr.d]="pathData()" fill="none" [attr.stroke]="color"
              [attr.stroke-width]="strokeWidth" stroke-linecap="round" stroke-linejoin="round" />
      }
      @if (lastPoint()) {
        <circle [attr.cx]="lastPoint()!.x" [attr.cy]="lastPoint()!.y" [attr.r]="dotRadius + 1"
                [attr.fill]="color" stroke="white" stroke-width="1" />
      }
    </svg>
  `,
})
export class SparklineComponent {
  @Input() set data(val: (number | null)[]) { this._data.set(val || []); }
  @Input() width = 120;
  @Input() height = 32;
  @Input() color = '#3b82f6';
  @Input() fillColor = '#3b82f6';
  @Input() strokeWidth = 1.5;
  @Input() showFill = true;
  @Input() dotRadius = 1.5;
  @Input() minValue?: number;
  @Input() maxValue?: number;

  _data = signal<(number | null)[]>([]);

  validPoints = computed(() => {
    const data = this._data();
    const values = data.filter(v => v !== null && v !== undefined) as number[];
    if (values.length < 2) return [];

    const min = this.minValue ?? Math.min(...values);
    const max = this.maxValue ?? Math.max(...values);
    const range = max - min || 1;

    const padding = 2;
    const w = this.width - padding * 2;
    const h = this.height - padding * 2;

    const points: Array<{ x: number; y: number; value: number }> = [];

    for (let i = 0; i < data.length; i++) {
      const val = data[i];
      if (val === null || val === undefined) continue;

      const x = padding + (i / Math.max(data.length - 1, 1)) * w;
      const y = padding + h - ((val - min) / range) * h;
      points.push({ x, y, value: val });
    }

    return points;
  });

  lastPoint = computed(() => {
    const points = this.validPoints();
    return points.length > 0 ? points[points.length - 1] : null;
  });

  pathData = computed(() => {
    const points = this.validPoints();
    if (points.length < 2) return null;
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  });

  fillPath = computed(() => {
    const points = this.validPoints();
    if (points.length < 2) return null;

    const padding = 2;
    const bottom = this.height - padding;

    let path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    path += ` L ${points[points.length - 1].x.toFixed(1)} ${bottom}`;
    path += ` L ${points[0].x.toFixed(1)} ${bottom}`;
    path += ' Z';

    return path;
  });
}
