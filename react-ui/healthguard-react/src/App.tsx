import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Dashboard } from './pages/Dashboard'
import { Records } from './pages/Records'
import { Chat } from './pages/Chat'
import { Diary } from './pages/Diary'
import { Profile } from './pages/Profile'
import { Diagnosis } from './pages/Diagnosis'
import { Treatment } from './pages/Treatment'
import { Screening } from './pages/Screening'
import { Insights } from './pages/Insights'
import { Medications } from './pages/Medications'
import { Achievements } from './pages/Achievements'
import { BodyComposition } from './pages/BodyComposition'
import { Timeline } from './pages/Timeline'
import { Settings } from './pages/Settings'
import { Checklist } from './pages/Checklist'
import { Glucose } from './pages/Glucose'
import { MyRoutine } from './pages/MyRoutine'
import { WearableData } from './pages/WearableData'
import { Longitudinal } from './pages/Longitudinal'
import { MyHealthData } from './pages/MyHealthData'
import { Research } from './pages/Research'
import { MedicineDatabase } from './pages/MedicineDatabase'
import { Export } from './pages/Export'
import { Profiles } from './pages/Profiles'
import { SamsungHealth } from './pages/SamsungHealth'
import { SamsungImport } from './pages/SamsungImport'
import { WomensHealth } from './pages/WomensHealth'
import { Onboarding } from './pages/Onboarding'
import { Auth } from './pages/Auth'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Auth routes - no layout */}
        <Route path="/auth" element={<Auth />} />
        <Route path="/onboarding" element={<Onboarding />} />
        
        {/* Main app routes with layout */}
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/records" element={<Records />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/diary" element={<Diary />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/diagnosis" element={<Diagnosis />} />
          <Route path="/treatment" element={<Treatment />} />
          <Route path="/screening" element={<Screening />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/medications" element={<Medications />} />
          <Route path="/achievements" element={<Achievements />} />
          <Route path="/body-composition" element={<BodyComposition />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/checklist" element={<Checklist />} />
          <Route path="/glucose" element={<Glucose />} />
          <Route path="/my-routine" element={<MyRoutine />} />
          <Route path="/wearable-data" element={<WearableData />} />
          <Route path="/longitudinal" element={<Longitudinal />} />
          <Route path="/my-health-data" element={<MyHealthData />} />
          <Route path="/research" element={<Research />} />
          <Route path="/medicine-database" element={<MedicineDatabase />} />
          <Route path="/export" element={<Export />} />
          <Route path="/profiles" element={<Profiles />} />
          <Route path="/samsung-health" element={<SamsungHealth />} />
          <Route path="/samsung-import" element={<SamsungImport />} />
          <Route path="/womens-health" element={<WomensHealth />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
