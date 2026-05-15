using './main.bicep'

param environmentName = 'dev'
param location = 'southafricanorth'
param appName = 'tjabane-strang'

// Replace these with images that have been pushed to the provisioned Azure Container Registry
// or to another registry reachable by Azure Container Apps.
param apiImage = 'replace-me.azurecr.io/tjabane-api:latest'
param webImage = 'replace-me.azurecr.io/tjabane-web:latest'

param openAiModel = 'gpt-5.4-mini'
