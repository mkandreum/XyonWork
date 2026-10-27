/**
 * Servicio de auditoría de acciones sensibles
 * Registra accesos a documentos confidenciales, cambios administrativos, etc.
 */

const prisma = require('../lib/prisma');
const { describeClient } = require('../utils/requestInfo');

/**
 * Tipos de acciones auditables
 */
const AUDIT_ACTIONS = {
    // Payrolls
    PAYROLL_DOWNLOAD: 'PAYROLL_DOWNLOAD',
    PAYROLL_UPLOAD: 'PAYROLL_UPLOAD',
    PAYROLL_DELETE: 'PAYROLL_DELETE',
    PAYROLL_UNLOCK: 'PAYROLL_UNLOCK',
    PAYROLL_UNLOCK_FAILED: 'PAYROLL_UNLOCK_FAILED',
    
    // Users
    USER_CREATED: 'USER_CREATED',
    USER_UPDATED: 'USER_UPDATED',
    USER_DELETED: 'USER_DELETED',
    USER_ROLE_CHANGED: 'USER_ROLE_CHANGED',
    
    // Vacations
    VACATION_APPROVED: 'VACATION_APPROVED',
    VACATION_REJECTED: 'VACATION_REJECTED',
    
    // Fichajes
    FICHAJE_ADJUSTMENT_APPROVED: 'FICHAJE_ADJUSTMENT_APPROVED',
    FICHAJE_ADJUSTMENT_REJECTED: 'FICHAJE_ADJUSTMENT_REJECTED',
    FICHAJE_DELETED: 'FICHAJE_DELETED',
    FICHAJE_MANUAL_CREATED: 'FICHAJE_MANUAL_CREATED',
    FICHAJE_MANUAL_UPDATED: 'FICHAJE_MANUAL_UPDATED',
    FICHAJE_MANUAL_DELETED: 'FICHAJE_MANUAL_DELETED',
    LATE_NOTICE_SENT: 'LATE_NOTICE_SENT',

    // Schedules
    SCHEDULE_OVERRIDE_SET: 'SCHEDULE_OVERRIDE_SET',
    SCHEDULE_OVERRIDE_DELETED: 'SCHEDULE_OVERRIDE_DELETED',
    
    // Settings
    SETTINGS_CHANGED: 'SETTINGS_CHANGED',
    SMTP_CONFIGURED: 'SMTP_CONFIGURED',
    
    // Security
    LOGIN_SUCCESS: 'LOGIN_SUCCESS',
    LOGIN_FAILED: 'LOGIN_FAILED',
    PASSWORD_CHANGED: 'PASSWORD_CHANGED',
    PASSWORD_RESET: 'PASSWORD_RESET',
    MFA_ENABLED: 'MFA_ENABLED',
    MFA_DISABLED: 'MFA_DISABLED',
    MFA_RESET: 'MFA_RESET',
    SESSIONS_REVOKED: 'SESSIONS_REVOKED',
    DATA_EXPORT: 'DATA_EXPORT',
    EXPORT_FULL: 'EXPORT_FULL',
    EXPORT_FAILED: 'EXPORT_FAILED',
    JUSTIFICATION_VIEW: 'JUSTIFICATION_VIEW',
    REPORT_GENERATED: 'REPORT_GENERATED'
};

/**
 * Registra una acción en el log de auditoría
 * @param {string} userId - ID del usuario que realiza la acción
 * @param {string} action - Acción realizada (ver AUDIT_ACTIONS)
 * @param {string} resourceType - Tipo de recurso afectado (PAYROLL, USER, etc.)
 * @param {string} resourceId - ID del recurso afectado
 * @param {Object} metadata - Datos adicionales (IP, user agent, detalles)
 * @param {Object} req - Request object de Express (opcional, para capturar IP/UA)
 * @returns {Promise<Object>} Registro de auditoría creado
 */
const logAudit = async (userId, action, resourceType, resourceId, metadata = {}, req = null) => {
    try {
        // Enriquecer metadata con información de la request si está disponible
        const enrichedMetadata = {
            ...metadata,
            timestamp: new Date().toISOString()
        };

        if (req) {
            const client = describeClient(req);
            enrichedMetadata.ip = client.ip;
            enrichedMetadata.userAgent = client.userAgent;
            enrichedMetadata.browser = client.browser;
            enrichedMetadata.os = client.os;
            enrichedMetadata.device = client.device;
            enrichedMetadata.method = req.method;
            enrichedMetadata.path = req.path;
        }

        const auditRecord = {
            userId,
            action,
            resourceType,
            resourceId,
            metadata: enrichedMetadata
        };

        // Tabla append-only (ver prisma/migrations/002_audit_log.sql)
        await prisma.auditLog.create({
            data: {
                actorId: userId || null,
                action,
                resourceType,
                resourceId: resourceId != null ? String(resourceId) : null,
                ip: enrichedMetadata.ip || null,
                metadata: enrichedMetadata
            }
        });

        console.log(`📝 [AUDIT] ${action} by user ${userId} on ${resourceType}:${resourceId}`);

        return auditRecord;
    } catch (error) {
        // No fallar la operación principal si falla la auditoría
        console.error('❌ [AUDIT] Error logging audit:', error.message);
        return null;
    }
};

