import { Injectable, signal, computed, OnDestroy } from '@angular/core';

/**
 * ScreenService — responsive breakpoint service using signals.
 * Provides isMobile(), isTablet(), isDesktop() signals that automatically
 * update on window resize.
 *
 * Breakpoints:
 *   mobile:  < 768px
 *   tablet:  768px - 1023px
 *   desktop: >= 1024px (matches Tailwind's lg: breakpoint)
 */
@Injectable({
  providedIn: 'root',
})
export class ScreenService {
  /** Raw width signal — updated on resize */
  readonly width = signal(typeof window !== 'undefined' ? window.innerWidth : 1024);
  readonly height = signal(typeof window !== 'undefined' ? window.innerHeight : 768);

  /** Computed breakpoints */
  readonly isMobile = computed(() => this.width() < 768);
  readonly isTablet = computed(() => this.width() >= 768 && this.width() < 1024);
  readonly isDesktop = computed(() => this.width() >= 1024);

  /** Convenience: mobile or tablet */
  readonly isMobileOrTablet = computed(() => this.width() < 1024);

  /** Has bottom navigation (mobile only) */
  readonly hasBottomNav = computed(() => this.isMobile());

  /** Safe area insets — updated if supported */
  readonly bottomInset = signal(0);

  private resizeHandler = () => {
    this.width.set(window.innerWidth);
    this.height.set(window.innerHeight);
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.resizeHandler, { passive: true });
      // Also listen to orientation change for mobile
      window.addEventListener('orientationchange', () => {
        setTimeout(() => this.resizeHandler(), 100);
      });
      // Detect safe area inset
      this.detectSafeArea();
    }
  }

  private detectSafeArea(): void {
    try {
      const style = getComputedStyle(document.documentElement);
      const bottom = parseInt(style.getPropertyValue('env(safe-area-inset-bottom)') || '0', 10);
      if (bottom > 0) this.bottomInset.set(bottom);
    } catch {
      // env() not supported
    }
  }
}
