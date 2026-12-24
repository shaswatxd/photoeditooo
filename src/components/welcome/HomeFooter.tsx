import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { APP_NAME, DEVELOPER_NAME, DEVELOPER_URL } from '../../config/appInfo';
import { TOOL_GROUPS, TOOL_LINKS } from '../../seo/toolLinks';

const linkClass =
  'inline-flex min-h-11 sm:min-h-8 items-center text-pea-muted hover:text-pea-bright hover:underline underline-offset-4';

/** Links to the tool guides, sorted by what people want to do, then the credits. */
export const HomeFooter: React.FC = () => {
  const openModal = useEditorStore((s) => s.openModal);
  return (
    <footer className="flex flex-col gap-8 border-t border-pea-border pt-8 text-ui-base">
      <nav aria-label="Photo tool guides" className="grid grid-cols-2 gap-x-5 gap-y-7 md:grid-cols-3 lg:grid-cols-5">
        {TOOL_GROUPS.map((group) => (
          <div key={group.name} className="min-w-0">
            <h3 className="m-0 mb-1 text-ui-base font-semibold text-pea-bright">{group.name}</h3>
            <ul className="m-0 list-none p-0">
              {group.slugs.map((slug) => (
                <li key={slug}>
                  {/* A new tab, so an open project is not left behind. */}
                  <a href={`/${slug}`} target="_blank" rel="noopener" className={linkClass}>
                    {TOOL_LINKS.find((l) => l.slug === slug)?.name}
                  </a>
                </li>
              ))}
              {group.withHub && (
                <li>
                  <a href="/tools" target="_blank" rel="noopener" className={linkClass}>
                    All tools
                  </a>
                </li>
              )}
            </ul>
          </div>
        ))}
      </nav>
      <p className="m-0 flex flex-wrap items-center gap-x-5 text-pea-muted">
        <span>
          © {new Date().getFullYear()} {APP_NAME}. Crafted by{' '}
          <a
            href={DEVELOPER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 sm:min-h-8 items-center font-semibold text-pea-bright underline underline-offset-4"
          >
            {DEVELOPER_NAME}
          </a>
        </span>
        <button
          type="button"
          onClick={() => openModal('credits')}
          className="min-h-11 sm:min-h-8 underline underline-offset-4 hover:text-pea-bright cursor-pointer"
        >
          Credits and licences
        </button>
        <a href="/privacy" target="_blank" rel="noopener" className={linkClass}>
          Privacy
        </a>
        <a href="/terms" target="_blank" rel="noopener" className={linkClass}>
          Terms
        </a>
      </p>
    </footer>
  );
};
