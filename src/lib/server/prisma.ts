import { PrismaClient } from '../../../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '$env/dynamic/private';

/**
 * Base Neon (Francfort). Vercel lance plusieurs petites instances : chacune garde peu de
 * connexions et les rend vite (DATABASE_URL = adresse « pooled » de Neon, via PgBouncer).
 * Neon s'endort après 5 min sans requête et se réveille seul (~0,5 s) : délai de connexion large.
 */
const adapter = new PrismaPg({
	connectionString: env.DATABASE_URL,
	max: 4,
	idleTimeoutMillis: 10_000,
	connectionTimeoutMillis: 15_000
});
export const prisma = new PrismaClient({ adapter });
