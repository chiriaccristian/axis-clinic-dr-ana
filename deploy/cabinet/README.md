# Practice app on Google Cloud Run (cabinet.drana.ro)

One Cloud Run service runs the practice API (`apps/cabinet-api`) and serves
the app (`apps/cabinet-app`) from the same address. It is built from
`deploy/cabinet/Dockerfile` by `.github/workflows/deploy-cabinet-api.yml`:

| Trigger                     | GitHub environment   | Google Cloud project (proposed) | Address                 |
| --------------------------- | -------------------- | ------------------------------- | ----------------------- |
| push to `develop`           | `cabinet-test`       | `drana-cabinet-test`            | `cabinet-test.drana.ro` |
| tag `cabinet-v*`, or `main` | `cabinet-production` | `drana-cabinet-prod`            | `cabinet.drana.ro`      |

Production is released with a tag, so the practice app can go live without
merging `develop` into `main` (a push to `main` also publishes drana.ro and
DentaXLab). See "Releasing to production" at the end.

The projects are **separate from DentaXLab**: own database, own keys. Patient
data is health data (GDPR art. 9), so the test project gets fictional data
only. Until an environment has its variables, the workflow skips the deploy
and stays green.

Do the steps below for the test project first. When the test app works, do
them again for production with the production values.

## 1. Create the Google Cloud project (console, once per environment)

1. console.cloud.google.com → project picker → **New project** →
   name `drana-cabinet-test` (production: `drana-cabinet-prod`).
2. Billing → link the project to the billing account.
3. Open **Cloud Shell** (the `>_` icon, top right). Every block below is
   pasted there as a whole.

## 2. Deploy access for GitHub

```bash
PROJECT_ID=drana-cabinet-test        # production: drana-cabinet-prod
ENVIRONMENT=cabinet-test             # production: cabinet-production
REGION=europe-west1
REPO=chiriaccristian/axis-clinic-dr-ana

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com cloudscheduler.googleapis.com \
  sqladmin.googleapis.com secretmanager.googleapis.com iam.googleapis.com

gcloud artifacts repositories create cabinet --repository-format=docker --location="$REGION"

gcloud iam service-accounts create github-deploy
SA="github-deploy@$PROJECT_ID.iam.gserviceaccount.com"
sleep 30 # a new service account takes a few seconds to become visible
for ROLE in roles/run.admin roles/artifactregistry.writer roles/iam.serviceAccountUser roles/cloudscheduler.admin; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" --role="$ROLE" --condition=None
done

# Keyless login from GitHub Actions, only for this repo and this environment.
gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.environment=assertion.environment" \
  --attribute-condition="assertion.repository=='$REPO' && assertion.environment=='$ENVIRONMENT'"

PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"

echo "GCP_PROJECT_ID=$PROJECT_ID"
echo "GCP_WIF_PROVIDER=projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github"
echo "GCP_SERVICE_ACCOUNT=$SA"
```

## 3. Database, encryption key and e-mail key

