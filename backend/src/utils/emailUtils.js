/**
 * Los correos se comparan sin distinguir mayúsculas: "Ana@x.es" y "ana@x.es" son la misma persona.
 * Los nuevos se guardan en minúsculas; las cuentas antiguas con mayúsculas siguen entrando.
 */
const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();

/** Busca un usuario por email sin distinguir mayúsculas. */
const findUserByEmail = (prisma, email, args = {}) =>
    prisma.user.findFirst({ where: { email: { equals: normalizeEmail(email), mode: 'insensitive' } }, ...args });

module.exports = { normalizeEmail, findUserByEmail };
