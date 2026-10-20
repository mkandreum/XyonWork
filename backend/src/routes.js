const express = require('express');
const { requireFeature, planSummary } = require('./services/plan');
const router = express.Router();
const { authenticateToken } = require('./middleware/auth');
const authController = require('./controllers/authController');
const payrollController = require('./controllers/payrollController');
const vacationController = require('./controllers/vacationController');
const commonController = require('./controllers/commonController');
const adminController = require('./controllers/adminController');
const contentController = require('./controllers/contentController');
const uploadController = require('./controllers/uploadController');
const benefitsController = require('./controllers/benefitsController');
const statsController = require('./controllers/statsController');
const notificationController = require('./controllers/notificationController');
const fichajeController = require('./controllers/fichajeController');
const scheduleController = require('./controllers/scheduleController');
const lateNotificationController = require('./controllers/lateNotificationController');
const fichajeAdjustmentController = require('./controllers/fichajeAdjustmentController');
const fileController = require('./controllers/fileController');
const emailTemplateController = require('./controllers/emailTemplateController');
const pushController = require('./controllers/pushController');
const userShiftAssignmentController = require('./controllers/userShiftAssignmentController');
const dashboardLayoutController = require('./controllers/dashboardLayoutController');
const fichajeAdminController = require('./controllers/fichajeAdminController');
const teamController = require('./controllers/teamController');
const { isAdmin, isManagerOrAdmin, validateManagerDepartment } = require('./middleware/auth');
const { validate, loginSchema, registerSchema, changePasswordSchema, updateProfileSchema, vacationRequestSchema, adminCreateUserSchema, adminUpdateUserSchema } = require('./middleware/validation');

// Import auth rate limiter from server
const { authLimiter, passwordResetLimiter, passwordResetEmailLimiter, loginAccountLimiter } = require('./server');

// Los usuarios no admin solo pueden consultar datos de su propio departamento
const sameDepartmentOrAdmin = (req, res, next) => {
    if (req.user.role === 'ADMIN' || req.params.department === req.user.department) return next();
    return res.status(403).json({ error: 'No autorizado para este departamento', code: 'DEPARTMENT_FORBIDDEN' });
};


// ========================================
// HEALTH CHECK (Docker - no auth required)
// ========================================
router.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// BUILD VERSION (public, no auth - used by frontend to detect new deploys)
router.get('/version', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    // Read version from version.json written at build time
    const fs = require('fs');
    const path = require('path');
    try {
        const versionFile = path.join(__dirname, '../version.json');
        if (fs.existsSync(versionFile)) {
            const data = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
            return res.json(data);
        }
    } catch (e) { /* ignore */ }
    res.json({ version: 'unknown', buildTime: new Date().toISOString() });
});


// Public Routes (NO AUTH REQUIRED)
router.post('/auth/register', authLimiter, validate(registerSchema), authController.register);
router.post('/auth/login', authLimiter, loginAccountLimiter, validate(loginSchema), authController.login);
router.post('/auth/mfa/verify', authLimiter, authController.verifyMfaLogin);
router.post('/auth/logout', authController.logout);
router.post('/auth/forgot-password', passwordResetLimiter, passwordResetEmailLimiter, authController.forgotPassword);
router.post('/auth/reset-password', passwordResetLimiter, authController.resetPassword);

// Public endpoint for logo only (secure alternative to exposing all settings)
router.get('/public/logo', async (req, res) => {
    try {
        const prisma = require('./lib/prisma');

        const logoSetting = await prisma.globalSettings.findUnique({
            where: { key: 'logoUrl' }
        });

        const adminLogoSetting = await prisma.globalSettings.findUnique({
            where: { key: 'adminLogoUrl' }
        });

        const companySetting = await prisma.globalSettings.findUnique({
            where: { key: 'companyName' }
        });
        // Contacto de privacidad: público por definición (aviso de privacidad y cookies)
        const privacySetting = await prisma.globalSettings.findUnique({
            where: { key: 'privacyEmail' }
        });

        res.json({
            privacyEmail: privacySetting?.value || null,
            logoUrl: logoSetting?.value || '/default-logo.png',
            adminLogoUrl: adminLogoSetting?.value || '/default-logo.png',
            companyName: companySetting?.value || 'XyonWork'
            // Sin departamentos: el registro ya no los pide y no deben ser públicos (SEC-053)
        });
    } catch (error) {
        console.error('Error fetching public settings:', error);
        res.status(500).json({ error: 'Failed to fetch public settings' });
    }
});

