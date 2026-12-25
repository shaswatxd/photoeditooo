import React, { useState } from 'react';
import { Cloud } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import type { CloudProjectMeta } from '../../core/cloud/cloudSync';
import { notify } from '../common/ToastContainer';
import { timeAgo } from './RecentFiles';

/** The newest projects saved to the account, on the start screen of every signed-in device. */
export const CloudProjects: React.FC = () => {
  const projects = useAuthStore((s) => s.cloudProjects);
  const [opening, setOpening] = useState<string | null>(null);
  if (projects.length === 0) return null;

  const open = async (project: CloudProjectMeta) => {
    setOpening(project.id);
    try {
      await useAuthStore.getState().openCloudProject(project);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not open cloud project', 'error');
    } finally {
      setOpening(null);
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="cloud-heading">
      <h2 id="cloud-heading" className="m-0 text-[22px] leading-7 font-semibold text-pea-bright">
        Your cloud projects
      </h2>
      <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2 lg:grid-cols-3">
        {projects.slice(0, 6).map((project) => (
          <li key={project.id}>
            <button
              type="button"
              disabled={opening !== null}
              onClick={() => void open(project)}
              className="flex min-h-16 w-full items-center gap-3 rounded-lg bg-pea-hover/60 px-4 text-left cursor-pointer touch-manipulation hover:bg-pea-hover disabled:cursor-wait"
            >
              <Cloud size={20} aria-hidden="true" className="shrink-0 text-pea-text" />
              <span className="min-w-0">
                <span className="block truncate text-ui-md font-semibold text-pea-bright">{project.name}</span>
                <span className="block text-ui-sm text-pea-muted tabular-nums">
                  {opening === project.id
                    ? 'Opening…'
                    : `${project.width} × ${project.height} px, ${timeAgo(Date.parse(project.updatedAt))}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
