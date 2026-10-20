const path = require('path');
const fs = require('fs');
const { readPrivateFile, contentTypeFor } = require('../services/fileVault');
const { hasValidUnlock } = require('../services/payrollUnlock');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');

const MEDICAL_TYPES = ['SICK_LEAVE', 'MEDICAL_LEAVE'];

// Quién abre un justificante (pueden contener datos de salud)
const auditJustificationRead = (req, filename) =>
    logAudit(req.user.userId, AUDIT_ACTIONS.JUSTIFICATION_VIEW, 'FILE', filename, {}, req);

// Ensure uploads directories exist (using absolute path relative to this controller file)
const uploadsBase = path.join(__dirname, '../../uploads');
const privateDir = path.join(uploadsBase, 'private');
// Legacy directory (before private/ structure was introduced)
const legacyDir = uploadsBase;

// Map incoming type to a canonical folder name
function canonicalizeType(rawType) {
    const t = (rawType || '').toLowerCase();
    if (['payroll', 'payrolls'].includes(t)) return 'payrolls';
    if (['justification', 'justifications', 'justificante'].includes(t)) return 'justifications';
    return t;
}

// Helper: find file in private or legacy directory
function findFilePath(type, filename) {
    const privatePath = path.join(privateDir, type, filename);
    if (fs.existsSync(privatePath)) return privatePath;

    const legacyPath = path.join(legacyDir, type, filename);
    if (fs.existsSync(legacyPath)) return legacyPath;

    return null;
}

// Envia el fichero descifrado (los privados estan cifrados en reposo; ver services/fileVault.js)
function sendPrivateFile(res, filePath) {
    let content;
    try {
        content = readPrivateFile(filePath);
    } catch (e) {
        console.error(`File decrypt error (${path.basename(filePath)}):`, e.message);
        return res.status(500).json({ error: 'No se pudo leer el archivo' });
    }
    res.setHeader('Content-Type', contentTypeFor(filePath));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(content);
}

exports.getFile = async (req, res) => {
    try {
        const { type: rawType, filename } = req.params;
        const type = canonicalizeType(rawType);
        const user = req.user; // Set by authenticateToken middleware
        const userId = user?.userId || user?.id; // JWT stores userId

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        // Validate type
        const allowedTypes = ['payrolls', 'justifications'];
        if (!allowedTypes.includes(type)) {
            return res.status(400).json({ error: 'Invalid file type' });
        }

        // Security: prevent directory traversal
        if (typeof filename !== 'string' || filename.includes(String.fromCharCode(0)) || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const filePath = findFilePath(type, filename);

        if (!filePath) {
            console.warn(`File not found: ${type}/${filename} (checked private/ and legacy/)`);
            return res.status(404).json({ error: 'File not found' });
        }

        // Nominas: ademas de la sesion, hace falta haber confirmado la contrasena hace < 5 min
        // (POST /api/payrolls/unlock). Aplica a todos los roles, tambien ADMIN.
        if (type === 'payrolls' && !hasValidUnlock(req)) {
            return res.status(403).json({ error: 'Introduce tu contraseña para abrir la nómina', code: 'PAYROLL_LOCKED' });
        }

        // AUTHORIZATION LOGIC
        // 1. Admin can access everything (justificantes: queda auditado quién los abre)
        if (user.role === 'ADMIN') {
            if (type === 'justifications') await auditJustificationRead(req, filename);
            return sendPrivateFile(res, filePath);
        }

        const prisma = require('../lib/prisma');

        let hasAccess = false;

        // Look up ownership - check BOTH new and legacy URL formats
        const newUrl = `/api/files/${type}/${filename}`;
        const legacyUrl = `/uploads/${type}/${filename}`;
        const legacyPrivateUrl = `/uploads/private/${type}/${filename}`;

        if (type === 'payrolls') {
            const payrolls = await prisma.payroll.findMany({
                where: {
                    OR: [
                        { pdfUrl: newUrl },
                        { pdfUrl: legacyUrl },
                        { pdfUrl: legacyPrivateUrl },
                        { signedPdfUrl: newUrl },
                        { signedPdfUrl: legacyUrl },
                        { signedPdfUrl: legacyPrivateUrl }
                    ]
                }
            });

            if (payrolls.some(p => p.userId === userId)) {
                hasAccess = true;
            }
        } else if (type === 'justifications') {
            const vacations = await prisma.vacationRequest.findMany({
                where: {
                    OR: [
                        { justificationUrl: newUrl },
                        { justificationUrl: legacyUrl },
                        { justificationUrl: legacyPrivateUrl }
                    ]
                }
            });
            for (const vacation of vacations) {
                if (vacation.userId === userId) hasAccess = true;

                // Datos de salud (art. 9 RGPD): los justificantes de bajas y horas médicas solo los
                // ven la persona y RRHH (admin); el responsable ve el resto de justificantes de su equipo.
                const medical = MEDICAL_TYPES.includes(vacation.type);
                if (user.role === 'MANAGER' && !medical) {
                    const requestUser = await prisma.user.findUnique({ where: { id: vacation.userId } });
                    if (requestUser && requestUser.department === user.department) {
                        hasAccess = true;
                    }
                }
            }
        }

        if (hasAccess) {
            if (type === 'justifications') await auditJustificationRead(req, filename);
            return sendPrivateFile(res, filePath);
        } else {
            console.warn(`⛔ Access denied for user ${userId} to file ${filename}`);
            return res.status(403).json({ error: 'Access denied to this file' });
        }

    } catch (error) {
        console.error('File retrieval error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