/**
 * GET /api/public/instance — identifies this company server for the Android "Conecta con tu
 * empresa" screen (code / URL / QR). Only what is shown before login: no departments or settings.
 */
router.get('/public/instance', async (req, res) => {
    try {
        const prisma = require('./lib/prisma');
        const rows = await prisma.globalSettings.findMany({ where: { key: { in: ['companyName', 'logoUrl'] } } });
        const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
        let version = 'unknown';
        try {
            version = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../version.json'), 'utf8')).version || version;
        } catch (e) { /* ignore */ }
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.json({
            product: 'xyonempleados',
            name: map.companyName || 'XyonWork',
            logoUrl: map.logoUrl && map.logoUrl !== '/default-logo.png' ? map.logoUrl : null,
            version,
            apiVersion: 1
        });
    } catch (error) {
        console.error('Error fetching instance info:', error);
        res.status(500).json({ error: 'Failed to fetch instance info' });
    }
});


// Protected Routes (AUTH REQUIRED)
router.use(authenticateToken);

// Plan contratado (XYON_PLAN): módulos y límites de esta instancia
router.get('/plan', async (req, res) => {
    try { res.json(await planSummary()); } catch (e) { res.status(500).json({ error: 'Failed to fetch plan' }); }
});
// Calendario de empresa: solo con sesión (antes eran públicos)
router.get('/events', contentController.getAllEvents);
router.get('/holidays/next', contentController.getNextHoliday);

// Push Notifications (requires auth)
router.get('/push/public-key', requireFeature('push'), pushController.getVapidPublicKey);
router.post('/push/subscriptions', requireFeature('push'), pushController.saveSubscription);
router.delete('/push/subscriptions', requireFeature('push'), pushController.deleteSubscription);

// Stats Routes
router.get('/admin/stats', isAdmin, statsController.getAdminStats);
router.get('/admin/system/migrations', isAdmin, require('./controllers/systemController').getMigrationStatus);

// Upload Routes
router.post('/upload/logo', isAdmin, uploadController.uploadLogo, uploadController.handleUpload);
router.post('/upload/payroll', isAdmin, requireFeature('payroll'), uploadController.uploadPayroll, uploadController.handleUpload);
router.post('/upload/justification', uploadController.uploadJustification, uploadController.handleUpload);
router.post('/upload/avatar', uploadController.uploadAvatar, uploadController.handleUpload);
router.post('/upload/news', isAdmin, uploadController.uploadNewsImage, uploadController.handleUpload);
router.delete('/upload/file', uploadController.deleteFile);

// Secure File Access
router.get('/files/:type/:filename', fileController.getFile);

// Benefits Routes
router.get('/benefits/user', benefitsController.getUserBenefitsBalance);
router.get('/benefits/department/:department', sameDepartmentOrAdmin, benefitsController.getBenefitsByDepartment);
router.get('/admin/benefits', isAdmin, benefitsController.getDepartmentBenefits);
router.post('/admin/benefits', isAdmin, benefitsController.upsertDepartmentBenefits);
router.put('/admin/benefits/balance', isAdmin, benefitsController.updateUserBalance);

// Admin Routes
router.get('/admin/users', isAdmin, adminController.getUsers);
router.post('/admin/users', isAdmin, validate(adminCreateUserSchema), adminController.createUser);
router.put('/admin/users/:id', isAdmin, validate(adminUpdateUserSchema), adminController.updateUser);
router.delete('/admin/users/:id', isAdmin, adminController.deleteUser);
router.post('/admin/users/bulk', isAdmin, requireFeature('import'), adminController.importUsers);
router.post('/admin/users/import', isAdmin, requireFeature('import'), adminController.importUsersSafe);
router.patch('/admin/users/:id/active', isAdmin, adminController.setUserActive);
router.post('/admin/users/:id/revoke-sessions', isAdmin, adminController.revokeSessions);
router.post('/admin/users/:id/assign', isAdmin, adminController.assignUser);
router.post('/admin/export', isAdmin, authLimiter, adminController.exportAll);
router.post('/admin/users/:id/mfa/reset', isAdmin, adminController.resetMfa);
router.put('/admin/users/:id/active', isAdmin, adminController.setUserActive);
router.get('/admin/vacations', isAdmin, adminController.getAllVacations);
router.put('/admin/vacations/:id/status', isAdmin, adminController.updateVacationStatus);
router.get('/admin/settings', isAdmin, adminController.getSettings); // Protected - Admin only
router.put('/admin/settings', isAdmin, adminController.updateSettings);

