# SYIW-project

> Architecture cible. Les éléments marqués « à implémenter » ne sont pas encore fonctionnels.

## Architecture retenue

```text
SPA React -> nginx -> claim-service REST -> Bonita
                |                              |
                |                              +-> identity-soap (SOAP)
                |                              +-> policy-service (REST)
                |                              +-> document-service (REST)
                |                              +-> compensation-service (GraphQL via HTTP)
                |                              +-> payment-service (REST, banque simulée)
                |                              +-> notification-service (REST)
                |                              +-> fraud-service (gRPC ; adaptation Bonita à implémenter)

claim-service et services métier -> postgres / claims
Bonita -> bonita-postgres / bonita + business_data
```

- `claim-service` gère la soumission, le statut et l'historique ; le démarrage authentifié du processus Bonita reste à câbler dans son code.
- Bonita orchestre le processus, les règles d'éligibilité, les tâches humaines (documents et expert), les rejets et les notifications, sans conteneurs supplémentaires pour ces activités.
- Le BPMN de conception comporte les pools **Client, Assureur, Agence d'identité et Banque**. Le processus exécutable et ses message flows restent à valider dans Bonita.
- Ports : frontend `3000`, claims `3001`, policies `3002`, documents `3003`, paiement `3005`, notifications `3006`, GraphQL `3007`, gRPC `50051`, Bonita `8080`, SOAP `8081`.
- Compose retient **Bonita 2024.3 par hypothèse**, à aligner avec la version de Bonita Studio.

## Changements Docker effectués

- Les variables `PORT`, les `EXPOSE` et les mappings Compose sont alignés. Des healthchecks HTTP sont déclarés pour les API REST et le frontend ; les endpoints `/health` des API restent à implémenter.
- Axis2 utilise désormais l'archive Apache. Le Dockerfile attend `identity-service.aar` dans `services/identity-soap/` et l'installe dans le webapp Axis2.
- Bonita utilise `bonita:2024.3` et une base `bonita-postgres` séparée, avec `max_prepared_transactions=100` et la création de `business_data` par `db/bonita-init.sql`. Pour le prototype, les deux bases Bonita partagent un utilisateur technique et réutilisent `DB_PASSWORD` ; `TENANT_PASSWORD` sert au compte d’administration. Les anciennes variables `DB_NAME` et `BIZ_DB_*` ne pilotent plus Bonita.
- `fraud-service` ne dépend plus de la base PostgreSQL applicative.

## Reste à implémenter

- Les sources Node/Vite, les lockfiles, les artefacts Prisma/proto et l'archive SOAP : les builds ne peuvent pas aboutir tant qu'ils sont absents.
- La validation de la version et des identifiants Bonita, l'adaptateur REST vers gRPC, les endpoints `/health`, les migrations/seed et les routes nginx si la SPA appelle directement plusieurs APIs.
- Sortir `.env` du Git et ajouter les fichiers `.dockerignore` appropries avant la livraison.
