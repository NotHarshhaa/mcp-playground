import { calculateErrorBudget } from './calculate-error-budget'
import { calculateSubnet } from './calculate-subnet'
import { checkKubernetesYaml } from './check-kubernetes-yaml'
import { estimateGpuMemory } from './estimate-gpu-memory'
import { estimateTokenCost } from './estimate-token-cost'
import { explainCron } from './explain-cron'
import { planSubnets } from './plan-subnets'
import { reviewDockerCompose } from './review-docker-compose'
import { reviewDockerfile } from './review-dockerfile'
import { reviewGithubWorkflow } from './review-github-workflow'
import { reviewMcpTool } from './review-mcp-tool'
import { searchProjects } from './search-projects'
import type { Tool } from './types'

export const TOOLS: Tool[] = [
  checkKubernetesYaml,
  reviewDockerfile,
  reviewDockerCompose,
  reviewGithubWorkflow,
  reviewMcpTool,
  explainCron,
  calculateErrorBudget,
  planSubnets,
  calculateSubnet,
  estimateTokenCost,
  estimateGpuMemory,
  searchProjects
]
