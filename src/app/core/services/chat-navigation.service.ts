import { Injectable, signal } from '@angular/core';

export interface ChatNavigationContext {
  prefilledMessage: string;
  testName?: string;
  testValue?: number | null;
  testUnit?: string | null;
  reportDate?: string | null;
  category?: string;
}

@Injectable({ providedIn: 'root' })
export class ChatNavigationService {
  private pendingContext = signal<ChatNavigationContext | null>(null);

  /**
   * Set a pre-filled context for the next chat navigation.
   * Call this before navigating to /chat.
   */
  setPendingContext(context: ChatNavigationContext): void {
    this.pendingContext.set(context);
  }

  /**
   * Consume and clear the pending context.
   * Returns null if no context was set.
   */
  consumePendingContext(): ChatNavigationContext | null {
    const context = this.pendingContext();
    if (context) {
      this.pendingContext.set(null);
    }
    return context;
  }

  /**
   * Check if there is a pending context without consuming it.
   */
  hasPendingContext(): boolean {
    return this.pendingContext() !== null;
  }
}
