targetScope = 'resourceGroup'

@description('Short environment name used in resource names.')
@minLength(2)
@allowed([
  'dev'
  'test'
  'prod'
])
param environmentName string = 'dev'

@description('Azure region for all resources.')
param location string = resourceGroup().location

@description('Stable application name used to derive Azure resource names.')
@minLength(3)
@maxLength(32)
param appName string = 'tjabane-strang'

@description('Globally unique Azure Container Registry name. Use lowercase letters and numbers only.')
@minLength(5)
@maxLength(50)
param containerRegistryName string = take('tjabane${environmentName}${uniqueString(resourceGroup().id, appName, environmentName)}', 50)

@description('Container image for the FastAPI backend, for example myacr.azurecr.io/tjabane-api:latest.')
param apiImage string

@description('Container image for the Next.js frontend, for example myacr.azurecr.io/tjabane-web:latest.')
param webImage string

@secure()
@description('OpenAI API key consumed by the FastAPI backend.')
param openAiApiKey string

@description('OpenAI model name consumed by the FastAPI backend.')
param openAiModel string = 'gpt-5.4-mini'

@description('Minimum API container replicas.')
@minValue(0)
param apiMinReplicas int = 0

@description('Maximum API container replicas.')
@minValue(1)
param apiMaxReplicas int = 3

@description('Minimum web container replicas.')
@minValue(0)
param webMinReplicas int = 0

@description('Maximum web container replicas.')
@minValue(1)
param webMaxReplicas int = 3

@description('Container Apps CPU allocation for the API.')
param apiCpu string = '0.5'

@description('Container Apps memory allocation for the API.')
param apiMemory string = '1Gi'

@description('Container Apps CPU allocation for the web app.')
param webCpu string = '0.5'

@description('Container Apps memory allocation for the web app.')
param webMemory string = '1Gi'

var normalizedName = toLower(replace(appName, '.', '-'))
var namePrefix = '${normalizedName}-${environmentName}'
var logAnalyticsName = '${namePrefix}-logs'
var managedEnvironmentName = '${namePrefix}-cae'
var apiContainerAppName = '${namePrefix}-api'
var webContainerAppName = '${namePrefix}-web'

resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: logAnalyticsName
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

resource containerRegistry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: containerRegistryName
  location: location
  sku: {
    name: 'Basic'
  }
  properties: {
    adminUserEnabled: true
  }
}

resource managedEnvironment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: managedEnvironmentName
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logAnalytics.properties.customerId
        sharedKey: logAnalytics.listKeys().primarySharedKey
      }
    }
  }
}

resource apiContainerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: apiContainerAppName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    managedEnvironmentId: managedEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      registries: [
        {
          server: containerRegistry.properties.loginServer
          username: containerRegistryName
          passwordSecretRef: 'acr-password'
        }
      ]
      secrets: [
        {
          name: 'acr-password'
          value: containerRegistry.listCredentials().passwords[0].value
        }
        {
          name: 'openai-api-key'
          value: openAiApiKey
        }
      ]
      ingress: {
        external: true
        targetPort: 8000
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'api'
          image: apiImage
          env: [
            {
              name: 'OPENAI_API_KEY'
              secretRef: 'openai-api-key'
            }
            {
              name: 'OPENAI_MODEL'
              value: openAiModel
            }
          ]
          resources: {
            cpu: json(apiCpu)
            memory: apiMemory
          }
          probes: [
            {
              type: 'Liveness'
              httpGet: {
                path: '/health'
                port: 8000
              }
              initialDelaySeconds: 30
              periodSeconds: 30
            }
          ]
        }
      ]
      scale: {
        minReplicas: apiMinReplicas
        maxReplicas: apiMaxReplicas
        rules: [
          {
            name: 'http-scale'
            http: {
              metadata: {
                concurrentRequests: '50'
              }
            }
          }
        ]
      }
    }
  }
}

resource webContainerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: webContainerAppName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    managedEnvironmentId: managedEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      registries: [
        {
          server: containerRegistry.properties.loginServer
          username: containerRegistryName
          passwordSecretRef: 'acr-password'
        }
      ]
      secrets: [
        {
          name: 'acr-password'
          value: containerRegistry.listCredentials().passwords[0].value
        }
      ]
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'web'
          image: webImage
          env: [
            {
              name: 'API_BASE_URL'
              value: 'https://${apiContainerApp.properties.configuration.ingress.fqdn}'
            }
          ]
          resources: {
            cpu: json(webCpu)
            memory: webMemory
          }
        }
      ]
      scale: {
        minReplicas: webMinReplicas
        maxReplicas: webMaxReplicas
        rules: [
          {
            name: 'http-scale'
            http: {
              metadata: {
                concurrentRequests: '50'
              }
            }
          }
        ]
      }
    }
  }
}

output containerRegistryLoginServer string = containerRegistry.properties.loginServer
output apiUrl string = 'https://${apiContainerApp.properties.configuration.ingress.fqdn}'
output webUrl string = 'https://${webContainerApp.properties.configuration.ingress.fqdn}'
