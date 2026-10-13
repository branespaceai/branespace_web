import { A } from '@solidjs/router';
import { For, Show } from 'solid-js';
import type { PluginSummary } from '@branespace/registry-contracts';
import { formatDate } from '../lib/format';
import { registryVerificationClaimLabel } from '../lib/verification';
import { RegistryIcon } from './RegistryIcon';
import './Catalog.css';

export function PluginCard(props: { plugin: PluginSummary }) {
  return (
    <A href={`/plugins/${props.plugin.slug}`} class="plugin-card">
      <img class="plugin-icon" src={props.plugin.iconUrl} alt="" width="42" height="42" loading="lazy" />
      <div class="plugin-card-content">
        <div class="plugin-card-heading">
          <h3>{props.plugin.displayName}</h3>
          <span class="plugin-publisher">@{props.plugin.publisher.slug}</span>
          <Show when={props.plugin.verification === 'official' || props.plugin.verification === 'verified'}>
            <span class="publisher-claim" title={registryVerificationClaimLabel(props.plugin.verification)}>
              {props.plugin.verification === 'official' ? 'Official' : 'Verified'}<span class="sr-only"> · Registry claim</span>
            </span>
          </Show>
        </div>
        <p class="plugin-summary">{props.plugin.summary}</p>
        <div class="plugin-card-tags"><For each={props.plugin.categories.slice(0, 2)}>{(category) => <span>{category}</span>}</For><span>v{props.plugin.currentVersion}</span></div>
      </div>
      <div class="plugin-card-meta"><time dateTime={props.plugin.updatedAt}>{formatDate(props.plugin.updatedAt)}</time><span>{props.plugin.licenseSpdx}</span></div>
      <RegistryIcon name="arrow" />
    </A>
  );
}
