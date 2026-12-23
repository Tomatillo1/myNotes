import { fail } from '@sveltejs/kit';
import { rateLimit } from '$lib/server/rate-limit';
import { updateProfile } from '$lib/server/services/profile';
import { fieldErrors, formToObject, profileSchema } from '$lib/server/validation';
import type { Actions } from './$types';

export const actions: Actions = {
	update: async ({ request, locals }) => {
		const user = locals.user!;
		const raw = formToObject(await request.formData());
		const values = { username: raw.username ?? '', email: raw.email ?? '' };
		const parsed = profileSchema.safeParse(raw);
		if (!parsed.success)
			return fail(400, { scope: 'update', values, errors: fieldErrors(parsed.error) });
		if (!(await rateLimit(`profile:${user.id}`, 10, 15 * 60 * 1000))) {
			return fail(429, {
				scope: 'update',
				values,
				errors: { form: 'Trop de tentatives. Réessaie dans quelques minutes.' } as Record<
					string,
					string
				>
			});
		}
		const errors = await updateProfile(user.id, parsed.data, locals.sessionToken);
		if (errors) return fail(400, { scope: 'update', values, errors });
		return { scope: 'update', saved: true };
	}
};