/**
 * Obtiene logs de auditoría filtrados
 * @param {Object} filters - Filtros { userId, action, resourceType, startDate, endDate }
 * @param {number} limit - Límite de resultados
 * @returns {Promise<Array>} Array de logs de auditoría
 */
const getAuditLogs = async (filters = {}, limit = 100) => {
    try {
        const where = {};
        if (filters.userId) where.actorId = filters.userId;
        if (filters.action) where.action = filters.action;
        if (filters.resourceType) where.resourceType = filters.resourceType;
        if (filters.startDate || filters.endDate) {
            where.createdAt = {};
            if (filters.startDate) where.createdAt.gte = new Date(filters.startDate);
            if (filters.endDate) where.createdAt.lte = new Date(filters.endDate);
        }

        const rows = await prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: Math.min(Math.max(1, limit), 1000)
        });

        // Misma forma que devolvia la version basada en GlobalSettings
        return rows.map(r => ({
            userId: r.actorId,
            action: r.action,
            resourceType: r.resourceType,
            resourceId: r.resourceId,
            metadata: r.metadata,
            createdAt: r.createdAt,
            key: r.id
        }));
    } catch (error) {
        console.error('Error getting audit logs:', error);
        return [];
    }
};

/**
 * Purga registros de auditoria mas antiguos que el plazo de retencion.
 * La tabla es append-only: el trigger solo permite DELETE dentro de esta transaccion.
 * @param {number} daysToKeep - Dias a mantener (default: 365, minimo 365)
 * @returns {Promise<number>} Numero de registros eliminados
 */
const cleanOldAuditLogs = async (daysToKeep = 365) => {
    try {
        const days = Math.max(365, daysToKeep);
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - days);

        const deleted = await prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe(`SELECT set_config('xyon.audit_purge', 'on', true)`);
            return tx.auditLog.deleteMany({ where: { createdAt: { lt: cutoffDate } } });
        });

        console.log(`🗑️ [AUDIT] Purged ${deleted.count} audit logs older than ${days} days`);

        return deleted.count;
    } catch (error) {
        console.error('Error cleaning old audit logs:', error);
        return 0;
    }
};

/**
 * Limitación del plazo (art. 5.1.e RGPD): borra la IP y el navegador de los registros con más de
 * AUDIT_IP_RETENTION_MONTHS meses (12 por defecto). El evento se conserva. El trigger solo
 * permite este UPDATE dentro de la transacción (prisma/migrations/014_audit_ip_retention.sql).
 * @returns {Promise<number>} registros anonimizados
 */
const anonymizeOldAuditIps = async (months = parseInt(process.env.AUDIT_IP_RETENTION_MONTHS || '12', 10) || 12) => {
    try {
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - Math.max(1, months));
        const count = await prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe(`SELECT set_config('xyon.audit_anonymize', 'on', true)`);
            return tx.$executeRawUnsafe(
                `UPDATE "AuditLog" SET "ip" = NULL, "metadata" = "metadata" - 'ip' - 'userAgent'
                 WHERE "createdAt" < $1
                   AND ("ip" IS NOT NULL OR ("metadata" ->> 'ip') IS NOT NULL OR ("metadata" ->> 'userAgent') IS NOT NULL)`,
                cutoff
            );
        });
        if (count) console.log(`🕶️ [AUDIT] IP/navegador eliminados de ${count} registros de más de ${months} meses`);
        return count;
    } catch (error) {
        console.error('Error anonymizing audit IPs:', error.message);
        return 0;
    }
};

/**
 * Wrapper para auditar descarga de nómina
 */
const auditPayrollDownload = async (userId, payrollId, req = null) => {
    const payroll = await prisma.payroll.findUnique({
        where: { id: payrollId },
        select: { userId: true, month: true, year: true }
    });

    return logAudit(
        userId,
        AUDIT_ACTIONS.PAYROLL_DOWNLOAD,
        'PAYROLL',
        payrollId,
        {
            targetUserId: payroll?.userId,
            month: payroll?.month,
            year: payroll?.year
        },
        req
    );
};

module.exports = {
    logAudit,
    getAuditLogs,
    cleanOldAuditLogs,
    anonymizeOldAuditIps,
    auditPayrollDownload,
    AUDIT_ACTIONS
};
