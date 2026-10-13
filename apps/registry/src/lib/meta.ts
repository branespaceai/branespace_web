import { createEffect, onCleanup } from 'solid-js';

interface MetaOptions {
  title: string;
  description: string;
}

export function usePageMeta(options: () => MetaOptions): void {
  createEffect(() => {
    const { title, description } = options();
    document.title = title;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content = description;
  });
  onCleanup(() => undefined);
}
