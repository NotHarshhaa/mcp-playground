export const CATEGORIES = [
  'GenAI, Agents & MCP',
  'RAG & LLMOps',
  'AI DevOps & AIOps',
  'ML & MLOps',
  'Cloud & DevOps Learning'
] as const

interface Project {
  title: string
  description: string
  url: string
  category: (typeof CATEGORIES)[number]
}

/** The featured projects from harshhaareddy.com. */
export const PROJECTS: Project[] = [
  {
    title: 'Mainframe MCP Server',
    description: 'MCP server bridging AI agents with IBM z/OS via the Zowe SDK',
    url: 'https://github.com/NotHarshhaa/mainframe-mcp-server',
    category: 'GenAI, Agents & MCP'
  },
  {
    title: 'DevOps MCP',
    description: 'Kubernetes, Argo CD, Prometheus & PagerDuty tools with tiered safety levels',
    url: 'https://github.com/NotHarshhaa/devops-mcp',
    category: 'GenAI, Agents & MCP'
  },
  {
    title: 'DevOps Agent Kit',
    description: 'Go CLI with pluggable tools and AutoGen + LangGraph agent brains',
    url: 'https://github.com/NotHarshhaa/devops-agent-kit',
    category: 'GenAI, Agents & MCP'
  },
  {
    title: 'KubePilot',
    description: 'Multi-agent platform to build, deploy and operate Kubernetes apps',
    url: 'https://github.com/NotHarshhaa/kubepilot',
    category: 'GenAI, Agents & MCP'
  },
  {
    title: 'Production RAG Platform',
    description: 'Ingestion, hybrid retrieval, grounded answers, evaluation & observability',
    url: 'https://github.com/NotHarshhaa/production-rag-platform',
    category: 'RAG & LLMOps'
  },
  {
    title: 'RepoSage',
    description: 'Chat with any GitHub repository using RAG',
    url: 'https://github.com/NotHarshhaa/reposage',
    category: 'RAG & LLMOps'
  },
  {
    title: 'PromptDeck',
    description: 'Build, test and compare prompts across OpenAI, Claude, Gemini & more',
    url: 'https://github.com/NotHarshhaa/promptdeck',
    category: 'RAG & LLMOps'
  },
  {
    title: 'ctxlean',
    description: 'Cut LLM context bloat, control token usage and latency',
    url: 'https://github.com/NotHarshhaa/ctxlean',
    category: 'RAG & LLMOps'
  },
  {
    title: 'DevOps Incident Response Agent',
    description: 'Investigates incidents across metrics, logs, events and deployments',
    url: 'https://github.com/NotHarshhaa/devops-incident-agent',
    category: 'AI DevOps & AIOps'
  },
  {
    title: 'Argus Agent',
    description: 'Model-agnostic DevOps agent that proposes and acts with human approval',
    url: 'https://github.com/NotHarshhaa/argus-agent',
    category: 'AI DevOps & AIOps'
  },
  {
    title: 'DevOps Monitoring in a Box',
    description: 'One-command Prometheus, Grafana, Loki & Alertmanager stack',
    url: 'https://github.com/NotHarshhaa/devops-monitoring-in-a-box',
    category: 'AI DevOps & AIOps'
  },
  {
    title: 'DevOps Tools Installer',
    description: 'Microsoft Store app for DevOps tool and cloud CLI installers',
    url: 'https://github.com/NotHarshhaa/DevOpsToolsInstaller',
    category: 'AI DevOps & AIOps'
  },
  {
    title: 'MLOps Project Generator',
    description: 'CLI & web scaffolds with MLflow, Airflow / Kubeflow, FastAPI & monitoring',
    url: 'https://github.com/NotHarshhaa/mlops-project-generator',
    category: 'ML & MLOps'
  },
  {
    title: 'Drift Watchdog',
    description: 'Statistical & concept drift checks exported as Prometheus metrics',
    url: 'https://github.com/NotHarshhaa/drift-watchdog',
    category: 'ML & MLOps'
  },
  {
    title: 'MLflow Kubernetes Operator',
    description: 'MLflow tracking servers and artifact stores as Kubernetes CRDs',
    url: 'https://github.com/NotHarshhaa/mlflow-k8s-operator',
    category: 'ML & MLOps'
  },
  {
    title: 'ML & AI Engineering Cookbook',
    description: 'Notebooks from ML fundamentals to deep learning and NLP',
    url: 'https://github.com/NotHarshhaa/ml-ai-engineering-cookbook',
    category: 'ML & MLOps'
  },
  {
    title: 'DevOps Real-Time Projects Hub',
    description: 'Production CI/CD, Terraform and Kubernetes project blueprints',
    url: 'https://projects.prodevopsguytech.com',
    category: 'Cloud & DevOps Learning'
  },
  {
    title: 'AWS Real-Time Projects',
    description: 'Hands-on AWS projects from beginner to advanced',
    url: 'https://github.com/NotHarshhaa/AWS-Projects',
    category: 'Cloud & DevOps Learning'
  },
  {
    title: 'CI/CD on EKS with GitHub Actions',
    description: 'Build, scan and deploy microservices to Amazon EKS with Helm',
    url: 'https://github.com/NotHarshhaa/CI-CD_EKS-GitHub_Actions',
    category: 'Cloud & DevOps Learning'
  },
  {
    title: 'DevOps Interview Questions',
    description: '2,200+ DevOps, SRE and platform interview questions',
    url: 'https://github.com/NotHarshhaa/DevOps-Interview-Questions',
    category: 'Cloud & DevOps Learning'
  }
]