// Admin - Invites
router.get('/admin/invites', isAdmin, adminController.getInviteCodes);
router.post('/admin/invites', isAdmin, adminController.generateInviteCode);
router.delete('/admin/invites/:id', isAdmin, adminController.revokeInviteCode);

// Admin - Office Locations (GPS Validation)
router.get('/admin/office-locations', isAdmin, adminController.getOfficeLocations);
router.post('/admin/office-locations/:department', isAdmin, adminController.setOfficeLocation);
router.delete('/admin/office-locations/:department', isAdmin, adminController.deleteOfficeLocation);

// Admin - Email Templates
router.get('/admin/email-templates', isAdmin, requireFeature('emailTemplates'), emailTemplateController.getAll);
router.get('/admin/email-templates/:id', isAdmin, requireFeature('emailTemplates'), emailTemplateController.getById);
router.put('/admin/email-templates/:id', isAdmin, requireFeature('emailTemplates'), emailTemplateController.update);
router.post('/admin/email-templates/preview', isAdmin, requireFeature('emailTemplates'), emailTemplateController.preview);

// Admin Content Management
router.post('/admin/news', isAdmin, contentController.createNews);
router.put('/admin/news/:id', isAdmin, contentController.updateNews);
router.delete('/admin/news/:id', isAdmin, contentController.deleteNews);
router.post('/admin/payrolls', isAdmin, requireFeature('payroll'), contentController.createPayroll);
router.post('/admin/events', isAdmin, contentController.createEvent);
router.put('/admin/events/:id', isAdmin, contentController.updateEvent);
router.delete('/admin/events/:id', isAdmin, contentController.deleteEvent);
router.get('/admin/payrolls', isAdmin, requireFeature('payroll'), adminController.getAllPayrolls);
router.delete('/admin/payrolls/:id', isAdmin, requireFeature('payroll'), adminController.deletePayroll);


// User
router.get('/users/profile', authController.getProfile);
router.get('/users/me/export', authController.exportMyData);
router.get('/auth/mfa/status', authController.mfaStatus);
router.post('/auth/mfa/setup', authController.mfaSetup);
router.post('/auth/mfa/enable', authLimiter, authController.mfaEnable);
router.post('/auth/mfa/disable', authLimiter, authController.mfaDisable);
router.post('/auth/logout-all', authController.logoutAll);
router.put('/users/profile', validate(updateProfileSchema), authController.updateProfile);
router.post('/users/change-password', validate(changePasswordSchema), authController.changePassword);

// Payrolls
router.get('/payrolls', requireFeature('payroll'), payrollController.getAllPayrolls);
router.put('/payrolls/:id/signed', requireFeature('payroll'), payrollController.uploadSignedPayroll);
router.get('/payrolls/:id/download', requireFeature('payroll'), payrollController.downloadPayroll);
router.post('/payrolls/unlock', requireFeature('payroll'), authLimiter, payrollController.unlockPayrolls);

// Vacations
router.get('/vacations', vacationController.getAllVacations);
router.post('/vacations', validate(vacationRequestSchema), vacationController.createVacation);
router.patch('/vacations/:id/justification', vacationController.updateJustification);
router.get('/vacations/overlap', vacationController.getOverlap);
router.delete('/vacations/:id', vacationController.cancelVacation);

// Manager routes (protected - requires MANAGER role)
router.get('/manager/team-vacations', isManagerOrAdmin, requireFeature('managers'), vacationController.getTeamVacations);
router.get('/manager/team-members', isManagerOrAdmin, requireFeature('managers'), async (req, res) => {
    try {
        const prisma = require('./lib/prisma');
        const department = req.user.department;
        const members = await prisma.user.findMany({
            where: { department, role: { not: 'ADMIN' } },
            select: { id: true, name: true, email: true, department: true, position: true, avatarUrl: true, active: true }
        });
        res.json(members);
    } catch (e) {
        console.error('Error getting team members:', e);
        res.status(500).json({ error: 'Error al obtener miembros del equipo' });
    }
});
router.patch('/manager/vacations/:id/approve', isManagerOrAdmin, requireFeature('managers'), vacationController.managerApproveVacation);
router.patch('/manager/vacations/:id/reject', isManagerOrAdmin, requireFeature('managers'), vacationController.managerRejectVacation);

// News
router.get('/news', commonController.getAllNews);

// Notifications
// Notifications
router.get('/notifications', notificationController.getNotifications);
router.put('/notifications/:id/read', notificationController.markAsRead);
router.delete('/notifications/:id', notificationController.deleteNotification);
router.put('/notifications/read-all', notificationController.markAllAsRead);

