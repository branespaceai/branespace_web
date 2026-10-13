import { A } from '@solidjs/router';
import type { PluginSummary } from '@branespace/registry-contracts';
import { Badge } from './Badge';
import { registryVerificationClaimLabel } from '../lib/verification';

interface PluginCardProps {
  plugin: PluginSummary;
}

function verificationTone(plugin: PluginSummary): 'official' | 'verified' | 'neutral' {
  if (plugin.verification === 'official') return 'official';
  if (plugin.verification === 'verified') return 'verified';
  return 'neutral';
}

export function PluginCard(props: PluginCardProps) {
  return (
    <A href={`/plugins/${props.plugin.slug}`} class="plugin-card">
      <div class="plugin-card-heading">
        <img src={props.plugin.iconUrl} alt="" width="52" height="52" />
        <div>
          <h3>{props.plugin.displayName}</h3>
          <p class="plugin-id">{props.plugin.id}</p>
        </div>
      </div>
      <p class="plugin-summary">{props.plugin.summary}</p>
      <div class="plugin-card-tags">
        {props.plugin.categories.slice(0, 2).map((category) => <span>{category}</span>)}
      </div>
      <div class="plugin-card-meta">
        <Badge tone={verificationTone(props.plugin)}>
          {registryVerificationClaimLabel(props.plugin.verification)}
        </Badge>
        <span>v{props.plugin.currentVersion}</span>
        <span>{props.plugin.licenseSpdx}</span>
      </div>
    </A>
  );
}
