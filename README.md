# SYIW-project — Traitement de sinistres d’assurance

> **État actuel :** des fichiers Docker sont présents, mais les services métier ne sont pas encore codés. Les schémas ci-dessous décrivent **l’application cible**, pas une application déjà fonctionnelle. La version **Bonita 2024.3** est une hypothèse à aligner avec Bonita Studio.

## 1. Comprendre l’application

**Bonita est le chef d’orchestre. Chaque service est un spécialiste qui répond à une question précise. Docker ne fait que lancer et connecter ces programmes.**

### Les utilisateurs

| Acteur | Rôle |
|---|---|
| **Client** | Déclare un sinistre, envoie des documents, suit son dossier et reçoit les décisions. |
| **Expert assurance, aussi relecteur des documents** | Vérifie les pièces fournies, examine le dossier dans Bonita, puis l’approuve ou le rejette. **Une seule personne assure ces deux rôles pour la démo.** |
| **Agence d’identité et banque** | Partenaires **simulés**, appelés par les services ; ce ne sont pas des utilisateurs de l’application. |

### Schéma des actions

```text
[Client]
   |
   | 1. Remplit la déclaration de sinistre
   v
[SPA React]
   |
   | 2. Envoie le formulaire en REST
   v
[claim-service]
   |
   | 3. Enregistre le sinistre dans PostgreSQL
   | 4. Démarre une instance du processus
   v
[Bonita : chef d’orchestre]
   |
   |-- 5. identity-soap (SOAP) :
   |      « Cette identité est-elle valide ? »
   |
   |-- 6. policy-service (REST) :
   |      « Cette police est-elle valide et couvre-t-elle ce sinistre ? »
   |
   |-- 7. fraud-service (gRPC, liaison à coder) :
   |      « Quel est le risque : LOW, MEDIUM ou HIGH ? »
   |
   |-- 8. Règle Bonita :
   |      « Risque HIGH et montant élevé ? » -> rejet automatique
   |
   |-- 9. document-service + Client :
   |      « Les documents requis sont-ils présents et valides ? »
   |      -> validation par l’expert, qui est aussi relecteur
   |
   |-- 10. Même expert dans Bonita :
   |       « Le dossier est-il approuvé ou rejeté ? »
   |
   |-- 11. compensation-service (GraphQL) :
   |       « Quel montant doit être payé ? »
   |
   |-- 12. payment-service (REST) :
   |       « La banque simulée autorise-t-elle le paiement ? »
   |
   '-- 13. notification-service (REST) :
          « Le client est informé de la décision finale »
```

À chaque étape, une réponse négative peut provoquer un rejet ou une suspension :

```text
réponse négative
        ↓
changer le statut du dossier
        ↓
appeler notification-service
        ↓
terminer le processus sans appeler les services suivants
```

Le client peut consulter son dossier à tout moment :

```text
[Client] -> [SPA] -> [claim-service] -> [PostgreSQL]
              « Montre-moi le statut et l’historique de mon dossier »
```

### Exemple de parcours nominal

```text
Déclaration AUTO de 3 000 €
→ SUBMITTED → identité valide → police valide → fraude LOW
→ documents VALID → expert approuve → indemnisation de 2 700 €
→ paiement simulé accepté → PAID → notification finale
```

Si l’identité est refusée : `SUBMITTED → REJECTED_IDENTITY → notification → fin`.

## 2. Le but exact de chaque service

