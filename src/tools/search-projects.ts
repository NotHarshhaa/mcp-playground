import { z } from 'zod'
import { CATEGORIES, PROJECTS } from './projects'
import { defineTool } from './types'

export const searchProjects = defineTool({
  name: 'search_projects',
  title: 'Search my projects',
  description:
    "Search Harshhaa Vardhan Reddy's open-source AI, MCP, MLOps and DevOps projects by keyword, category or both.",
  input: z.object({
    query: z
      .string()
      .max(100)
      .optional()
      .meta({ title: 'Keywords', description: 'Leave empty to list everything.', examples: ['kubernetes'] }),
    category: z
      .enum(CATEGORIES)
      .optional()
      .meta({ title: 'Category', description: 'Only show projects from one area.' })
  }),
  run({ query, category }) {
    const words = query?.toLowerCase().split(/\s+/).filter(Boolean) ?? []
    const matches = PROJECTS.filter((project) => {
      const text = `${project.title} ${project.description} ${project.category}`.toLowerCase()
      return (!category || project.category === category) && words.every((word) => text.includes(word))
    })
    return {
      summary: matches.length
        ? `${matches.length} project${matches.length === 1 ? '' : 's'} found.`
        : 'No projects matched. Try one broader keyword, such as "kubernetes", "rag" or "agent".',
      items: matches.map(({ title, description, url }) => ({ title, detail: description, url }))
    }
  }
})