// Fichajes Routes
router.post('/fichajes', fichajeController.createFichaje);
router.get('/fichajes/current', fichajeController.getCurrentFichaje);
router.get('/fichajes/history', fichajeController.getHistory);
router.get('/fichajes/report', fichajeController.getAttendanceReport);
router.get('/fichajes/:id/history', fichajeAdminController.history);
router.get('/admin/fichajes/integrity', isAdmin, fichajeAdminController.integrity);
router.post('/fichajes/manual', isManagerOrAdmin, fichajeAdminController.createManual);
router.put('/fichajes/manual/:id', isManagerOrAdmin, fichajeAdminController.updateManual);
router.delete('/fichajes/manual/:id', isManagerOrAdmin, fichajeAdminController.deleteManual);
router.get('/fichajes/week/:userId', fichajeController.getWeek);
router.get('/fichajes/month/:userId', fichajeController.getMonth);
router.get('/fichajes/department/:dept/week', isManagerOrAdmin, validateManagerDepartment, fichajeController.getDepartmentWeek);
router.get('/fichajes/department/:dept/month', isManagerOrAdmin, validateManagerDepartment, fichajeController.getDepartmentMonth);

// Department Schedules Routes
router.get('/department-schedules', isAdmin, scheduleController.getAllSchedules);
router.get('/department-schedules/:department/resolved', sameDepartmentOrAdmin, scheduleController.getResolvedSchedule);
router.get('/department-schedules/:department', sameDepartmentOrAdmin, scheduleController.getSchedule);
router.post('/department-schedules', isAdmin, scheduleController.upsertSchedule);
router.delete('/department-schedules/:department/:name', isAdmin, scheduleController.deleteSchedule);

// Per-day schedule overrides (usuario / departamento)
router.get('/schedule-overrides', scheduleController.getOverrides);
router.put('/schedule-overrides', isManagerOrAdmin, scheduleController.setOverride);
router.delete('/schedule-overrides/:id', isManagerOrAdmin, scheduleController.deleteOverride);

// Vista semanal del equipo (departamento)
router.get('/team/week', isManagerOrAdmin, teamController.getTeamWeek);

// Late Arrival Notifications Routes
router.post('/late-notifications', requireFeature('lateNotices'), lateNotificationController.createLateNotification);
router.get('/late-notifications', requireFeature('lateNotices'), lateNotificationController.getLateNotifications);
router.get('/late-notifications/sent', requireFeature('lateNotices'), lateNotificationController.getSentNotifications);
router.post('/late-notifications/:id/justify', requireFeature('lateNotices'), lateNotificationController.justifyLateArrival);
router.put('/late-notifications/:id/read', requireFeature('lateNotices'), lateNotificationController.markAsRead);

// Fichaje Adjustment Routes
router.post('/fichaje-adjustments', requireFeature('adjustments'), fichajeAdjustmentController.create);
router.get('/fichaje-adjustments', requireFeature('adjustments'), fichajeAdjustmentController.getMyRequests);
router.post('/fichaje-adjustments/:id/remind', requireFeature('adjustments'), fichajeAdjustmentController.remind);
router.get('/fichaje-adjustments/pending', requireFeature('adjustments'), isManagerOrAdmin, fichajeAdjustmentController.getPending);
router.get('/fichaje-adjustments/all', requireFeature('adjustments'), isManagerOrAdmin, fichajeAdjustmentController.getAll);
router.patch('/fichaje-adjustments/:id/approve', requireFeature('adjustments'), isManagerOrAdmin, fichajeAdjustmentController.approve);
router.patch('/fichaje-adjustments/:id/reject', requireFeature('adjustments'), isManagerOrAdmin, fichajeAdjustmentController.reject);

// User Shift Assignment Routes
router.post('/user-shift-assignments', isManagerOrAdmin, requireFeature('shifts'), userShiftAssignmentController.assignShift);
router.get('/user-shift-assignments', userShiftAssignmentController.getUserShifts);

// DepartmentShift routes (admin manages shifts, managers/employees can read)
router.get('/department-shifts/:department', async (req, res) => {
    try {
        if (req.user.role !== 'ADMIN' && req.params.department !== req.user.department) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        const prisma = require('./lib/prisma');
        const shifts = await prisma.departmentShift.findMany({ where: { department: req.params.department } });
        res.json(shifts);
    } catch (e) { res.status(500).json({ error: 'Error fetching shifts' }); }
});

