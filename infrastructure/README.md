# Infrastructure

Bicep templates for the Math Graph Learning App.

## Resources

`main.bicep` provisions:

- Azure Container Registry
- Log Analytics workspace
- Azure Container Apps managed environment
- FastAPI backend Container App
- Next.js frontend Container App

## Deploy

Create or choose a resource group:

```powershell
az group create --name rg-tjabane-strang-dev --location southafricanorth
```

Deploy the infrastructure:

```powershell
$registry = "tjabanedev46680"
$apiTag = "20260513195302"
$webTag = "20260513200413"

az deployment group create `
  --resource-group rg-tjabane-strang-dev `
  --template-file .\infrastructure\main.bicep `
  --parameters environmentName=dev location=southafricanorth appName=tjabane-strang containerRegistryName=$registry `
  --parameters apiImage="$registry.azurecr.io/tjabane-api:$apiTag" webImage="$registry.azurecr.io/tjabane-web:$webTag" openAiModel="gpt-5.4-mini" `
  --parameters openAiApiKey="<your-openai-api-key>"
```

The template outputs the API URL, web URL, and registry login server.

## Container Images

Build and push images before deploying, or redeploy after updating `apiImage` and `webImage`.

Example image names:

```text
<registry>.azurecr.io/tjabane-api:latest
<registry>.azurecr.io/tjabane-web:latest
```

The API container must listen on port `8000`; the web container must listen on port `3000`.

## Build Images With ACR

```powershell
$registry = "tjabanedev46680"
$tag = Get-Date -Format "yyyyMMddHHmmss"

az acr build --registry $registry --image "tjabane-api:$tag" .\tjabane.agent.strang.api
az acr build --registry $registry --image "tjabane-web:$tag" .\tjabane.agent.strang.web
```

## GitHub Actions CI/CD

The workflow in `.github/workflows/deploy.yml` builds both container images with
ACR Tasks, pushes them to Azure Container Registry, and redeploys this Bicep
template with the new image tags.

Create these GitHub repository secrets:

- `AZURE_CLIENT_ID`
- `AZURE_TENANT_ID`
- `AZURE_SUBSCRIPTION_ID`
- `OPENAI_API_KEY`

The Azure identity used by GitHub Actions needs permission to deploy to the
resource group and build/push images in the registry. For a small dev setup,
`Contributor` on the resource group is usually enough.

Example Azure setup:

```powershell
$subscriptionId = az account show --query id -o tsv
$tenantId = az account show --query tenantId -o tsv
$resourceGroup = "rg-tjabane-strang-dev"
$location = "southafricanorth"
$appName = "github-tjabane-strang"
$githubOrgOrUser = "<your-github-user-or-org>"
$githubRepo = "<your-github-repo>"

az group create --name $resourceGroup --location $location

$appId = az ad app create --display-name $appName --query appId -o tsv
$objectId = az ad sp create --id $appId --query id -o tsv

az role assignment create `
  --assignee-object-id $objectId `
  --assignee-principal-type ServicePrincipal `
  --role Contributor `
  --scope "/subscriptions/$subscriptionId/resourceGroups/$resourceGroup"

$credential = @{
  name = "github-main"
  issuer = "https://token.actions.githubusercontent.com"
  subject = "repo:${githubOrgOrUser}/${githubRepo}:ref:refs/heads/main"
  audiences = @("api://AzureADTokenExchange")
} | ConvertTo-Json

$credential | Set-Content -Path federated-credential.json
az ad app federated-credential create --id $appId --parameters federated-credential.json
Remove-Item federated-credential.json

Write-Host "AZURE_CLIENT_ID=$appId"
Write-Host "AZURE_TENANT_ID=$tenantId"
Write-Host "AZURE_SUBSCRIPTION_ID=$subscriptionId"
```

The workflow runs on pushes to `main` when application or infrastructure files
change, and it can also be started manually from the GitHub Actions tab.
