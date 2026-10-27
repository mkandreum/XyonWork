import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UnifiedLayout } from './components/UnifiedLayout'; // New Unified Layout
import { LoginPage } from './pages/Login';
import { RegisterPage } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { PayrollPage } from './pages/Payroll';
import { VacationsPage } from './pages/Vacations';
import { CalendarPage } from './pages/Calendar';
import { NewsPage } from './pages/News';
import { ProfilePage } from './pages/Profile';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';

// Lazy load admin pages
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard').then(m => ({ default: m.AdminDashboard })));
const AdminUsers = lazy(() => import('./pages/admin/Users').then(m => ({ default: m.AdminUsers })));
const AdminVacations = lazy(() => import('./pages/admin/Vacations').then(m => ({ default: m.AdminVacations })));
const AdminSettings = lazy(() => import('./pages/admin/Settings').then(m => ({ default: m.AdminSettings })));
const AdminNews = lazy(() => import('./pages/admin/News').then(m => ({ default: m.AdminNews })));
const AdminEvents = lazy(() => import('./pages/admin/Events').then(m => ({ default: m.AdminEvents })));
const AdminPayrolls = lazy(() => import('./pages/admin/Payrolls').then(m => ({ default: m.AdminPayrolls })));
const AdminBenefits = lazy(() => import('./pages/admin/Benefits').then(m => ({ default: m.AdminBenefits })));
const AdminFichajes = lazy(() => import('./pages/admin/Fichajes').then(m => ({ default: m.AdminFichajes })));
const AdjustmentsPage = lazy(() => import('./pages/manager/Adjustments').then(m => ({ default: m.AdjustmentsPage })));
const AdminContentLayout = lazy(() => import('./pages/admin/ContentLayout').then(m => ({ default: m.AdminContentLayout })));

// Lazy load manager pages
const TeamRequests = lazy(() => import('./pages/manager/TeamRequests').then(m => ({ default: m.TeamRequests })));
const TeamCalendar = lazy(() => import('./pages/manager/TeamCalendar').then(m => ({ default: m.TeamCalendar })));
const ManagerFichajes = lazy(() => import('./pages/manager/Fichajes').then(m => ({ default: m.ManagerFichajes })));


const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated } = useAuth();
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }
    return <UnifiedLayout>{children}</UnifiedLayout>;
};

const MfaRequiredPage = () => (
    <div className="max-w-2xl mx-auto space-y-6">
        <div>
            <h1 className="page-title">Protege tu cuenta</h1>
            <p className="text-slate-500 dark:text-slate-400">
                Las cuentas de administración tienen acceso a nóminas y datos de toda la plantilla.
                Activa la verificación en dos pasos para continuar.
            </p>
        </div>
        <div className="card p-6">
            <MfaSettings />
        </div>
    </div>
);

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
    const { user, isAuthenticated } = useAuth();
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (user?.role !== 'ADMIN') return <Navigate to="/" replace />;
    // Administrators must turn on two-step verification before using the admin area
    if (user?.mfaSetupRequired) return <UnifiedLayout><MfaRequiredPage /></UnifiedLayout>;
    return (
        <UnifiedLayout>
            <Suspense fallback={<div className="flex items-center justify-center h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
                {children}
            </Suspense>
        </UnifiedLayout>
    );
};

