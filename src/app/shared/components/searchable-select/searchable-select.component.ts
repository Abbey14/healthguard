import { Component, input, output, signal, computed, OnInit, OnChanges, SimpleChanges, ElementRef, HostListener, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="relative" #wrapper>
      <!-- Input field -->
      <div class="relative">
        <input
          #searchInput
          type="text"
          [(ngModel)]="searchTerm"
          (ngModelChange)="onSearch($event)"
          (focus)="openDropdown()"
          (keydown.arrowDown)="onArrowDown($event)"
          (keydown.arrowUp)="onArrowUp($event)"
          (keydown.enter)="onEnter($event)"
          (keydown.escape)="closeDropdown()"
          [placeholder]="placeholder()"
          [class]="inputClass()"
        />
        @if (searchTerm && !disabled()) {
          <button
            (click)="clearSearch(); $event.stopPropagation()"
            class="absolute right-8 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 transition-colors"
            type="button"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        }
        <svg
          class="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none transition-transform"
          [class.rotate-180]="isOpen()"
          fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
        </svg>
      </div>

      <!-- Dropdown -->
      @if (isOpen() && filteredOptions().length > 0) {
        <div class="absolute z-50 w-full mt-1 max-h-[200px] overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg">
          @for (option of filteredOptions(); track option; let i = $index) {
            <button
              type="button"
              (click)="selectOption(option)"
              (mouseenter)="highlightedIndex.set(i)"
              class="w-full text-left px-3 py-2 text-sm transition-colors"
              [class.bg-primary-50]="i === highlightedIndex()"
              [class.text-primary-700]="i === highlightedIndex()"
              [class.hover:bg-gray-50]="i !== highlightedIndex()"
            >
              <!-- Highlight matching text -->
              @if (searchTerm) {
                <span [innerHTML]="highlightMatch(option, searchTerm)"></span>
              } @else {
                {{ option }}
              }
            </button>
          }
        </div>
      }

      @if (isOpen() && filteredOptions().length === 0 && searchTerm.length > 0) {
        <div class="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-3">
          <p class="text-sm text-gray-500">No matches found</p>
          @if (allowCustom()) {
            <button
              type="button"
              (click)="selectCustom()"
              class="mt-1 text-sm text-primary-600 hover:text-primary-700 font-medium"
            >
              + Add "{{ searchTerm }}"
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class SearchableSelectComponent implements OnInit, OnChanges {
  // Inputs
  options = input<string[]>([]);
  placeholder = input('Search or type...');
  value = input<string>('');
  disabled = input(false);
  allowCustom = input(true);
  inputClass = input('w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none pr-16');

  // Outputs
  selected = output<string>();
  cleared = output<void>();

  // State
  searchTerm = '';
  isOpen = signal(false);
  highlightedIndex = signal(-1);

  @ViewChild('wrapper') wrapperRef!: ElementRef;
  @ViewChild('searchInput') searchInputRef!: ElementRef;

  filteredOptions = computed(() => {
    const term = this.searchTerm.toLowerCase().trim();
    const opts = this.options();
    if (!term) return opts.slice(0, 50); // show first 50 when no search
    return opts.filter(o => o.toLowerCase().includes(term)).slice(0, 30);
  });

  ngOnInit() {
    this.searchTerm = this.value() || '';
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['value']) {
      this.searchTerm = this.value() || '';
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    if (this.wrapperRef && !this.wrapperRef.nativeElement.contains(event.target)) {
      this.closeDropdown();
    }
  }

  onSearch(_term: string) {
    this.highlightedIndex.set(0);
    if (!this.isOpen()) {
      this.isOpen.set(true);
    }
  }

  openDropdown() {
    if (this.disabled()) return;
    this.isOpen.set(true);
    this.highlightedIndex.set(-1);
  }

  closeDropdown() {
    this.isOpen.set(false);
    this.highlightedIndex.set(-1);
  }

  selectOption(option: string) {
    this.searchTerm = option;
    this.selected.emit(option);
    this.closeDropdown();
  }

  selectCustom() {
    const custom = this.searchTerm.trim();
    if (custom) {
      this.selected.emit(custom);
      this.closeDropdown();
    }
  }

  clearSearch() {
    this.searchTerm = '';
    this.cleared.emit();
    this.searchInputRef?.nativeElement?.focus();
  }

  onArrowDown(event: Event) {
    event.preventDefault();
    const max = this.filteredOptions().length - 1;
    if (this.highlightedIndex() < max) {
      this.highlightedIndex.update(v => v + 1);
    }
  }

  onArrowUp(event: Event) {
    event.preventDefault();
    if (this.highlightedIndex() > 0) {
      this.highlightedIndex.update(v => v - 1);
    }
  }

  onEnter(event: Event) {
    event.preventDefault();
    const idx = this.highlightedIndex();
    const opts = this.filteredOptions();
    if (idx >= 0 && idx < opts.length) {
      this.selectOption(opts[idx]);
    } else if (this.allowCustom() && this.searchTerm.trim()) {
      this.selectCustom();
    }
  }

  highlightMatch(text: string, term: string): string {
    if (!term) return text;
    const regex = new RegExp(`(${this.escapeRegex(term)})`, 'gi');
    return text.replace(regex, '<span class="font-semibold text-primary-700">$1</span>');
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
