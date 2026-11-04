import type { ReactNode } from 'react'
import { PageHeader } from '../config/ConfigPanel'

export function MarketplaceView(_props: { projectId?: string }): ReactNode {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Marketplace" sub="Skills e plugins para o Claude Code, globais ou por projeto." />
    </div>
  )
}
