import type { ReactNode } from 'react'
import { Empty } from '../../components/ui'
import { useStore } from '../../store'

/** Every chat of a project, with its README on top. */
export function ProjectView({ id }: { id: string }): ReactNode {
  const project = useStore((s) => s.projects.find((p) => p.id === id) ?? null)
  if (!project) return <Empty title="Projeto não encontrado">Ele pode ter sido removido do IAide.</Empty>
  return <Empty title={project.name}>Em construção.</Empty>
}
