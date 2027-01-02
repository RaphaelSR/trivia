import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { LandingPage } from '../../modules/landing/pages/LandingPage'

const ControlDashboard = lazy(() => import('../../modules/control/pages/ControlDashboard')
  .then((module) => ({ default: module.ControlDashboard })))
const ClaimPage = lazy(() => import('../../modules/auth/pages/ClaimPage')
  .then((module) => ({ default: module.ClaimPage })))
const AudiencePage = lazy(() => import('../../modules/audience/pages/AudiencePage')
  .then((module) => ({ default: module.AudiencePage })))
const RemotePage = lazy(() => import('../../modules/remote/pages/RemotePage')
  .then((module) => ({ default: module.RemotePage })))

export function AppRouter() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/control" element={<ControlDashboard />} />
        <Route path="/claim" element={<ClaimPage />} />
        <Route path="/turma" element={<AudiencePage />} />
        <Route path="/remote" element={<RemotePage />} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </Suspense>
  )
}
