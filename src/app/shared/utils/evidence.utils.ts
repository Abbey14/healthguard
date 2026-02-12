/**
 * Shared evidence-level color and display utilities.
 * Used by Diagnosis, Treatment, and Research components.
 */

export function getEvidenceBadgeColor(level: string): string {
  switch (level) {
    case 'strong': return '#16a34a';
    case 'moderate': return '#2563eb';
    case 'emerging': return '#eab308';
    case 'traditional': return '#ea580c';
    case 'weak': return '#dc2626';
    case 'conflicting': return '#7c3aed';
    default: return '#64748b';
  }
}

export function getEvidenceEmoji(level: string): string {
  switch (level) {
    case 'strong': return '🟢';
    case 'moderate': return '🔵';
    case 'emerging': return '🟡';
    case 'traditional': return '🟠';
    case 'weak': return '🔴';
    case 'conflicting': return '🟣';
    default: return '⚪';
  }
}