```bash
PROJECT_ID=drana-cabinet-test        # production: drana-cabinet-prod
ENVIRONMENT=test                     # production: production
REGION=europe-west1
INSTANCE=cabinet-db
DATABASE=cabinet

gcloud config set project "$PROJECT_ID"

# The account the app runs as (least privilege).
gcloud iam service-accounts create cabinet-runtime
RUNTIME_SA="cabinet-runtime@$PROJECT_ID.iam.gserviceaccount.com"
sleep 30

# --- Cloud SQL (PostgreSQL 17), daily backups ---
if [ "$ENVIRONMENT" = production ]; then
  SIZE_FLAGS="--tier=db-g1-small --enable-point-in-time-recovery --retained-backups-count=30"
else
  SIZE_FLAGS="--tier=db-f1-micro --retained-backups-count=7"
fi
POSTGRES_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=' | cut -c1-32)
gcloud sql instances create "$INSTANCE" \
  --database-version=POSTGRES_17 --edition=enterprise $SIZE_FLAGS \
  --region="$REGION" --storage-type=SSD --storage-size=10 --storage-auto-increase \
  --backup-start-time=02:00 --ssl-mode=ENCRYPTED_ONLY \
  --database-flags=cloudsql.iam_authentication=on \
  --deletion-protection --root-password="$POSTGRES_PASSWORD"
gcloud sql databases create "$DATABASE" --instance="$INSTANCE"
printf '%s' "$POSTGRES_PASSWORD" | gcloud secrets create cabinet-db-postgres-password \
  --replication-policy=user-managed --locations="$REGION" --data-file=-

# The app logs in with its service account (IAM auth), no password.
for ROLE in roles/cloudsql.client roles/cloudsql.instanceUser; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:$RUNTIME_SA" --role="$ROLE" --condition=None
done
DB_IAM_USER="cabinet-runtime@$PROJECT_ID.iam"
gcloud sql users create "$DB_IAM_USER" --instance="$INSTANCE" --type=cloud_iam_service_account
cloud-sql-proxy "$PROJECT_ID:$REGION:$INSTANCE" --port 9470 &
sleep 5
PGPASSWORD="$(gcloud secrets versions access latest --secret=cabinet-db-postgres-password)" \
  psql "host=127.0.0.1 port=9470 user=postgres dbname=$DATABASE" <<SQL
GRANT ALL ON DATABASE $DATABASE TO "$DB_IAM_USER";
GRANT ALL ON SCHEMA public TO "$DB_IAM_USER";
SQL
kill %1

# --- Patient data key (32 random bytes) ---
openssl rand -base64 32 | tr -d '\n' | gcloud secrets create cabinet-data-key \
  --replication-policy=user-managed --locations="$REGION" --data-file=-

# --- Brevo API key (the evening e-mail) ---
read -rs -p "Brevo API key: " BREVO_KEY; echo
printf '%s' "$BREVO_KEY" | gcloud secrets create brevo-api-key \
  --replication-policy=user-managed --locations="$REGION" --data-file=-

for SECRET in cabinet-data-key brevo-api-key; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:$RUNTIME_SA" --role=roles/secretmanager.secretAccessor
done

# --- The account Cloud Scheduler signs the 22:00 call with ---
gcloud iam service-accounts create cabinet-digest
DIGEST_SA="cabinet-digest@$PROJECT_ID.iam.gserviceaccount.com"

unset POSTGRES_PASSWORD PGPASSWORD BREVO_KEY
echo "CLOUD_SQL_INSTANCE=$PROJECT_ID:$REGION:$INSTANCE"
echo "DB_NAME=$DATABASE"
echo "DB_IAM_USER=$DB_IAM_USER"
echo "CLOUD_RUN_SERVICE_ACCOUNT=$RUNTIME_SA"
echo "DIGEST_SERVICE_ACCOUNT=$DIGEST_SA"
```

**Keep an offline copy of the patient data key.** Without it the patient
records cannot be read, not even from a backup. Print it once and store it
somewhere safe outside Google (a password manager, or on paper in a safe):

```bash
gcloud secrets versions access latest --secret=cabinet-data-key; echo
```

Never change this secret once patients are saved.

## 3b. Patient photos (private bucket)

Photos go from the phone straight to a private bucket through links that
expire in minutes; the bucket is never public. Object names hold ids only.

```bash
PROJECT_ID=drana-cabinet-test        # production: drana-cabinet-prod
ORIGINS='"https://cabinet-test.drana.ro", "http://localhost:4500"'
# production: ORIGINS='"https://cabinet.drana.ro"'
BUCKET="$PROJECT_ID-patient-photos"
RUNTIME_SA="cabinet-runtime@$PROJECT_ID.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
gcloud services enable storage.googleapis.com
gcloud storage buckets create "gs://$BUCKET" --location=europe-west1 \
  --uniform-bucket-level-access --public-access-prevention \
  --soft-delete-duration=30d
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/storage.objectUser
# The links are signed by the runtime account itself (no key files).
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME_SA" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/iam.serviceAccountTokenCreator
cat > /tmp/cors.json <<JSON
[{"origin": [$ORIGINS], "method": ["GET", "PUT"],
  "responseHeader": ["Content-Type"], "maxAgeSeconds": 3600}]
JSON
gcloud storage buckets update "gs://$BUCKET" --cors-file=/tmp/cors.json
echo "PHOTOS_BUCKET=$BUCKET"
```

Add `PHOTOS_BUCKET` to the GitHub environment's variables (step 5). Then
console → IAM & Admin → Audit Logs → turn on _Data Read_ and _Data Write_
for **Google Cloud Storage** (who opened which file).

## 4. Google login (console)

1. APIs & Services → **OAuth consent screen** (Google Auth Platform) →
   **Get started**: app name "Cabinet Dr. Ana", support e-mail, audience
   **External**, contact e-mail.
2. **Audience** → leave the app in **Testing** and add both Gmail accounts
   under **Test users**. That is enough for Google login (the app lets in
   only the accounts in `CABINET_USERS` anyway). Publishing needs a homepage
   and a privacy policy link on the **Branding** page.
3. **Clients** (or APIs & Services → **Credentials**) → **Create client** →
   type **Web application**.
4. Authorized JavaScript origins: `https://cabinet-test.drana.ro`
   (production: `https://cabinet.drana.ro`), and for the test project also
   `http://localhost:4500`. No redirect URIs are needed.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is
   not a secret).