| Élément | Appelé par | But et résultat produit |
|---|---|---|
| `frontend` | Client | Affiche la déclaration, l’envoi des documents, le suivi, l’historique et les notifications. |
| `claim-service` | SPA, parfois Bonita | Crée le dossier, démarre Bonita et fournit son statut et son historique. Le suivi client fait partie de ce service. |
| `identity-soap` | Bonita | Simule l’agence d’identité et retourne `verified: true/false`. |
| `policy-service` | Bonita | Vérifie la validité de la police, sa couverture et ses règles : taux, franchise et plafond. |
| `fraud-service` | Bonita via un adaptateur à coder | Analyse le sinistre et retourne un score ainsi qu’un risque `LOW`, `MEDIUM` ou `HIGH`. |
| `document-service` | SPA et Bonita | Donne les pièces requises et retourne `VALID`, `INVALID` ou `MISSING`. |
| `compensation-service` | Bonita, après accord de l’expert | Calcule le montant payable avec le plafond, le taux de couverture et la franchise. |
| `payment-service` | Bonita | Simule la banque et retourne `authorized: true/false`, puis simule l’exécution du paiement. |
| `notification-service` | Bonita ou `claim-service` | Enregistre les notifications et simule leur envoi au client à chaque étape importante. |
| `bonita` | `claim-service` et l’expert, aussi relecteur | Ordonne les appels, attend les décisions humaines et applique les règles de rejet. |
| `postgres` | Services métier | Conserve les sinistres, polices, documents, paiements, notifications et historiques. |
| `bonita-postgres` | Bonita uniquement | Conserve les instances de processus, leurs étapes et leurs tâches humaines. |

**Ports :** frontend `3000`, claims `3001`, policies `3002`, documents `3003`, paiement `3005`, notifications `3006`, GraphQL `3007`, gRPC `50051`, Bonita `8080`, SOAP `8081`.

### Tester les services en local

Lancer les commandes depuis la racine du projet sous Linux, avec les services concernés démarrés. Les collections peuvent aussi être importées dans Postman et exécutées dans l’ordre.

#### Sinistres — `claim-service`

La [collection des sinistres](services/claim-service/tests/claims.postman_collection.json) utilise le port `3001` et nécessite une base PostgreSQL migrée. Chaque exécution crée un sinistre de test et relit son dossier et son historique.

```bash
docker run --rm --network host \
  -v "$PWD/services/claim-service/tests:/etc/newman:ro" \
  postman/newman:alpine run claims.postman_collection.json
```

Newman doit afficher 9 requêtes, 17 assertions et 0 échec.

#### Contrats — `policy-service`

Les quatre contrats du [jeu de démonstration](services/claim-service/prisma/seed.ts) doivent être chargés dans PostgreSQL. Cette boucle vérifie la couverture d’un sinistre automobile de 7 000 € pour chaque contrat.

```bash
for contrat in POL-100001 POL-100002 POL-100003 POL-100004; do
  curl -sS -w '\nHTTP %{http_code}\n\n' \
    "http://localhost:3002/api/policies/$contrat/coverage?claimType=AUTO&amount=7000"
done
```

Les quatre appels doivent renvoyer HTTP 200. Comparer les champs du JSON aux valeurs attendues.

| Contrat | Cas | `policyValid` | `typeCovered` | `eligibleAmount` |
|---|---|---|---|---|
| POL-100001 | Contrat valide, sinistre couvert | true | true | "7000" |
| POL-100002 | Contrat expiré | false | true | "0" |
| POL-100003 | Couverture AUTO exclue | true | false | "0" |
| POL-100004 | Plafond de 5 000 € | true | true | "5000.00" |

#### Identité — `identity-soap`

La [collection SOAP](services/identity-soap/tests/identity.postman_collection.json) utilise le port `8081`. Elle vérifie que le WSDL publie `verifyIdentity`, puis envoie deux demandes. Pour l’identifiant `1`, Capitaine Haddock doit obtenir `verified=true` et Capitaine Tournesol `verified=false`.

```bash
docker run --rm --network host \
  -v "$PWD/services/identity-soap/tests:/etc/newman:ro" \
  postman/newman:alpine run identity.postman_collection.json
```

Newman doit afficher 3 requêtes, 6 assertions et 0 échec.

#### Fraude — `fraud-service` et `fraud-rest-adapter`

Démarrer les deux conteneurs depuis la racine du projet.

```bash
docker compose up -d --build fraud-service fraud-rest-adapter
```

Appeler `EvaluateFraud` en gRPC sur le port `50051`. Le montant est exprimé en **centimes**.

