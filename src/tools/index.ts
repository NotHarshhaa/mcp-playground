import { calculateSubnet } from './calculate-subnet'
import { checkKubernetesYaml } from './check-kubernetes-yaml'
import { estimateTokenCost } from './estimate-token-cost'
import { explainCron } from './explain-cron'
import { reviewDockerfile } from './review-dockerfile'
import { searchProjects } from './search-projects'
import type { Tool } from './types'

export const TOOLS: Tool[] = [
  checkKubernetesYaml,
  reviewDockerfile,
  explainCron,
  calculateSubnet,
  estimateTokenCost,
  searchProjects
]