// Create a new DepartmentShift (admin only)
router.post('/department-shifts', isAdmin, requireFeature('shifts'), async (req, res) => {
    try {
        const prisma = require('./lib/prisma');
        const { department, name, activeDays, horaEntrada, horaSalida, horaEntradaTarde, horaSalidaMañana, toleranciaMinutos, flexibleSchedule, scheduleOverrides } = req.body;
        if (!department || !name || !horaEntrada || !horaSalida) {
            return res.status(400).json({ error: 'Departamento, nombre, hora de entrada y salida son obligatorios' });
        }
        const shift = await prisma.departmentShift.create({
            data: {
                department,
                name,
                activeDays: activeDays || 'LUNES,MARTES,MIERCOLES,JUEVES,VIERNES',
                horaEntrada,
                horaSalida,
                horaEntradaTarde: horaEntradaTarde || null,
                horaSalidaMañana: horaSalidaMañana || null,
                toleranciaMinutos: toleranciaMinutos || 10,
                flexibleSchedule: flexibleSchedule || false,
                scheduleOverrides: scheduleOverrides || null,
            }
        });
        res.json(shift);
    } catch (e) {
        console.error('Error creating department shift:', e);
        res.status(500).json({ error: 'Error al crear turno' });
    }
});

// Update a DepartmentShift (admin only)
router.put('/department-shifts/:id', isAdmin, requireFeature('shifts'), async (req, res) => {
    try {
        const prisma = require('./lib/prisma');
        const { name, activeDays, horaEntrada, horaSalida, horaEntradaTarde, horaSalidaMañana, toleranciaMinutos, flexibleSchedule, scheduleOverrides } = req.body;
        const shift = await prisma.departmentShift.update({
            where: { id: req.params.id },
            data: {
                ...(name !== undefined && { name }),
                ...(activeDays !== undefined && { activeDays }),
                ...(horaEntrada !== undefined && { horaEntrada }),
                ...(horaSalida !== undefined && { horaSalida }),
                ...(horaEntradaTarde !== undefined && { horaEntradaTarde: horaEntradaTarde || null }),
                ...(horaSalidaMañana !== undefined && { horaSalidaMañana: horaSalidaMañana || null }),
                ...(toleranciaMinutos !== undefined && { toleranciaMinutos }),
                ...(flexibleSchedule !== undefined && { flexibleSchedule }),
                ...(scheduleOverrides !== undefined && { scheduleOverrides: scheduleOverrides || null }),
            }
        });
        res.json(shift);
    } catch (e) {
        console.error('Error updating department shift:', e);
        res.status(500).json({ error: 'Error al actualizar turno' });
    }
});

// Delete a DepartmentShift (admin only)
router.delete('/department-shifts/:id', isAdmin, requireFeature('shifts'), async (req, res) => {
    try {
        const prisma = require('./lib/prisma');
        await prisma.departmentShift.delete({ where: { id: req.params.id } });
        res.json({ success: true, message: 'Turno eliminado' });
    } catch (e) {
        if (e && e.code === 'P2025') return res.status(404).json({ error: 'Turno no encontrado' });
        console.error('Error deleting department shift:', e);
        res.status(500).json({ error: 'Error al eliminar turno' });
    }
});

// ─── Dashboard Layout CMS ────────────────────────────────────────────────────
// NOTE: /widgets/:widgetId routes before /:id to avoid route parameter conflicts
router.get('/dashboard-layouts/active', dashboardLayoutController.getActiveLayout);
router.get('/dashboard-layouts', isAdmin, requireFeature('widgets'), dashboardLayoutController.getLayouts);
router.post('/dashboard-layouts', isAdmin, requireFeature('widgets'), dashboardLayoutController.createLayout);
router.put('/dashboard-layouts/widgets/:widgetId', isAdmin, requireFeature('widgets'), dashboardLayoutController.updateWidget);
router.delete('/dashboard-layouts/widgets/:widgetId', isAdmin, requireFeature('widgets'), dashboardLayoutController.deleteWidget);
router.put('/dashboard-layouts/:id', isAdmin, requireFeature('widgets'), dashboardLayoutController.updateLayout);
router.delete('/dashboard-layouts/:id', isAdmin, requireFeature('widgets'), dashboardLayoutController.deleteLayout);
router.post('/dashboard-layouts/:id/widgets', isAdmin, requireFeature('widgets'), dashboardLayoutController.addWidget);
router.put('/dashboard-layouts/:id/reorder', isAdmin, requireFeature('widgets'), dashboardLayoutController.reorderWidgets);

module.exports = router;


