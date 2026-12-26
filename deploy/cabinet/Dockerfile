# Practice app image (cabinet.drana.ro) for Google Cloud Run. Build from the
# repository root:
#   docker build -f deploy/cabinet/Dockerfile .
# The production build bundles express and the workspace packages into
# apps/cabinet-api/dist/main.js; the app (apps/cabinet-app) is built to
# static files and served by the API on the same origin.

FROM node:24-slim AS build
WORKDIR /workspace
ENV NX_NO_CLOUD=true NX_DAEMON=false
# Every workspace package.json must be listed here, or npm ci does not link
# it and the build cannot resolve its @org/... import
# (checked by tools/check-dockerfile-workspaces.mjs).
COPY package.json package-lock.json ./
COPY apps/dentaxlab-api/package.json apps/dentaxlab-api/
COPY apps/drana-website/package.json apps/drana-website/
COPY apps/dentaxlab-app/package.json apps/dentaxlab-app/
COPY apps/dentaxlab-app-e2e/package.json apps/dentaxlab-app-e2e/
COPY apps/dentaxlab-website/package.json apps/dentaxlab-website/
COPY apps/cabinet-api/package.json apps/cabinet-api/
COPY apps/cabinet-app/package.json apps/cabinet-app/
COPY libs/dentaxlab-app/util-i18n/package.json libs/dentaxlab-app/util-i18n/
COPY libs/dentaxlab-app/data-access-auth/package.json libs/dentaxlab-app/data-access-auth/
COPY libs/dentaxlab-app/feature-auth/package.json libs/dentaxlab-app/feature-auth/
COPY libs/dentaxlab-app/feature-doctors/package.json libs/dentaxlab-app/feature-doctors/
COPY libs/dentaxlab-app/feature-services/package.json libs/dentaxlab-app/feature-services/
COPY libs/dentaxlab-app/feature-users/package.json libs/dentaxlab-app/feature-users/
COPY libs/dentaxlab-app/feature-works/package.json libs/dentaxlab-app/feature-works/
COPY libs/cabinet-app/util-i18n/package.json libs/cabinet-app/util-i18n/
COPY libs/ui/package.json libs/ui/
COPY packages/api/auth/package.json packages/api/auth/
COPY packages/api/data/package.json packages/api/data/
COPY packages/api/doctors/package.json packages/api/doctors/
COPY packages/api/products/package.json packages/api/products/
COPY packages/api/services/package.json packages/api/services/
COPY packages/api/works/package.json packages/api/works/
COPY packages/cabinet-api/appointments/package.json packages/cabinet-api/appointments/
COPY packages/cabinet-api/auth/package.json packages/cabinet-api/auth/
COPY packages/cabinet-api/catalog/package.json packages/cabinet-api/catalog/
COPY packages/cabinet-api/patients/package.json packages/cabinet-api/patients/
COPY packages/cabinet-api/core/package.json packages/cabinet-api/core/
COPY packages/cabinet-api/digest/package.json packages/cabinet-api/digest/
COPY packages/cabinet-api/money/package.json packages/cabinet-api/money/
COPY packages/cabinet-api/photos/package.json packages/cabinet-api/photos/
COPY packages/cabinet-api/consents/package.json packages/cabinet-api/consents/
COPY packages/cabinet-api/data/package.json packages/cabinet-api/data/
COPY packages/shared/models/package.json packages/shared/models/
COPY libs/cabinet-app/data-access/package.json libs/cabinet-app/data-access/
COPY libs/cabinet-app/feature-agenda/package.json libs/cabinet-app/feature-agenda/
COPY libs/cabinet-app/feature-consents/package.json libs/cabinet-app/feature-consents/
COPY libs/cabinet-app/feature-money/package.json libs/cabinet-app/feature-money/
COPY libs/cabinet-app/feature-auth/package.json libs/cabinet-app/feature-auth/
COPY libs/cabinet-app/feature-patients/package.json libs/cabinet-app/feature-patients/
COPY libs/cabinet-app/feature-settings/package.json libs/cabinet-app/feature-settings/
COPY libs/cabinet-app/ui-signature/package.json libs/cabinet-app/ui-signature/
COPY packages/shared/cabinet-models/package.json packages/shared/cabinet-models/
COPY packages/shared/test-utils/package.json packages/shared/test-utils/
RUN npm ci
COPY . .
RUN npx nx run @org/cabinet-api:build:production --thirdParty=true
RUN npx nx run @org/cabinet-app:build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY --from=build /workspace/apps/cabinet-api/dist/main.js ./main.js
COPY --from=build /workspace/apps/cabinet-api/dist/migrations ./migrations
COPY --from=build /workspace/apps/cabinet-api/dist/fonts ./fonts
COPY --from=build /workspace/apps/cabinet-app/dist ./app
USER node
EXPOSE 8080
CMD ["node", "main.js"]
