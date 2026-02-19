import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';
import { HealthProfileService } from '../services/health-profile.service';
import { FeatureModulesService, ROUTE_TO_MODULE } from '../services/feature-modules.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const supabase = inject(SupabaseService);
  const router = inject(Router);
  const healthProfileService = inject(HealthProfileService);
  const featureModulesService = inject(FeatureModulesService);

  const { data } = await supabase.getSession();

  if (data.session) {
    // Ensure health profiles are loaded BEFORE any child component renders.
    // This prevents race conditions where services call getProfileId()
    // before initialize() has set the active profile ID.
    if (!healthProfileService.initialized()) {
      await healthProfileService.initialize();
    }

    // Load feature module states (after profile is ready)
    if (!featureModulesService.initialized()) {
      await featureModulesService.loadModules();
    }

    // Block disabled module routes — redirect to dashboard
    const routePath = '/' + (state.url.split('?')[0].split('/').filter(Boolean)[0] ?? '');
    const moduleKey = ROUTE_TO_MODULE[routePath];
    if (moduleKey && !featureModulesService.isEnabled(moduleKey)) {
      router.navigate(['/dashboard']);
      return false;
    }

    return true;
  }

  router.navigate(['/auth']);
  return false;
};