```bash
for cents in 300000 800000 2500000; do
  docker run --rm --network host \
    -v "$PWD/services/fraud-service/fraud.proto:/protos/fraud.proto:ro" \
    fullstorydev/grpcurl -plaintext -import-path /protos -proto fraud.proto \
    -d "{\"claimId\":\"haddock-demo\",\"claimType\":\"AUTO\",\"claimedAmountCents\":\"$cents\"}" \
    localhost:50051 fraud.FraudService/EvaluateFraud
done
```

| Montant déclaré | `fraudScore` attendu | `fraudRisk` attendu |
|---|---:|---|
| 3 000 € | 20 | LOW |
| 8 000 € | 50 | MEDIUM |
| 25 000 € | 90 | HIGH |

Tester le même dossier de 3 000 € via l’adaptateur REST sur le port `3004`. Il reçoit le montant en euros et appelle le serveur gRPC.

```bash
curl -i http://localhost:3004/api/fraud/evaluate \
  -H 'Content-Type: application/json' \
  -d '{"claimId":"haddock-demo","claimType":"AUTO","claimedAmount":"3000.00"}'
```

La réponse attendue est HTTP 200 avec `{"fraudScore":20,"fraudRisk":"LOW"}`.

#### Documents — `document-service`

La base PostgreSQL doit contenir la migration qui ajoute `documents.content` (type `BYTEA`). Exécuter les blocs dans le même terminal. Chaque essai crée un sinistre AUTO distinct et conserve ses pièces en base.

```bash
docker compose up -d --build --wait claim-service document-service
curl -i http://localhost:3003/health
curl -i http://localhost:3003/api/documents/requirements/AUTO
curl -i http://localhost:3003/api/documents/requirements/INCONNU
```

Les deux premiers appels renvoient HTTP 200. Pour AUTO, les pièces requises sont `constat` et `photo_degats`. Le type inconnu renvoie HTTP 400.

```bash
claim_id=$(curl -fsS http://localhost:3001/api/claims \
  -H 'Content-Type: application/json' \
  -d '{"customerId":"1","firstName":"Capitaine","lastName":"Haddock","email":"test@example.test","policyNumber":"POL-1234","claimType":"AUTO","claimedAmount":3000,"description":"Test des pièces AUTO"}' \
  | python3 -c 'import json, sys; print(json.load(sys.stdin)["id"])')
docs_url="http://localhost:3003/api/claims/$claim_id/documents"
```

Chaque dépôt multipart accepte un fichier de 5 Mo maximum et renvoie HTTP 201 avec le statut `PENDING`. Chaque appel à `validate` renvoie HTTP 200 avec le résultat global et le détail par pièce.

```bash
# MISSING : déposer le constat seul. Il est valide, mais la photo manque.
printf 'Collision de Haddock\n' | curl -i "$docs_url" \
  -F 'documentType=constat' -F 'file=@-;filename=constat.txt'
curl -i -X POST "$docs_url/validate"

# INVALID : déposer une photo vide.
curl -i "$docs_url" -F 'documentType=photo_degats' -F 'file=@/dev/null;filename=vide.jpg'
curl -i -X POST "$docs_url/validate"

# VALID : adapter ce chemin à une image locale non vide de moins de 5 Mo.
photo="$HOME/Images/haddock.jpg"
curl -i "$docs_url" -F 'documentType=photo_degats' -F "file=@$photo"
curl -i -X POST "$docs_url/validate"
```

La validation simulée examine le dépôt le plus récent de chaque pièce requise. Elle vérifie que le contenu est non vide et que sa longueur en base correspond à la taille enregistrée.

#### Indemnisation — `compensation-service`

```bash
docker compose up -d --build --wait compensation-service
```

