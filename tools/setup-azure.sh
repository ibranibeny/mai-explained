#!/usr/bin/env bash
# One-time, keyless setup so the "Narrate with MAI-Voice" GitHub workflow can call MAI-Voice
# in your Microsoft Foundry resource with Microsoft Entra ID. Run it in Azure Cloud Shell (Bash),
# signed in to the tenant that owns the Foundry resource.
#
# It creates, in the Foundry resource's resource group:
#   - a user-assigned managed identity           (default name: id-mai-explained-narrator)
#   - a GitHub federated credential on it          (only main branch of the repo can sign in)
#   - the "Cognitive Services Speech User" role    (scoped to the Foundry resource only)
# No keys or secrets are created, read or printed.
#
# Optional overrides: REPO=owner/name REGION=eastus2 FOUNDRY=<resource-name> ID_NAME=<identity-name>
set -euo pipefail
REPO="${REPO:-ibranibeny/mai-explained}"
REGION="${REGION:-eastus2}"
ID_NAME="${ID_NAME:-id-mai-explained-narrator}"
FOUNDRY="${FOUNDRY:-}"

ACCOUNT=$(az account show --query user.name -o tsv)
TENANT=$(az account show --query tenantId -o tsv)
echo "Signed in as ${ACCOUNT}"

# 1) Find Foundry / AI Services / Speech resources in the region (all enabled subscriptions of this tenant)
ROWS=()
for s in $(az account list --query "[?state=='Enabled' && tenantId=='${TENANT}'].id" -o tsv); do
  while IFS= read -r line; do [ -n "$line" ] && ROWS+=("$line"); done < <(
    az cognitiveservices account list --subscription "$s" \
      --query "[?location=='${REGION}' && (kind=='AIServices' || kind=='SpeechServices')].[id,name,kind,properties.customSubDomainName]" \
      -o tsv 2>/dev/null | tr '\t' '|')
done
if [ -n "$FOUNDRY" ]; then
  F=(); for r in "${ROWS[@]}"; do [ "$(cut -d'|' -f2 <<<"$r")" = "$FOUNDRY" ] && F+=("$r"); done; ROWS=("${F[@]}")
fi
if [ "${#ROWS[@]}" -gt 1 ]; then
  F=(); for r in "${ROWS[@]}"; do [ "$(cut -d'|' -f3 <<<"$r")" = "AIServices" ] && F+=("$r"); done
  [ "${#F[@]}" -ge 1 ] && ROWS=("${F[@]}")
fi
if [ "${#ROWS[@]}" -eq 0 ]; then echo "No Foundry or Speech resource found in ${REGION}."; exit 2; fi
if [ "${#ROWS[@]}" -gt 1 ]; then
  echo "Several Foundry resources in ${REGION}:"; for r in "${ROWS[@]}"; do echo "  - $(cut -d'|' -f2 <<<"$r")"; done
  echo "Run again with FOUNDRY=<name>."; exit 2
fi
IFS='|' read -r RID NAME KIND SUBDOMAIN <<<"${ROWS[0]}"
SUB=$(cut -d/ -f3 <<<"$RID"); RG=$(cut -d/ -f5 <<<"$RID")
az account set --subscription "$SUB"
if [ -z "$SUBDOMAIN" ] || [ "$SUBDOMAIN" = "None" ]; then
  echo "${NAME} has no custom domain, which Entra ID sign-in needs. Add one under Networking, then re-run."; exit 3
fi
ENDPOINT="https://${SUBDOMAIN}.cognitiveservices.azure.com/"
echo "Foundry resource: ${NAME} (${KIND}) in ${RG}"

# 2) Managed identity
az identity create -g "$RG" -n "$ID_NAME" -l "$REGION" --tags purpose=mai-explained-narration -o none
CLIENT_ID=$(az identity show -g "$RG" -n "$ID_NAME" --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -g "$RG" -n "$ID_NAME" --query principalId -o tsv)
echo "Managed identity: ${ID_NAME}"

# 3) Federated credential: only workflows on the main branch of the repo can sign in
if az identity federated-credential show --identity-name "$ID_NAME" -g "$RG" -n github-main -o none 2>/dev/null; then
  echo "Federated credential github-main already exists"
else
  az identity federated-credential create --identity-name "$ID_NAME" -g "$RG" -n github-main \
    --issuer https://token.actions.githubusercontent.com \
    --subject "repo:${REPO}:ref:refs/heads/main" \
    --audiences api://AzureADTokenExchange -o none
  echo "Federated credential: repo:${REPO}:ref:refs/heads/main"
fi
# GitHub can also send the subject with immutable IDs (owner@id/repo@id); trust that form too
IDS=$(curl -fsSL "https://api.github.com/repos/${REPO}" 2>/dev/null | python3 -c 'import json,sys; d=json.load(sys.stdin); print("%s@%s/%s@%s" % (d["owner"]["login"], d["owner"]["id"], d["name"], d["id"]))' 2>/dev/null || true)
if [ -n "$IDS" ]; then
  if az identity federated-credential show --identity-name "$ID_NAME" -g "$RG" -n github-main-ids -o none 2>/dev/null; then
    echo "Federated credential github-main-ids already exists"
  else
    az identity federated-credential create --identity-name "$ID_NAME" -g "$RG" -n github-main-ids \
      --issuer https://token.actions.githubusercontent.com \
      --subject "repo:${IDS}:ref:refs/heads/main" \
      --audiences api://AzureADTokenExchange -o none
    echo "Federated credential: repo:${IDS}:ref:refs/heads/main"
  fi
fi

# 4) Data-plane role on the Foundry resource only (retries while the identity propagates)
for i in 1 2 3 4 5 6 7 8 9 10; do
  if az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
       --role "Cognitive Services Speech User" --scope "$RID" -o none 2>/tmp/mai-ra.err; then
    echo "Role: Cognitive Services Speech User on ${NAME}"; break
  fi
  if grep -qi "exists" /tmp/mai-ra.err; then echo "Role already assigned"; break; fi
  echo "Waiting for the identity to be ready (${i})..."; sleep 15
  [ "$i" -eq 10 ] && { cat /tmp/mai-ra.err; exit 4; }
done

# 5) Value for the GitHub Actions variable MAI_SPEECH (identifiers only, no secrets)
echo
echo "Set this as the repository variable MAI_SPEECH (Settings > Secrets and variables > Actions > Variables):"
printf '{"client_id":"%s","tenant":"%s","endpoint":"%s","region":"%s","resource_id":"%s"}\n' \
  "$CLIENT_ID" "$TENANT" "$ENDPOINT" "$REGION" "$RID"
