# Fonctionnement hors connexion

- Après une première visite en ligne sur HTTPS, le service worker peut mettre en cache l'interface, le CSS, les scripts, le manifeste et le logo.
- La consultation des PDF nécessite actuellement une connexion Internet et une session Supabase valide.
- La synchronisation des PDF autorisés pour lecture hors connexion n'est pas encore implémentée. Elle devra utiliser IndexedDB, vérifier les permissions avant l'enregistrement, appliquer des quotas de stockage et gérer la suppression/révocation des copies locales.
