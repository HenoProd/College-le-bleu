# Collège le Bleu – Bibliothèque numérique

## Raccordement Supabase préparé
Cette version utilise Supabase Auth, PostgreSQL et le bucket privé `library-pdfs`.

### 1. Exécuter le schéma SQL
Dans Supabase, ouvrir **SQL Editor → New query**, coller le contenu de `supabase/schema.sql`, puis cliquer **Run**. Le script crée les tables, les règles RLS, le bucket PDF privé et les matières initiales.

### 2. Créer le compte administrateur principal
Dans Supabase, ouvrir **Authentication → Users → Add user**. Créer l'utilisateur `collegelebleu03@gmail.com` avec un mot de passe temporaire fort (ou envoyer une invitation si cette option est proposée). Ne pas utiliser le mot de passe de la base PostgreSQL.

Ensuite, dans **SQL Editor**, exécuter cette requête pour attribuer le rôle administrateur au compte Auth créé :

```sql
insert into public.profiles (id, full_name, email, role, active)
select id, 'Administration Collège le Bleu', email, 'admin', true
from auth.users
where lower(email) = lower('collegelebleu03@gmail.com')
on conflict (id) do update set role='admin', active=true;
```

Si aucune ligne n'est insérée, vérifier d'abord que l'utilisateur apparaît dans Authentication → Users.

### 3. Déployer le site
Déployer le contenu de ce dossier sur un hébergement HTTPS (par exemple Vercel). `config.js` contient le Project URL et la publishable key publique. Ne jamais y ajouter une clé `secret` ou `service_role`.

### 4. Fonctions disponibles dans cette version
- Connexion et déconnexion par e-mail/mot de passe Supabase.
- Lecture du profil et affichage du rôle.
- Catalogue public des livres publiés.
- Espace d'administration visible uniquement pour un profil `admin` actif.
- Ajout de livres PDF, stockage privé et métadonnées.
- Lecture via URL signée après vérification des droits ; téléchargement contrôlé par `can_download_book`.
- Accès par rôle initialisé pour admin, professeur et élève lors de l'ajout d'un livre.

### 5. Limites à terminer avant ouverture générale
- La création de comptes professeur/élève, l'affectation des classes/options et la gestion complète des profils doivent être ajoutées via un backend de confiance (Edge Functions) ; ne jamais exposer `service_role` dans le navigateur.
- L'interface d'administration de classes/options et les filtres par classe ne sont pas encore disponibles dans l'écran.
- Le catalogue externe de milliers de livres n'est pas fourni automatiquement : intégrer uniquement des métadonnées et liens de sources autorisées/licites.
- Le service worker met en cache l'interface. Le téléchargement des PDF dans un espace hors connexion (IndexedDB) n'est pas encore implémenté.
- Le stockage accepte ici les PDF jusqu'à 50 Mo ; adapter la limite et le plan Supabase selon les besoins.

## Sécurité
La publishable key est destinée au navigateur. La sécurité repose sur les politiques RLS et Storage du fichier SQL. Vérifier les politiques et tester les rôles avec des comptes non administrateurs avant toute mise en production.
