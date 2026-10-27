// Cliente Prisma compartido (evita crear un pool de conexiones por peticion/controlador).
// Con cifrado transparente de los campos sensibles (services/fieldCrypto.js).
const { PrismaClient } = require('@prisma/client');
const { wrap } = require('../services/fieldCrypto');

const globalForPrisma = globalThis;
const prisma = globalForPrisma.__xyonPrisma || wrap(new PrismaClient());
globalForPrisma.__xyonPrisma = prisma;

module.exports = prisma;