## 5. GitHub variables

GitHub → repository → Settings → Environments → **New environment**
`cabinet-test` (production: `cabinet-production`; add yourself as **Required
reviewer** there so each production deploy waits for you; if you limit
**Deployment branches and tags**, allow the tag pattern `cabinet-v*`). Add these as
**environment variables** (none is a password):

| Variable                    | Value                                                                    |
| --------------------------- | ------------------------------------------------------------------------ |
| `GCP_PROJECT_ID`            | from step 2                                                              |
| `GCP_WIF_PROVIDER`          | from step 2                                                              |
| `GCP_SERVICE_ACCOUNT`       | from step 2                                                              |
| `CLOUD_SQL_INSTANCE`        | from step 3                                                              |
| `DB_NAME`                   | from step 3                                                              |
| `DB_IAM_USER`               | from step 3                                                              |
| `CLOUD_RUN_SERVICE_ACCOUNT` | from step 3                                                              |
| `DIGEST_SERVICE_ACCOUNT`    | from step 3                                                              |
| `GOOGLE_CLIENT_ID`          | from step 4                                                              |
| `CABINET_USERS`             | `owner:<Dr. Ana's Gmail>,admin:<your Gmail>`                             |
| `CABINET_PRACTICE_NAME`     | `Cabinet Dr. Ana`                                                        |
| `MAIL_FROM`                 | a sender on the Brevo-verified domain, e.g. `no-reply@drana.ro`          |
| `MAIL_FROM_NAME`            | `Cabinet Dr. Ana`                                                        |
| `PHOTOS_BUCKET`             | from step 3b                                                             |
| `APP_URL`                   | `https://cabinet-test.drana.ro` (production: `https://cabinet.drana.ro`) |

`APP_URL` is also the address passkeys (login with fingerprint or Face ID)
are bound to, passed to the API as `WEBAUTHN_ORIGIN`. Without it only the
Google login is offered. Devices added on the test address must be added
again on the production one.

Then start a deploy. GitHub shows the **Run workflow** button only for
workflows that are on the default branch (`main`); until the practice app
reaches `main`, the first test deploy starts with the next merge into
`develop` that touches the app. The run
builds the image, starts the service, applies the database migrations and
creates the Cloud Scheduler job `cabinet-digest` (every day at 22:00,
Europe/Bucharest).

## 6. The address cabinet(-test).drana.ro

```bash
PROJECT_ID=drana-cabinet-test        # production: drana-cabinet-prod
DOMAIN=cabinet-test.drana.ro         # production: cabinet.drana.ro
gcloud config set project "$PROJECT_ID"
gcloud beta run domain-mappings create --service=cabinet --domain="$DOMAIN" --region=europe-west1
```

If Google asks to verify `drana.ro` first, run
`gcloud domains verify drana.ro` and follow the link (Search Console, with
the same Google account). Then in **cPanel → Zone Editor** for drana.ro add
a **CNAME** record: name `cabinet-test` (production: `cabinet`), value
`ghs.googlehosted.com.`. The HTTPS certificate appears by itself within
an hour.

## 7. E-mail delivery (Brevo, once for drana.ro)

Yahoo rejects mail from unauthenticated domains. In Brevo → Senders, Domains
& Dedicated IPs → **Domains** → make sure `drana.ro` shows SPF, DKIM and
DMARC as verified (add the records it shows in cPanel → Zone Editor). If
the CRM already sends from drana.ro, this is done.

## 8. After the first deploy

1. Open the address, log in with Google.
2. **Setări** → add the locations (partner clinics) and procedures.
3. **Setări → E-mail de seară** → enter the address that receives the
   22:00 e-mail and save. It is kept in the database, not in the repo.
4. To test the e-mail without waiting: console → Cloud Scheduler →
   `cabinet-digest` → **Force run**. It sends tomorrow's agenda once per day.

## Releasing to production

1. Check the version on `cabinet-test.drana.ro` first.
2. GitHub → repository → **Releases** → **Draft a new release** →
   **Choose a tag** → type a new tag such as `cabinet-v1.0.0` → **Target**:
   `develop` → **Publish release**.
3. Actions → _Deploy cabinet-api_ → the run waits for your approval of
   `cabinet-production` → **Review deployments** → **Approve**.

Each later release gets the next tag (`cabinet-v1.0.1`, `cabinet-v1.1.0`).
To go back, deploy an older tag again: Cloud Run → service `cabinet` →
**Revisions** → send all traffic to the previous revision. The database
migrations so far only add tables and columns, so an older revision still
runs on the newer schema.
