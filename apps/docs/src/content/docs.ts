import { windowsInstallation } from './windows-installation';
import { agentProfilesAndTools } from './agent-use';
import { agentInApps } from './agent-in-apps';
import { workspaceAgentSdk } from './workspace-agent-sdk';
import { workspaceAgentExample } from './workspace-agent-example';
import { conversationWorkspace, scheduledTasks } from './conversation-workflows';
import { routingProfiles } from './routing-profiles';
import { pluginUpdates } from './plugin-updates';
import { mcpToolsAndOAuth } from './mcp-tools-oauth';
import { skillsAsPlugins } from './skills';
import { relatedMessages } from './related-messages';
import {
  constructionHistory,
  constructionSafety,
  genericConstructionRoadmap,
  publicTextOperator,
} from './construction-history';
import { relevanceFederation, semanticRelevance } from './relevance';
import { publishingRoadmap, registryProtocol, registryStatus } from './registry';
import {
  frontendExtensions,
  manifestReference,
  pluginAnatomy,
  pluginLifecycle,
  runtimeProviders,
  sdkToday,
} from './sdk';
import { coreStorage, managedHosts, overview, pluginArchitecture, sourceInstallation, statusAndSupport } from './start';
import { identity, privacy, security } from './trust';
import type { DocGroup, DocPage } from './types';

export type { Availability, DocBlock, DocGroup, DocLink, DocPage } from './types';
export { AVAILABILITY } from './types';

export const DOC_GROUPS: readonly DocGroup[] = [
  {
    title: 'Start here',
    description: 'Install branespace, use it on your own or with a team, and choose a database.',
    items: [overview, statusAndSupport, sourceInstallation, windowsInstallation, managedHosts, coreStorage, pluginArchitecture],
  },
  {
    title: 'Use branespace',
    description: 'Conversations, working with the Agent in apps, scheduled tasks, profiles, tools and skills.',
    items: [conversationWorkspace, agentInApps, scheduledTasks, agentProfilesAndTools, routingProfiles, pluginUpdates, mcpToolsAndOAuth, skillsAsPlugins, relatedMessages],
  },
  {
    title: 'Build plugins',
    description: 'Manifests, contracts, providers, sandboxed workspace apps and the Agent SDK.',
    items: [
      sdkToday,
      pluginAnatomy,
      manifestReference,
      runtimeProviders,
      pluginLifecycle,
      frontendExtensions,
      workspaceAgentSdk,
      workspaceAgentExample,
    ],
  },
  {
    title: 'Relevance',
    description: 'How plugins find and rank relevant context, and how your feedback shapes it.',
    items: [relevanceFederation, semanticRelevance],
  },
  {
    title: 'Construction History',
    description: 'Response filters and other plugin operators that shape a result before it’s saved.',
    items: [constructionHistory, publicTextOperator, constructionSafety, genericConstructionRoadmap],
  },
  {
    title: 'Registry',
    description: 'Plugin registries: browsing, installing and publishing.',
    items: [registryStatus, registryProtocol, publishingRoadmap],
  },
  {
    title: 'Trust',
    description: 'Security, privacy and identity.',
    items: [security, privacy, identity],
  },
];

export const DOC_PAGES: readonly DocPage[] = DOC_GROUPS.flatMap((group) => group.items);

const pagesBySlug = new Map<string, DocPage>();
for (const page of DOC_PAGES) {
  if (pagesBySlug.has(page.slug)) {
    throw new Error(`Duplicate documentation slug: ${page.slug}`);
  }
  pagesBySlug.set(page.slug, page);
}

export function findDoc(slug: string | undefined): DocPage | undefined {
  if (!slug) return undefined;
  return pagesBySlug.get(slug);
}
