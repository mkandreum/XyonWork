const { PrismaClient } = require('@prisma/client');
const prisma = require('../lib/prisma');
const { isOwnedPrivateFileUrl } = require('../utils/safeUrl');
const bcrypt = require('bcryptjs');
const { auditPayrollDownload, logAudit, AUDIT_ACTIONS } = require('../services/auditService');
const { issueUnlockToken, UNLOCK_SECONDS } = require('../services/payrollUnlock');

exports.getAllPayrolls = async (req, res) => {
    try {
        const payrolls = await prisma.payroll.findMany({
            where: { userId: req.user.userId },
            orderBy: [
                { year: 'desc' },
                { createdAt: 'desc' }
            ]
        });
        res.json(payrolls);
    } catch (error) {
        console.error('Get payrolls error:', error);
        res.status(500).json({ error: 'Failed to fetch payrolls' });
    }
};

/**
 * PUT /api/payrolls/:id/signed
 * Upload signed payroll PDF (employee uploads the signed copy)
 * The file should already be uploaded via /api/upload/payroll
 * This endpoint just sets the signedPdfUrl on the payroll record.
 */
exports.uploadSignedPayroll = async (req, res) => {
    try {
        const { id } = req.params;
        const { signedPdfUrl } = req.body;
        const userId = req.user.userId;

        if (!signedPdfUrl) {
            return res.status(400).json({ error: 'signedPdfUrl es requerido' });
        }
        if (!isOwnedPrivateFileUrl(signedPdfUrl, 'payrolls', userId, req.user.role)) {
            return res.status(400).json({ error: 'signedPdfUrl invalido' });
        }

        // Verify the payroll belongs to this user
        const payroll = await prisma.payroll.findFirst({
            where: { id, userId }
        });

        if (!payroll) {
            return res.status(404).json({ error: 'Nómina no encontrada' });
        }

        const updated = await prisma.payroll.update({
            where: { id },
            data: { signedPdfUrl }
        });

        res.json(updated);
    } catch (error) {
        console.error('Upload signed payroll error:', error);
        res.status(500).json({ error: 'Error al subir nómina firmada' });
    }
};

/**
 * GET /api/payrolls/:id/download
 * Download the payroll PDF as attachment (triggers download instead of opening)
 */
exports.downloadPayroll = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;
        const userRole = req.user.role;

        const payroll = await prisma.payroll.findFirst({
            where: userRole === 'ADMIN' ? { id } : { id, userId },
            include: { user: { select: { name: true } } }
        });

        if (!payroll) {
            return res.status(404).json({ error: 'Nómina no encontrada' });
        }

        // 📝 Auditar descarga
        await auditPayrollDownload(userId, id, req);

        // Return the URL info so frontend can trigger the download
        res.json({
            pdfUrl: payroll.pdfUrl,
            filename: `nomina-${payroll.user.name.replace(/\s+/g, '_')}-${payroll.month}-${payroll.year}.pdf`
        });
    } catch (error) {
        console.error('Download payroll error:', error);
        res.status(500).json({ error: 'Error al descargar nómina' });
    }
};

/**
 * POST /api/payrolls/unlock { password }
 * Pide la contrasena de la cuenta antes de abrir nominas. Devuelve un token de 5 minutos
 * (cabecera X-Payroll-Unlock en GET /api/files/payrolls/*). Limitado por authLimiter en routes.js.
 */
exports.unlockPayrolls = async (req, res) => {
    try {
        const { password } = req.body || {};
        if (typeof password !== 'string' || !password || password.length > 128) {
            return res.status(400).json({ error: 'Introduce tu contraseña' });
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { id: true, password: true, active: true }
        });
        const ok = !!user && user.active !== false && await bcrypt.compare(password, user.password);
        if (!ok) {
            await logAudit(req.user.userId, AUDIT_ACTIONS.PAYROLL_UNLOCK_FAILED, 'USER', req.user.userId, {}, req);
            // 403 (no 401): un 401 cierra la sesion en la web y en Android
            return res.status(403).json({ error: 'Contraseña incorrecta', code: 'WRONG_PASSWORD' });
        }

        await logAudit(req.user.userId, AUDIT_ACTIONS.PAYROLL_UNLOCK, 'USER', req.user.userId, {}, req);
        res.json({ unlockToken: issueUnlockToken(user.id), expiresIn: UNLOCK_SECONDS });
    } catch (error) {
        console.error('Unlock payrolls error:', error);
        res.status(500).json({ error: 'Error al verificar la contraseña' });
    }
};
