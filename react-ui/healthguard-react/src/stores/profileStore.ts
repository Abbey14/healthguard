import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { HealthProfile } from '@/types'

interface ProfileState {
  profiles: HealthProfile[]
  activeProfile: HealthProfile | null
  isLoading: boolean
  
  setProfiles: (profiles: HealthProfile[]) => void
  setActiveProfile: (profile: HealthProfile | null) => void
  setLoading: (loading: boolean) => void
  addProfile: (profile: HealthProfile) => void
  updateProfile: (id: string, updates: Partial<HealthProfile>) => void
  removeProfile: (id: string) => void
  clear: () => void
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      profiles: [],
      activeProfile: null,
      isLoading: true,
      
      setProfiles: (profiles) => {
        // Set first profile as active if none selected
        set((state) => ({
          profiles,
          activeProfile: state.activeProfile && profiles.find(p => p.id === state.activeProfile?.id)
            ? state.activeProfile
            : profiles[0] || null,
          isLoading: false,
        }))
      },
      
      setActiveProfile: (profile) => set({ activeProfile: profile }),
      
      setLoading: (isLoading) => set({ isLoading }),
      
      addProfile: (profile) => set((state) => ({
        profiles: [...state.profiles, profile]
      })),
      
      updateProfile: (id, updates) => set((state) => ({
        profiles: state.profiles.map(p => 
          p.id === id ? { ...p, ...updates } : p
        ),
        activeProfile: state.activeProfile?.id === id
          ? { ...state.activeProfile, ...updates }
          : state.activeProfile
      })),
      
      removeProfile: (id) => set((state) => {
        const newProfiles = state.profiles.filter(p => p.id !== id)
        return {
          profiles: newProfiles,
          activeProfile: state.activeProfile?.id === id
            ? newProfiles[0] || null
            : state.activeProfile
        }
      }),
      
      clear: () => set({ 
        profiles: [], 
        activeProfile: null, 
        isLoading: false 
      }),
    }),
    {
      name: 'healthguard-profile',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        profiles: state.profiles,
        activeProfile: state.activeProfile,
      }),
    }
  )
)
