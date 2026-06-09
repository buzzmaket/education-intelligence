import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import MainLayout from './layouts/MainLayout'
import Dashboard from './pages/Dashboard'
import KnowledgeBase from './pages/KnowledgeBase'
import Insights from './pages/Insights'
import Reports from './pages/Reports'
import Login from './pages/Login'

function ProtectedRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: '80px' }}><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  return (
    <MainLayout>
      <Routes>
        <Route path="/"           element={<Dashboard />} />
        <Route path="/knowledge"  element={<KnowledgeBase />} />
        <Route path="/insights"   element={<Insights />} />
        <Route path="/reports"    element={<Reports />} />
        <Route path="*"           element={<Navigate to="/" replace />} />
      </Routes>
    </MainLayout>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/*"    element={<ProtectedRoutes />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