const AppRoutes = () => {
    const { isAuthenticated, user } = useAuth();

    return (
        <Routes>
            <Route path="/login" element={
                isAuthenticated ? (
                    user?.role === 'ADMIN' ? <Navigate to="/admin" /> : <Navigate to="/" />
                ) : <LoginPage />
            } />
            <Route path="/register" element={isAuthenticated ? <Navigate to="/" /> : <RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/privacidad" element={<PrivacyPage />} />
            <Route path="/cookies" element={<CookiesPage />} />
            <Route path="/aviso-legal" element={<LegalNoticePage />} />
            <Route path="/eliminar-cuenta" element={<DeleteAccountPage />} />
            <Route path="/soporte" element={<SupportLoginPage />} />
            <Route path="/privacidad-app" element={<AppPrivacyPage />} />

            {/* Admin Routes */}
            <Route path="/admin" element={
                <AdminRoute>
                    <AdminDashboard />
                </AdminRoute>
            } />
            <Route path="/admin/users" element={
                <AdminRoute>
                    <AdminUsers />
                </AdminRoute>
            } />
            <Route path="/admin/vacations" element={
                <AdminRoute>
                    <AdminVacations />
                </AdminRoute>
            } />
            <Route path="/admin/settings" element={
                <AdminRoute>
                    <AdminSettings />
                </AdminRoute>
            } />
            <Route path="/admin/news" element={
                <AdminRoute>
                    <AdminNews />
                </AdminRoute>
            } />
            <Route path="/admin/events" element={
                <AdminRoute>
                    <AdminEvents />
                </AdminRoute>
            } />
            <Route path="/admin/payrolls" element={
                <AdminRoute>
                    <PlanGate feature="payroll"><AdminPayrolls /></PlanGate>
                </AdminRoute>
            } />
            <Route path="/admin/benefits" element={
                <AdminRoute>
                    <AdminBenefits />
                </AdminRoute>
            } />
            <Route path="/admin/fichajes" element={
                <AdminRoute>
                    <AdminFichajes />
                </AdminRoute>
            } />

            <Route path="/admin/content-layout" element={
                <AdminRoute>
                    <PlanGate feature="widgets"><AdminContentLayout /></PlanGate>
                </AdminRoute>
            } />


            <Route path="/" element={
                <ProtectedRoute>
                    {user?.role === 'ADMIN' ? <Navigate to="/admin" replace /> : <Dashboard />}
                </ProtectedRoute>
            } />
            <Route path="/payroll" element={
                <ProtectedRoute>
                    <PlanGate feature="payroll"><PayrollPage /></PlanGate>
                </ProtectedRoute>
            } />
            <Route path="/vacations" element={
                <ProtectedRoute>
                    <VacationsPage />
                </ProtectedRoute>
            } />
            <Route path="/calendar" element={
                <ProtectedRoute>
                    <CalendarPage />
                </ProtectedRoute>
            } />
            {/* Legacy duplicate of /vacations */}
            <Route path="/absences" element={<Navigate to="/vacations" replace />} />
            <Route path="/news" element={
                <ProtectedRoute>
                    <NewsPage />
                </ProtectedRoute>
            } />
            <Route path="/profile" element={
                <ProtectedRoute>
                    <ProfilePage />
                </ProtectedRoute>
            } />
            <Route path="/manager/team" element={
                <ProtectedRoute>
                    <PlanGate feature="managers"><TeamRequests /></PlanGate>
                </ProtectedRoute>
            } />
            <Route path="/manager/calendar" element={
                <ProtectedRoute>
                    <PlanGate feature="managers"><TeamCalendar /></PlanGate>
                </ProtectedRoute>
            } />
            <Route path="/manager/fichajes" element={
                <ProtectedRoute>
                    <PlanGate feature="managers"><ManagerFichajes /></PlanGate>
                </ProtectedRoute>
            } />
            <Route path="/manager/adjustments" element={
                <ProtectedRoute>
                    <PlanGate feature="adjustments"><AdjustmentsPage /></PlanGate>
                </ProtectedRoute>
            } />
            <Route path="/admin/adjustments" element={
                <AdminRoute>
                    <PlanGate feature="adjustments"><AdjustmentsPage /></PlanGate>
                </AdminRoute>
            } />

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

import { ThemeProvider } from './context/ThemeContext';
import { Toaster } from 'react-hot-toast';
import { PayrollUnlockDialog } from './components/PayrollUnlockDialog';
import { MfaSettings } from './components/MfaSettings';
import { PrivacyPage, CookiesPage, DeleteAccountPage, LegalNoticePage, AppPrivacyPage } from './pages/Legal';
import { SupportLoginPage } from './pages/SupportLogin';
import { PlanGate } from './components/PlanGate';

function App() {
    return (
        <AuthProvider>
            <ThemeProvider>
                <Router>
                    <AppRoutes />
                    <PayrollUnlockDialog />
                    <Toaster
                        position="top-center"
                        containerStyle={{ zIndex: 80 }}
                        toastOptions={{
                            duration: 3000,
                            // Ink pill, like the app's snackbars
                            style: {
                                background: '#0C0C12',
                                color: '#F4F2EA',
                                borderRadius: 9999,
                                padding: '10px 18px',
                                fontWeight: 700,
                                fontSize: 14,
                            },
                            success: {
                                duration: 3000,
                                iconTheme: {
                                    primary: '#C8F53C',
                                    secondary: '#0C0C12',
                                },
                            },
                            error: {
                                duration: 4000,
                                iconTheme: {
                                    primary: '#FF6B4A',
                                    secondary: '#0C0C12',
                                },
                            },
                        }}
                    />
                </Router>
            </ThemeProvider>
        </AuthProvider>
    );
}

export default App;