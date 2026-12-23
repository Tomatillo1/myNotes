# myNotes

PWA personnelle pour garder ce qu'on apprend en lisant : dossiers (un par livre ou par sujet),
textes, images, arbres généalogiques, relations entre personnages et cartes.
Palette « Encre » (bleu marine), thème clair par défaut et thème sombre.

## Stack

- SvelteKit 2 + Svelte 5, TypeScript, Tailwind CSS 4 — base reprise de myBooks
- PostgreSQL sur Neon (Francfort), via Prisma 7 (client généré dans `generated/`, versionné)
- Authentification maison : argon2id, sessions hachées en base, jetons de réinitialisation à usage unique, limitation des tentatives
- Emails : Resend · Hébergement : Vercel (région `fra1`, Francfort)
- Icônes : Phosphor (sprite généré par `scripts/build-icons.py`) · Polices : Inter et Instrument Serif (locales)

## Variables d'environnement

| Nom              | Rôle                                                                           |
| ---------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`   | Connexion Postgres (Neon, adresse « pooled »)                                  |
| `CRON_SECRET`    | Protège `/cron/nettoyage` (appelé chaque semaine par Vercel Cron)              |
| `RESEND_API_KEY` | Envoi des emails de réinitialisation (sans clé : lien affiché dans la console) |
| `EMAIL_FROM`     | Expéditeur des emails                                                          |

## Développement

```sh
npm install
npx prisma generate        # après chaque changement de prisma/schema.prisma
npm run dev
npm run check && npm run lint && npm test
```

Migrations : `npx prisma migrate deploy` (avec `DATABASE_URL` = adresse directe, sans « -pooler »).
