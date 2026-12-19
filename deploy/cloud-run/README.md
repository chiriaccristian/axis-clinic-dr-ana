# API on Google Cloud Run

The API (`apps/dentaxlab-api`) runs as a container on Cloud Run. The workflow
`.github/workflows/deploy-dentaxlab-api.yml` builds `deploy/cloud-run/Dockerfile`
and deploys it:

| Branch    | GitHub environment | Google Cloud project         | Domain (later)      |
| --------- | ------------------ | ---------------------------- | ------------------- |
| `develop` | `test`             | e.g. `crm-ultra-clinic-test` | `crm-test.drana.ro` |
| `main`    | `production`       | e.g. `crm-ultra-clinic-prod` | `crm.drana.ro`      |

Until an environment has its variables, the workflow skips the deploy.

Region: `europe-west1` (Belgium). It has Cloud Run, Cloud SQL and Firebase
Hosting, and costs less than `europe-central2` (Warsaw).

## One-time setup, per Google Cloud project

Run in Cloud Shell (console.cloud.google.com, the `>_` icon), once for the
test project and once for the production project. Set `ENVIRONMENT` to `test`
or `production`.

```bash
PROJECT_ID=crm-ultra-clinic-test
ENVIRONMENT=test
REGION=europe-west1
REPO=chiriaccristian/axis-clinic-dr-ana

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com

gcloud artifacts repositories create api --repository-format=docker --location="$REGION"

gcloud iam service-accounts create github-deploy
SA="github-deploy@$PROJECT_ID.iam.gserviceaccount.com"
sleep 30 # the new service account takes a few seconds to become visible to IAM
for ROLE in roles/run.admin roles/artifactregistry.writer roles/iam.serviceAccountUser; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" --role="$ROLE" --condition=None
done

# Keyless login from GitHub Actions, limited to this repo and this environment.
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

Then in GitHub: Settings → Environments → create `test` (and `production`) →
add the three printed values as **environment variables** (not secrets; none
of them is a password). For `production`, add yourself as a required reviewer
so every production deploy waits for approval.

## Database and files

The service catalog and CRM data live in **Cloud SQL for PostgreSQL**.
Service photos and documents live in a **private Cloud Storage bucket**;
the database keeps only their metadata (service, type, object path). The bucket is never public: the API checks access, then hands out a
signed URL that expires within minutes.

Everything stays in `europe-west1`. Use only fictional data in the test
project.

Run in Cloud Shell, after the one-time setup above. Start with the test
project.

```bash
PROJECT_ID=crm-ultra-clinic-test
ENVIRONMENT=test            # or production
REGION=europe-west1
INSTANCE=crm-db
DATABASE=crm
BUCKET="$PROJECT_ID-medical-files"
CORS_ORIGINS='"https://test.dentaxlab.ro", "https://crm-test.drana.ro", "http://localhost:4300"'
# For production: CORS_ORIGINS='"https://app.dentaxlab.ro", "https://crm.drana.ro"'
# Work photos are PUT from the browser straight to the bucket: every domain
# the CRM is opened on must be listed, or uploads fail with `upload_failed`.
# To change it on an existing bucket, re-run only the `--cors-file` step below.

gcloud config set project "$PROJECT_ID"
gcloud services enable sqladmin.googleapis.com storage.googleapis.com \
  secretmanager.googleapis.com iam.googleapis.com

# Service account the API runs as (least privilege, one per project).
gcloud iam service-accounts create api-runtime
RUNTIME_SA="api-runtime@$PROJECT_ID.iam.gserviceaccount.com"
sleep 30

# --- Cloud SQL (PostgreSQL 17) ---
# Test: smallest shared-core instance, daily backups.
# Production: dedicated 1 vCPU / 3.75 GB, backups + point-in-time recovery.
if [ "$ENVIRONMENT" = production ]; then
  SIZE_FLAGS="--tier=db-custom-1-3840 --enable-point-in-time-recovery --retained-backups-count=14"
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

# Keep the admin password in Secret Manager, not in the shell history of anyone.
printf '%s' "$POSTGRES_PASSWORD" | gcloud secrets create crm-db-postgres-password \
  --replication-policy=user-managed --locations="$REGION" --data-file=-

# The API logs in with its service account (IAM auth), no password.
for ROLE in roles/cloudsql.client roles/cloudsql.instanceUser; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:$RUNTIME_SA" --role="$ROLE" --condition=None
done
DB_IAM_USER="api-runtime@$PROJECT_ID.iam"
gcloud sql users create "$DB_IAM_USER" --instance="$INSTANCE" --type=cloud_iam_service_account

# Let the API user own its tables. psql runs through the Cloud SQL Auth Proxy
# (preinstalled in Cloud Shell); the admin password is read from Secret Manager.
cloud-sql-proxy "$PROJECT_ID:$REGION:$INSTANCE" --port 9470 &
sleep 5
PGPASSWORD="$(gcloud secrets versions access latest --secret=crm-db-postgres-password)" \
  psql "host=127.0.0.1 port=9470 user=postgres dbname=$DATABASE" <<SQL
GRANT ALL ON DATABASE $DATABASE TO "$DB_IAM_USER";
GRANT ALL ON SCHEMA public TO "$DB_IAM_USER";
SQL
kill %1