Ouvrir [GraphiQL](http://localhost:3007/graphql) et exécuter chaque requête séparément. Les deux exemples utilisent les conditions de `POL-100004` (plafond de 5 000 €, taux de 80 %, franchise de 500 €).

**Montant plafonné.** Sur 7 000 € déclarés, le service retient 5 000 €, applique le taux puis déduit la franchise. La réponse attendue contient `eligibleAmount: "5000.00"` et `payableAmount: "3500.00"`.

```graphql
query TesterContratPlafonne {
  calculateCompensation(input: {
    claimedAmount: "7000.00"
    maxAmount: "5000.00"
    coverageRate: "0.8000"
    deductible: "500.00"
  }) {
    eligibleAmount
    payableAmount
  }
}
```

**Franchise supérieure au montant couvert.** Sur 100 € déclarés, les 80 € couverts sont inférieurs à la franchise. La réponse attendue contient `eligibleAmount: "100.00"` et `payableAmount: "0.00"`.

```graphql
query TesterFranchise {
  calculateCompensation(input: {
    claimedAmount: "100.00"
    maxAmount: "5000.00"
    coverageRate: "0.8000"
    deductible: "500.00"
  }) {
    eligibleAmount
    payableAmount
  }
}
```

#### Paiements — `payment-service`

Depuis la racine du projet, démarrer les services avec une base PostgreSQL migrée. Exécuter les deux blocs suivants dans le même terminal Bash. Chaque essai crée deux sinistres distincts et simule un paiement de 3 500 € par sinistre.

```bash
docker compose up -d --build --wait claim-service payment-service
payment_url=http://localhost:3005/api/payments

for compte in DEMO-OK DEMO-REFUS; do
  claim_id=$(curl -fsS http://localhost:3001/api/claims \
    -H 'Content-Type: application/json' \
    -d '{"customerId":"1","firstName":"Capitaine","lastName":"Haddock","email":"test@example.test","policyNumber":"POL-100004","claimType":"AUTO","claimedAmount":7000,"description":"Test du paiement"}' \
    | python3 -c 'import json, sys; print(json.load(sys.stdin)["id"])') || break

  decision=$(curl -fsS "$payment_url/authorize" \
    -H 'Content-Type: application/json' \
    -d "{\"claimId\":\"$claim_id\",\"amount\":\"3500.00\",\"iban\":\"$compte\"}") || break
  echo "$compte : $decision"
  payment_id=$(python3 -c 'import json, sys; print(json.load(sys.stdin)["id"])' <<< "$decision") || break
  if [[ $compte == DEMO-OK ]]; then
    authorized_id=$payment_id
  else
    refused_id=$payment_id
  fi
done
```

Les deux créations renvoient HTTP 201. Vérifier `authorized: true` et `AUTHORIZED` pour DEMO-OK, puis `authorized: false` et `REJECTED` pour DEMO-REFUS. Le bloc conserve les identifiants des **paiements** pour les appels d’exécution.

```bash
for essai in 1 2; do
  echo "Exécution du paiement autorisé, appel $essai"
  curl -sS -X POST -w '\nHTTP %{http_code}\n' "$payment_url/$authorized_id/execute"
done

curl -sS -X POST -w '\nHTTP %{http_code}\n' "$payment_url/$refused_id/execute"
```

Les deux appels sur le paiement autorisé doivent renvoyer HTTP 200, le statut `PAID` et **le même `transactionId`**. L’exécution du paiement refusé doit renvoyer HTTP 409 avec le statut `REJECTED`.

#### Notifications — `notification-service`

Avec une base PostgreSQL migrée, démarrer les deux services depuis la racine du projet. Ce scénario Bash utilise Python 3 pour lire le JSON. Il crée un sinistre dédié et simule un envoi par modèle, y compris pour les différentes issues possibles d’un même dossier.

```bash
docker compose up -d --build --wait claim-service notification-service
```

```bash
(
  set -euo pipefail
  claim_id=$(curl -fsS http://localhost:3001/api/claims \
    -H 'Content-Type: application/json' \
    -d '{"customerId":"1","firstName":"Capitaine","lastName":"Haddock","email":"test@example.test","policyNumber":"POL-100004","claimType":"AUTO","claimedAmount":7000,"description":"Test des 11 notifications"}' \
    | python3 -c 'import json, sys; print(json.load(sys.stdin)["id"])')
  url="http://localhost:3006/api/claims/$claim_id/notifications"

  templates=(SUBMITTED REJECTED_IDENTITY REJECTED_POLICY REJECTED_FRAUD_RISK
    AWAITING_DOCUMENTS SUSPENDED REJECTED_DOCUMENTS REJECTED_EXPERT
    REJECTED_PAYMENT APPROVED PAID)

  for template in "${templates[@]}"; do
    code=$(curl -sS -o /dev/null -w '%{http_code}' "$url" \
      -H 'Content-Type: application/json' -d "{\"template\":\"$template\"}")
    echo "$template : HTTP $code"
    [[ $code == 201 ]] || exit 1
  done

  curl -fsS "$url" | python3 -c '
import json, sys
rows = json.load(sys.stdin)
assert sorted(row["template"] for row in rows) == sorted(sys.argv[2:])
assert all(row["claimId"] == sys.argv[1] and row["channel"] == "EMAIL"
           and row["sentAt"] and row["message"] for row in rows)
print(f"{len(rows)} notifications relues pour le dossier {sys.argv[1]}")
' "$claim_id" "${templates[@]}"
)
```

Résultat attendu : onze créations HTTP 201, puis onze notifications relues sur le même dossier, une par modèle. Le modèle `REJECTED_PAYMENT` correspond au refus du paiement et `PAID` à son exécution.

### Tester l’interface client

Depuis la racine du projet, avec la base applicative migrée (y compris `documents.content`), construire l’interface et démarrer ses services.

```bash
docker compose up -d --build --wait frontend
```

1. Ouvrir [Mes sinistres](http://localhost:3000). **Déclarer un sinistre** est sélectionné. Saisir l’identifiant client `1`, le prénom `Capitaine`, le nom `Haddock`, l’adresse `test@example.test`, le contrat `POL-1234`, le type **Automobile**, le montant `3000` et la description `Collision à l'arret d'un feu rouge`. Cliquer sur **Envoyer la déclaration** et copier le numéro affiché sous **Déclaration enregistrée**.
2. Recharger la page. Dans **Dossier existant**, coller ce numéro et cliquer sur **Consulter mon dossier**. Vérifier le statut **Déclaré**, l’étape datée **Déclaration reçue** et la liste de notifications vide pour ce nouveau dossier.
3. Dans **Pièces justificatives**, envoyer un fichier texte non vide pour le constat, puis une image pour la photo des dégâts (5 Mio maximum par fichier). Après le premier envoi, le constat doit afficher **Validée** et la photo **À fournir**. Après le second, les deux pièces doivent afficher **Validée**. Rouvrir le dossier avec le même numéro pour vérifier que ces statuts sont conservés.
4. Pour tester une liste de notifications remplie, exécuter le scénario des onze modèles de la section **Notifications** ci-dessus. Il affiche à la fin le numéro du dossier de test créé sur la machine. Ouvrir ce numéro dans **Dossier existant** et vérifier les onze messages datés. Le bouton **Actualiser le suivi** recharge le statut, l’historique et les notifications.

## 3. Tâches à effectuer, dans l’ordre

### Phase 1 — Socle et données

**Périmètre validé : `claim-service` et la base applicative.** Cette section ne liste plus que le travail restant.

1. **Phase 2 — initialiser chaque autre service au moment de son implémentation** : `package.json`, lockfile, `tsconfig.json`, configuration des ports et de l’environnement, Dockerfile et `.dockerignore` adapté à son contexte. Ne pas créer de coquilles vides supplémentaires.
2. **Phase 4 — aligner Bonita Studio et le runtime Compose** : confirmer la version exacte du Studio avant de figer l’image. La version `2024.3` reste une hypothèse.
3. **Phases 5 et 6 — préparer une installation depuis une base vierge** : documenter puis automatiser `prisma migrate deploy` et `prisma db seed`, avec les adresses `localhost` hors Docker et `postgres` dans Compose, et tester la procédure dans un environnement propre.
4. **Avant la livraison — traiter la dette des dépendances** : examiner les alertes `npm audit` restantes sur `effect` sans utiliser `npm audit fix --force`, puis documenter la correction ou le risque accepté.

### Phase 2 — Implémenter et tester les services avant le workflow

**À la fin de cette phase, chaque service doit démarrer seul, exposer `/health` lorsque c’est applicable et posséder ses tests et sa documentation d’API.**

### Phase 4 — Workflow Bonita

12. **Concevoir et déployer le processus — conception faite, déploiement BLOQUÉ.**
    **Fait (Bonita Studio Community 2025.2, projet `claimprocess`, export `bonita/diagrams/claimprocess-1.0.bos`) :** pools **Client, Assureur, Agence d’identité et Banque**, passerelles et chemins de rejet, 7 connecteurs configurés (policy REST, identité SOAP appelée via REST, fraude via l’adaptateur REST `fraud-rest-adapter`, indemnisation GraphQL, paiement authorize/execute, notification), tâches humaines « Relire documents » et « Décision expert » avec formulaires, acteur porté par la lane Expert (utilisateur `expert`).
    **Blocage :** dans Bonita 2025.2, l’image Docker `bonita:2025.2` seule ne permet **plus de déployer un processus séparément** (API REST d’upload supprimée depuis 2023.2, ni Administrator/User Application ni menu d’import dans l’image nue). Le déploiement documenté passe par un build Maven du projet Studio (`mvn clean package -Pdocker -Dbonita.environment=local`) qui produit une image contenant runtime + processus + portails ; **ce build a échoué sur le poste et la cause n’est pas diagnostiquée** (message d’erreur non conservé). Conséquence : le processus n’est pas exécutable sur le runtime Docker (`localhost:8090`), l’utilisateur `expert` ne peut pas faire ses tâches, et la tâche 13 est bloquée en aval. Pour débloquer : relancer le build en conservant les dernières lignes d’erreur, ou documenter honnêtement dans le rendu que le processus est conçu et testé dans le runtime embarqué du Studio mais non déployé sur Docker.
13. **Relier Bonita à l’application.** Authentifier `claim-service` auprès de Bonita, démarrer une instance à chaque déclaration et mettre à jour le statut ainsi que l’historique après chaque étape. Déployer le processus `.bos` et vérifier que le même utilisateur peut effectuer la relecture des documents puis la décision d’expertise.

### Phase 5 — Intégration et exécution complète

14. **Tester tous les parcours de bout en bout.** Vérifier au minimum : chemin nominal jusqu’à `PAID`, rejet d’identité, rejet de police, rejet pour fraude, documents manquants/invalides, rejet de l’expert, refus de paiement et indemnisation plafonnée.
15. **Valider toute la plateforme Docker.** Ajouter les sources et artefacts manquants, construire toutes les images, démarrer Compose, exécuter migrations et seed, déployer Bonita et vérifier les healthchecks. Tester la procédure depuis un environnement propre, pas seulement depuis votre poste.
16. **Ajouter les bonus seulement après le chemin nominal.** Connecteur de base Bonita, sous-processus, gestion d’erreurs, suspension de cas et timer de documents, si le temps le permet.

### Phase 6 — Documentation, démonstration et rendu

17. **Finaliser les API et leurs tests.** Réunir Swagger/OpenAPI pour REST, le WSDL pour SOAP, le `.proto` pour gRPC, GraphiQL pour GraphQL et une collection Postman avec assertions. Conserver les commandes `grpcurl` utilisées.
18. **Préparer la démonstration de 20 minutes.** Répéter les scénarios, montrer le BPMN, le portail Bonita, les quatre protocoles et le suivi client. Prévoir une solution de secours en cas de problème Docker.
19. **Préparer la livraison.** Rédiger `readme.txt` avec les commandes réellement testées, les identifiants de démonstration et l’ordre de démarrage. Remplir honnêtement le bulletin, créer les slides, sortir `.env` du Git, puis produire l’unique ZIP à déposer sur Moodle après la présentation.

## 4. Priorité

**Services → tests d’API → frontend → workflow Bonita → intégration complète → démonstration et livraison.** Ne pas commencer par les fonctions bonus tant que le parcours nominal n’est pas exécutable de bout en bout.
