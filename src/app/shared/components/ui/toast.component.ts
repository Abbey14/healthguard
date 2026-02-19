import { Component } from '@angular/core';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-toast',
  standalone: true,
  template: `
    <div class="fixed top-4 left-3 right-3 sm:left-auto sm:right-4 z-[9999] flex flex-col gap-2.5 sm:max-w-sm">
      @for (toast of notifications.toasts(); track toast.id) {
        <div
          class="flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium toast-slide-in backdrop-blur-sm"
          [class]="getToastClasses(toast.type)"
        >
          <span [innerHTML]="getIcon(toast.type)"></span>
          <span class="flex-1 leading-snug">{{ toast.message }}</span>
          <button (click)="notifications.dismiss(toast.id)" class="opacity-60 hover:opacity-100 transition-opacity shrink-0">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    @keyframes toast-slide-in {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    .toast-slide-in {
      animation: toast-slide-in 0.3s ease-out;
    }
  `],
})
export class ToastComponent {
  constructor(public notifications: NotificationService) {}

  getToastClasses(type: string): string {
    const base = 'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium toast-slide-in';
    switch (type) {
      case 'success': return `${base} bg-accent-50 text-accent-700 border border-accent-200`;
      case 'error': return `${base} bg-danger-50 text-danger-700 border border-danger-200`;
      case 'warning': return `${base} bg-warning-50 text-warning-700 border border-warning-200`;
      default: return `${base} bg-primary-50 text-primary-700 border border-primary-200`;
    }
  }

  getIcon(type: string): string {
    switch (type) {
      case 'success': return '<svg class="w-5 h-5 text-accent-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
      case 'error': return '<svg class="w-5 h-5 text-danger-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
      case 'warning': return '<svg class="w-5 h-5 text-warning-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>';
      default: return '<svg class="w-5 h-5 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
    }
  }
}
