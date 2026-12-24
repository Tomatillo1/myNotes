import { fail, redirect } from '@sveltejs/kit';
import { processAvatar } from '$lib/server/avatar';
import { DomainError } from '$lib/server/errors';
import { rateLimit } from '$lib/server/rate-limit';
import { SESSION_COOKIE } from '$lib/server/auth/session';
import { deleteAccount, removeAvatar, setAvatar } from '$lib/server/services/profile';
import { deleteAccountSchema, formToObject } from '$lib/server/validation';
import { listKeys } from '$lib/server/services/api-keys';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	keys: await listKeys(locals.user!.id)
});

export const actions: Actions = {
	avatar: async ({ request, locals }) => {
		const user = locals.user!;
		if (!(await rateLimit(`avatar:${user.id}`, 10, 60 * 60 * 1000)))
			return fail(429, {
				scope: 'avatar',
				message: 'Trop de changements de photo. Réessaie plus tard.'
			});
		// Refus précoce des corps trop gros (avant lecture complète)
		const len = Number(request.headers.get('content-length') ?? 0);
		if (len > 2.5 * 1024 * 1024)
			return fail(413, { scope: 'avatar', message: 'Image trop lourde (2 Mo maximum)' });
		const data = await request.formData();
		const file = data.get('avatar');
		if (data.get('remove') === '1') {
			await removeAvatar(user.id);
			return { scope: 'avatar', saved: true };
		}
		try {
			if (!(file instanceof File)) throw new DomainError(400, 'Aucune image reçue');
			const { data: bytes, mime } = await processAvatar(file);
			await setAvatar(user.id, bytes, mime);
		} catch (e) {
			if (e instanceof DomainError) return fail(e.status, { scope: 'avatar', message: e.message });
			throw e;
		}
		return { scope: 'avatar', saved: true };
	},

	delete: async ({ request, locals, cookies }) => {
		const user = locals.user!;
		const parsed = deleteAccountSchema.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { scope: 'delete', message: 'Mot de passe requis' });
		if (!(await rateLimit(`delete:${user.id}`, 5, 15 * 60 * 1000)))
			return fail(429, { scope: 'delete', message: 'Trop de tentatives.' });
		try {
			await deleteAccount(user.id, parsed.data.password);
		} catch (e) {
			if (e instanceof DomainError) return fail(e.status, { scope: 'delete', message: e.message });
			throw e;
		}
		cookies.delete(SESSION_COOKIE, { path: '/' });
		redirect(303, '/login');
	}
};
