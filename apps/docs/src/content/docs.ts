import { agentProfilesAndTools } from './agent-use';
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
    description: 'Personal and managed use, database setup, support boundaries, and source development.',
    items: [overview, statusAndSupport, sourceInstallation, managedHosts, coreStorage, pluginArchitecture],
  },
  {
    title: 'Use Branespace',
    description: 'Conversations, queues, scheduled tasks, profiles, tools, skills, and particles.',
    items: [conversationWorkspace, scheduledTasks, agentProfilesAndTools, routingProfiles, pluginUpdates, mcpToolsAndOAuth, skillsAsPlugins, relatedMessages],
  },
  {
    title: 'Build plugins',
    description: 'Current manifest, contract, provider, lifecycle, and sandboxed application surfaces.',
    items: [
      sdkToday,
      pluginAnatomy,
      manifestReference,
      runtimeProviders,
      pluginLifecycle,
      frontendExtensions,
    ],
  },
  {
    title: 'Relevance',
    description: 'Semantic declarations, provider routes, paged conversation focus, feedback, and federation.',
    items: [relevanceFederation, semanticRelevance],
  },
  {
    title: 'Construction History',
    description: 'Public-text response filters and generic plugin-authored exact-subject operators.',
    items: [constructionHistory, publicTextOperator, constructionSafety, genericConstructionRoadmap],
  },
  {
    title: 'Registry',
    description: 'Implemented catalog and private identity integration; publishing remains separate.',
    items: [registryStatus, registryProtocol, publishingRoadmap],
  },
  {
    title: 'Trust',
    description: 'Security, local-first privacy, optional identity, and private managed authority.',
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
