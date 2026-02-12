import { Component, input } from '@angular/core';

@Component({
  selector: 'app-typing-indicator',
  standalone: true,
  template: `
    <div class="flex items-start gap-2.5 px-4 py-2">
      <div class="w-8 h-8 rounded-full bg-gradient-to-br from-primary-600 to-primary-700 flex items-center justify-center shrink-0 shadow-sm">
        <span class="text-[10px] font-bold text-white">{{ initials() }}</span>
      </div>
      <div class="bg-white rounded-2xl rounded-tl-md px-4 py-3 shadow-sm border border-gray-100">
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-gray-500 mr-1 font-medium">{{ doctorName() }} is typing</span>
          <span class="typing-dot w-1.5 h-1.5 bg-primary-400 rounded-full"></span>
          <span class="typing-dot w-1.5 h-1.5 bg-primary-400 rounded-full delay-150"></span>
          <span class="typing-dot w-1.5 h-1.5 bg-primary-400 rounded-full delay-300"></span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .typing-dot {
      animation: typing-bounce 1.4s infinite ease-in-out;
    }
    .delay-150 {
      animation-delay: 0.15s;
    }
    .delay-300 {
      animation-delay: 0.3s;
    }
    @keyframes typing-bounce {
      0%, 60%, 100% { transform: translateY(0); opacity: 0.3; }
      30% { transform: translateY(-4px); opacity: 1; }
    }
  `],
})
export class TypingIndicatorComponent {
  doctorName = input.required<string>();
  initials = input.required<string>();
}