# --- Cloud Storage for photos and X-rays ---
gcloud storage buckets create "gs://$BUCKET" --location="$REGION" \
  --uniform-bucket-level-access --public-access-prevention \
  --soft-delete-duration=30d
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/storage.objectUser
# Signed URLs are signed with the runtime account itself (no key files).
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME_SA" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/iam.serviceAccountTokenCreator
# Browser uploads go straight to the bucket through a signed URL.
cat > /tmp/cors.json <<JSON
[{"origin": [$CORS_ORIGINS], "method": ["GET", "PUT"],
  "responseHeader": ["Content-Type"], "maxAgeSeconds": 3600}]
JSON
gcloud storage buckets update "gs://$BUCKET" --cors-file=/tmp/cors.json

unset POSTGRES_PASSWORD PGPASSWORD
echo "CLOUD_SQL_INSTANCE=$PROJECT_ID:$REGION:$INSTANCE"
echo "DB_NAME=$DATABASE"
echo "DB_IAM_USER=$DB_IAM_USER"
echo "MEDIA_BUCKET=$BUCKET"
echo "CLOUD_RUN_SERVICE_ACCOUNT=$RUNTIME_SA"
```

Add the five printed values as **variables** of the matching GitHub
environment (`test` or `production`). The next deploy then runs the API as
`api-runtime`, attaches the Cloud SQL instance and passes the values as
environment variables. Until they are set, the deploy works as before.

Also turn on access logging (who read which file): console → IAM &
Admin → Audit Logs → enable _Data Read_ and _Data Write_ for **Cloud SQL** and
**Google Cloud Storage**. Required in production, optional in test.

Encryption: both services encrypt at rest by default and the API connects
over TLS. Customer-managed keys (Cloud KMS) can be added for production later.

## Login and email

The API has three roles: `super_admin` (runs the platform, sees every
practice), `manager` (everything in their practice) and `doctor`. People log
in with a username and password; new accounts are created from an email
invitation. Invitation emails go through [Brevo](https://www.brevo.com) (EU).

**Brevo (once):** create an account, then Senders, Domains & Dedicated IPs →
Domains → add `drana.ro` and add the DNS records it shows (cPanel → Zone
Editor). Then SMTP & API → API keys → generate a key.

Run in Cloud Shell, per project. `read -s` keeps the values out of the screen
and the shell history.

```bash
PROJECT_ID=crm-ultra-clinic-test
RUNTIME_SA="api-runtime@$PROJECT_ID.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID"

read -rs -p "Brevo API key: " BREVO_KEY; echo
printf '%s' "$BREVO_KEY" | gcloud secrets create brevo-api-key \
  --replication-policy=user-managed --locations=europe-west1 --data-file=-

# Password of the first super admin (at least 10 characters).
read -rs -p "Super admin password: " ADMIN_PASSWORD; echo
printf '%s' "$ADMIN_PASSWORD" | gcloud secrets create crm-bootstrap-admin-password \
  --replication-policy=user-managed --locations=europe-west1 --data-file=-
unset BREVO_KEY ADMIN_PASSWORD

for SECRET in brevo-api-key crm-bootstrap-admin-password; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:$RUNTIME_SA" --role=roles/secretmanager.secretAccessor
done
```

Then add these **variables** to the GitHub environment:

| Variable                   | Example                     |
| -------------------------- | --------------------------- |
| `APP_URL`                  | `https://crm-test.drana.ro` |
| `MAIL_FROM`                | `no-reply@drana.ro`         |
| `MAIL_FROM_NAME`           | `DentaXLab`                 |
| `BOOTSTRAP_ADMIN_USERNAME` | your username               |
| `BOOTSTRAP_ADMIN_EMAIL`    | your email                  |

On the next deploy the API creates the super admin (only if none exists yet).
After your first login you can delete the two `BOOTSTRAP_ADMIN_*` variables
and the `crm-bootstrap-admin-password` secret.

Without `MAIL_FROM` nothing is emailed: the invitation response contains the
link, to send by hand.

`MAIL_FROM_NAME` is the sender name people see in their inbox. Change it in the
GitHub environment, not in the Cloud Run console: every deploy sets it again
from the environment variable.

## After the first deploy

The image also contains the CRM app (`apps/dentaxlab-app`), served by the API on the
same origin: `/` shows the app, `/api/*` is the API. The service starts
private; once it has login (above), make it reachable from browsers:

```bash
gcloud run services add-iam-policy-binding api --region="$REGION" \
  --member=allUsers --role=roles/run.invoker
```

Every API route still checks the session, role and practice.

### Custom domain

Use a Cloud Run domain mapping. Firebase Hosting is not an option: it drops
every cookie except `__session`, so the login cookie would never arrive.

1. Verify the domain once per Google account (adds a TXT record at `drana.ro`):

   ```bash
   gcloud domains verify drana.ro
   ```

2. Map the subdomain and add the CNAME it prints
   (`crm-test` → `ghs.googlehosted.com.`) at the DNS provider:

   ```bash
   gcloud beta run domain-mappings create --service=api \
     --domain=crm-test.drana.ro --region="$REGION"
   ```

   The HTTPS certificate is issued automatically, usually within an hour.

Domain mapping is a Preview feature with some extra latency; before
production, consider a global external Application Load Balancer instead.
`APP_URL` must match the domain, since invitation emails link to it.
