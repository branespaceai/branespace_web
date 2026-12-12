import { renderPluginDescription } from '../lib/plugin-description';
import './PluginDescription.css';

export function PluginDescription(props: { text: string }) {
  return <div class="plugin-description" innerHTML={renderPluginDescription(props.text)} />;
}
